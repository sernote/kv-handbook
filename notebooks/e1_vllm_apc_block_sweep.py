"""
Experiment E1: vLLM Automatic Prefix Caching (APC) Cold vs Warm & Block-Size Sweep (16 vs 32),
Unaligned-Tail Quantization Probe (4,096+15 / 4,096+31), and 1-Token Mid-Prefix Drift Forensics at 4,096 tokens.

Reproducible single-GPU benchmark for The Prefix & KV Caching Handbook (Part 2).
Uses production CUDA Graphs (enforce_eager=False), N=3 cold runs with reset_prefix_cache(),
N=20 warm runs for true p50/p95, and N=5 drift runs per offset.
Outputs a single JSON block between ===BENCHMARK_JSON_START=== and ===BENCHMARK_JSON_END===.
"""

import gc
import json
import math
import statistics
import subprocess
import time
from datetime import datetime, timezone

import torch
from transformers import AutoTokenizer
from vllm import LLM, SamplingParams

MODEL_ID = "Qwen/Qwen3-8B"
PREFIX_LENGTHS = [1024, 2048, 4096, 8192, 16384]
UNALIGNED_LENGTHS = [4111, 4127]  # 4096 + 15, 4096 + 31
BLOCK_SIZES = [16, 32]
COLD_RUNS = 3
WARM_RUNS = 20
DRIFT_RUNS = 5
SUFFIX_TOKENS = 32


def get_gpu_info():
    out = subprocess.check_output(
        ["nvidia-smi", "--query-gpu=name,memory.total", "--format=csv,noheader,nounits"],
        text=True,
    ).strip()
    name, vram = [x.strip() for x in out.splitlines()[0].split(",")]
    return name, int(vram)


def percentile_nearest_rank(sorted_vals: list[float], pct: float) -> float:
    n = len(sorted_vals)
    idx = min(n - 1, max(0, math.ceil(pct * n) - 1))
    return sorted_vals[idx]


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


def try_reset_cache(llm: LLM) -> bool:
    try:
        return bool(llm.reset_prefix_cache())
    except Exception:
        return False


def run_benchmark():
    import vllm

    gpu_name, gpu_vram_mb = get_gpu_info()
    tokenizer = AutoTokenizer.from_pretrained(MODEL_ID)
    sampling = SamplingParams(max_tokens=1, temperature=0.0)

    block_sweep = []
    unaligned_tail_probe = []
    drift_probe_4k = []

    for bs_idx, bs in enumerate(BLOCK_SIZES):
        llm = LLM(
            model=MODEL_ID,
            dtype="bfloat16",
            enable_prefix_caching=True,
            block_size=bs,
            max_model_len=18432,
            gpu_memory_utilization=0.90,
            enforce_eager=False,
        )

        # Warm up CUDA graphs & kernels with 3 dummy requests
        for w in range(3):
            dummy = build_exact_token_ids(tokenizer, 128, seed_offset=990 + w)
            measure_ttft_ms(llm, dummy, sampling)

        for idx, plen in enumerate(PREFIX_LENGTHS):
            cold_samples = []
            last_prefix = None
            for c in range(COLD_RUNS):
                try_reset_cache(llm)
                prefix = build_exact_token_ids(
                    tokenizer, plen, seed_offset=100 + bs * 100 + idx * 10 + c
                )
                cold_suffix = build_exact_token_ids(tokenizer, SUFFIX_TOKENS, seed_offset=5000 + idx * 10 + c)
                cold_samples.append(measure_ttft_ms(llm, prefix + cold_suffix, sampling))
                last_prefix = prefix

            cold_p50 = statistics.median(cold_samples)

            warm_samples = []
            for r in range(WARM_RUNS):
                suffix = build_exact_token_ids(tokenizer, SUFFIX_TOKENS, seed_offset=6000 + idx * 100 + r)
                warm_samples.append(measure_ttft_ms(llm, last_prefix + suffix, sampling))

            warm_sorted = sorted(warm_samples)
            warm_p50 = statistics.median(warm_sorted)
            warm_p95 = percentile_nearest_rank(warm_sorted, 0.95)
            block_sweep.append(
                {
                    "block_size": bs,
                    "prefix_tokens": plen,
                    "cold_ttft_ms": round(cold_p50, 2),
                    "cold_samples_ms": [round(x, 2) for x in cold_samples],
                    "warm_p50_ms": round(warm_p50, 2),
                    "warm_p95_ms": round(warm_p95, 2),
                    "speedup": round(cold_p50 / warm_p50, 2) if warm_p50 > 0 else 0.0,
                }
            )

        # Unaligned tail probe: 4,096 + 15 (4,111) and 4,096 + 31 (4,127)
        for u_idx, ulen in enumerate(UNALIGNED_LENGTHS):
            try_reset_cache(llm)
            u_prefix = build_exact_token_ids(tokenizer, ulen, seed_offset=3000 + bs * 50 + u_idx)
            u_cold_suf = build_exact_token_ids(tokenizer, SUFFIX_TOKENS, seed_offset=7000 + u_idx)
            measure_ttft_ms(llm, u_prefix + u_cold_suf, sampling)

            u_warm = []
            for r in range(WARM_RUNS):
                suf = build_exact_token_ids(tokenizer, SUFFIX_TOKENS, seed_offset=7100 + u_idx * 100 + r)
                u_warm.append(measure_ttft_ms(llm, u_prefix + suf, sampling))
            u_sorted = sorted(u_warm)
            tail_loss = ulen % bs
            unaligned_tail_probe.append(
                {
                    "block_size": bs,
                    "prefix_tokens": ulen,
                    "expected_tail_loss_tokens": tail_loss,
                    "effective_suffix_tokens": SUFFIX_TOKENS + tail_loss,
                    "warm_p50_ms": round(statistics.median(u_sorted), 2),
                    "warm_p95_ms": round(percentile_nearest_rank(u_sorted, 0.95), 2),
                }
            )

        # 1-Token Mid-Prefix Drift Forensics at 4,096 tokens (block_size=16)
        if bs == 16:
            cold_4k_samples = []
            base_4k = None
            for c in range(COLD_RUNS):
                try_reset_cache(llm)
                cand = build_exact_token_ids(tokenizer, 4096, seed_offset=770 + c)
                suf_b = build_exact_token_ids(tokenizer, SUFFIX_TOKENS, seed_offset=880 + c)
                cold_4k_samples.append(measure_ttft_ms(llm, cand + suf_b, sampling))
                base_4k = cand
            cold_4k = statistics.median(cold_4k_samples)

            warm_4k_samples = [
                measure_ttft_ms(
                    llm,
                    base_4k + build_exact_token_ids(tokenizer, SUFFIX_TOKENS, seed_offset=900 + r),
                    sampling,
                )
                for r in range(WARM_RUNS)
            ]
            warm_4k = statistics.median(warm_4k_samples)

            for offset_pct in [0, 25, 50, 75, 95]:
                mut_idx = min(4095, int(4096 * offset_pct / 100))
                drift_samples = []
                for d in range(DRIFT_RUNS):
                    mutated = list(base_4k)
                    mutated[mut_idx] = (mutated[mut_idx] + 37 + d) % max(1000, tokenizer.vocab_size - 100)
                    suf = build_exact_token_ids(tokenizer, SUFFIX_TOKENS, seed_offset=950 + offset_pct * 10 + d)
                    drift_samples.append(measure_ttft_ms(llm, mutated + suf, sampling))
                drift_probe_4k.append(
                    {
                        "offset_pct": offset_pct,
                        "mutated_token_idx": mut_idx,
                        "ttft_ms": round(statistics.median(drift_samples), 2),
                        "cold_baseline_ms": round(cold_4k, 2),
                        "warm_baseline_ms": round(warm_4k, 2),
                    }
                )

        del llm
        gc.collect()
        torch.cuda.empty_cache()
        if bs_idx < len(BLOCK_SIZES) - 1:
            time.sleep(5)

    result = {
        "experiment_id": "E1",
        "timestamp_utc": datetime.now(timezone.utc).isoformat(),
        "gpu_name": gpu_name,
        "gpu_vram_mb": gpu_vram_mb,
        "cuda_version": torch.version.cuda,
        "torch_version": torch.__version__,
        "vllm_version": vllm.__version__,
        "model": MODEL_ID,
        "enforce_eager": False,
        "suffix_tokens": SUFFIX_TOKENS,
        "cold_runs": COLD_RUNS,
        "warm_runs": WARM_RUNS,
        "drift_runs": DRIFT_RUNS,
        "block_sweep": block_sweep,
        "unaligned_tail_probe": unaligned_tail_probe,
        "drift_probe_4k": drift_probe_4k,
    }
    print("===BENCHMARK_JSON_START===")
    print(json.dumps(result, indent=2))
    print("===BENCHMARK_JSON_END===")


if __name__ == "__main__":
    run_benchmark()
