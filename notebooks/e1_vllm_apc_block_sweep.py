"""
Experiment E1: vLLM Automatic Prefix Caching (APC) Cold vs Warm & Block-Size Sweep (16 vs 32)
plus 1-Token Mid-Prefix Drift Forensics at 4,096 tokens.

Reproducible single-GPU benchmark for The Prefix & KV Caching Handbook (Part 2).
Outputs a single JSON block between ===BENCHMARK_JSON_START=== and ===BENCHMARK_JSON_END===.
"""

import gc
import json
import statistics
import subprocess
import time
from datetime import datetime, timezone

import torch
from transformers import AutoTokenizer
from vllm import LLM, SamplingParams

MODEL_ID = "Qwen/Qwen2.5-3B-Instruct"
PREFIX_LENGTHS = [1024, 2048, 4096, 8192, 16384]
BLOCK_SIZES = [16, 32]
WARM_RUNS = 5
SUFFIX_TOKENS = 32


def get_gpu_info():
    out = subprocess.check_output(
        ["nvidia-smi", "--query-gpu=name,memory.total", "--format=csv,noheader,nounits"],
        text=True,
    ).strip()
    name, vram = [x.strip() for x in out.splitlines()[0].split(",")]
    return name, int(vram)


def build_exact_token_ids(tokenizer, target_len: int, seed_offset: int = 0) -> list[int]:
    base_text = (
        "You are a senior distributed systems engineer auditing LLM inference prefix caches. "
        "Keep system instructions, tool schemas, and repository context immutable across turns. "
        "Measure time-to-first-token, block hash stability, and KV memory utilization carefully. "
    )
    chunk_ids = tokenizer.encode(base_text, add_special_tokens=False)
    ids = []
    while len(ids) < target_len:
        ids.extend(chunk_ids)
    ids = ids[:target_len]
    if seed_offset:
        ids[0] = (ids[0] + seed_offset) % max(1000, tokenizer.vocab_size - 100)
    return ids


def measure_ttft_ms(llm: LLM, prompt_token_ids: list[int], sampling: SamplingParams) -> float:
    t0 = time.perf_counter()
    llm.generate(prompts=[{"prompt_token_ids": prompt_token_ids}], sampling_params=sampling, use_tqdm=False)
    return (time.perf_counter() - t0) * 1000.0


def run_benchmark():
    import vllm

    gpu_name, gpu_vram_mb = get_gpu_info()
    tokenizer = AutoTokenizer.from_pretrained(MODEL_ID)
    sampling = SamplingParams(max_tokens=1, temperature=0.0)

    block_sweep = []
    drift_probe_4k = []

    for bs in BLOCK_SIZES:
        llm = LLM(
            model=MODEL_ID,
            dtype="bfloat16",
            enable_prefix_caching=True,
            block_size=bs,
            max_model_len=20480,
            gpu_memory_utilization=0.88,
            enforce_eager=True,
        )

        # Warm up CUDA graphs & kernels
        dummy = build_exact_token_ids(tokenizer, 128, seed_offset=999)
        measure_ttft_ms(llm, dummy, sampling)

        for idx, plen in enumerate(PREFIX_LENGTHS):
            # Unique prefix per length so earlier lengths never overlap
            prefix = build_exact_token_ids(tokenizer, plen, seed_offset=100 + bs * 10 + idx)
            cold_suffix = build_exact_token_ids(tokenizer, SUFFIX_TOKENS, seed_offset=5000 + idx)
            cold_ms = measure_ttft_ms(llm, prefix + cold_suffix, sampling)

            warm_samples = []
            for r in range(WARM_RUNS):
                suffix = build_exact_token_ids(tokenizer, SUFFIX_TOKENS, seed_offset=6000 + idx * 10 + r)
                warm_samples.append(measure_ttft_ms(llm, prefix + suffix, sampling))

            warm_sorted = sorted(warm_samples)
            warm_p50 = statistics.median(warm_sorted)
            warm_p95 = warm_sorted[min(len(warm_sorted) - 1, int(0.95 * len(warm_sorted)))]
            block_sweep.append(
                {
                    "block_size": bs,
                    "prefix_tokens": plen,
                    "cold_ttft_ms": round(cold_ms, 2),
                    "warm_p50_ms": round(warm_p50, 2),
                    "warm_p95_ms": round(warm_p95, 2),
                    "speedup": round(cold_ms / warm_p50, 2) if warm_p50 > 0 else 0.0,
                }
            )

        # 1-Token Mid-Prefix Drift Forensics at 4,096 tokens (block_size=16)
        if bs == 16:
            base_4k = build_exact_token_ids(tokenizer, 4096, seed_offset=777)
            suffix_base = build_exact_token_ids(tokenizer, SUFFIX_TOKENS, seed_offset=888)
            cold_4k = measure_ttft_ms(llm, base_4k + suffix_base, sampling)
            warm_4k_samples = [
                measure_ttft_ms(
                    llm,
                    base_4k + build_exact_token_ids(tokenizer, SUFFIX_TOKENS, seed_offset=900 + r),
                    sampling,
                )
                for r in range(3)
            ]
            warm_4k = statistics.median(warm_4k_samples)

            for offset_pct in [0, 25, 50, 75, 95]:
                mut_idx = min(4095, int(4096 * offset_pct / 100))
                mutated = list(base_4k)
                mutated[mut_idx] = (mutated[mut_idx] + 37) % max(1000, tokenizer.vocab_size - 100)
                suf = build_exact_token_ids(tokenizer, SUFFIX_TOKENS, seed_offset=950 + offset_pct)
                ttft = measure_ttft_ms(llm, mutated + suf, sampling)
                drift_probe_4k.append(
                    {
                        "offset_pct": offset_pct,
                        "mutated_token_idx": mut_idx,
                        "ttft_ms": round(ttft, 2),
                        "cold_baseline_ms": round(cold_4k, 2),
                        "warm_baseline_ms": round(warm_4k, 2),
                    }
                )

        del llm
        gc.collect()
        torch.cuda.empty_cache()

    result = {
        "experiment_id": "E1",
        "timestamp_utc": datetime.now(timezone.utc).isoformat(),
        "gpu_name": gpu_name,
        "gpu_vram_mb": gpu_vram_mb,
        "cuda_version": torch.version.cuda,
        "torch_version": torch.__version__,
        "vllm_version": vllm.__version__,
        "model": MODEL_ID,
        "block_sweep": block_sweep,
        "drift_probe_4k": drift_probe_4k,
    }
    print("===BENCHMARK_JSON_START===")
    print(json.dumps(result, indent=2))
    print("===BENCHMARK_JSON_END===")


if __name__ == "__main__":
    run_benchmark()
