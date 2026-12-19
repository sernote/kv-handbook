"""
Experiment E6:
  Part A — FP8 vs BF16 KV Cache Capacity & Warm APC Latency on Qwen/Qwen3-8B (NVIDIA L4)
  Part B — Hybrid DeltaNet + Attention Prefix Block-Alignment Cliff on Qwen/Qwen3.5-4B

Reproducible single-GPU benchmark for The Prefix & KV Caching Handbook (Part 1).
Outputs a single JSON block between ===BENCHMARK_JSON_START=== and ===BENCHMARK_JSON_END===.
"""

import gc
import json
import math
import os
import statistics
import subprocess
import time
from datetime import datetime, timezone

os.environ["VLLM_ENABLE_V1_MULTIPROCESSING"] = "0"

import torch
from transformers import AutoTokenizer
from vllm import LLM, SamplingParams

MODEL_FP8 = "Qwen/Qwen3-8B"
MODEL_HYBRID = "Qwen/Qwen3.5-4B"
FP8_PREFIX_LENGTHS = [4096, 8192]
COLD_RUNS = 3
WARM_RUNS = 20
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


def get_kv_capacity(llm: LLM):
    cc = llm.llm_engine.vllm_config.cache_config
    num_blocks = int(getattr(cc, "num_gpu_blocks", 0) or 0)
    block_size = int(getattr(cc, "block_size", 16) or 16)
    return num_blocks, block_size, num_blocks * block_size


def run_benchmark():
    import vllm

    gpu_name, gpu_vram_mb = get_gpu_info()
    sampling = SamplingParams(max_tokens=1, temperature=0.0)

    # Part A: FP8 vs BF16 KV Cache on Qwen/Qwen3-8B
    tok_a = AutoTokenizer.from_pretrained(MODEL_FP8)
    fp8_comparison = []

    for dtype_label, kv_dtype in [("bf16", "auto"), ("fp8", "fp8")]:
        llm = LLM(
            model=MODEL_FP8,
            dtype="bfloat16",
            kv_cache_dtype=kv_dtype,
            enable_prefix_caching=True,
            block_size=16,
            max_model_len=16384,
            gpu_memory_utilization=0.90,
            enforce_eager=False,
        )
        num_blocks, bsize, kv_tokens = get_kv_capacity(llm)

        for w in range(3):
            measure_ttft_ms(llm, build_exact_token_ids(tok_a, 128, seed_offset=990 + w), sampling)

        lengths_out = []
        for idx, plen in enumerate(FP8_PREFIX_LENGTHS):
            cold_samples = []
            last_prefix = None
            for c in range(COLD_RUNS):
                try_reset_cache(llm)
                prefix = build_exact_token_ids(tok_a, plen, seed_offset=100 + idx * 20 + c)
                cold_suf = build_exact_token_ids(tok_a, SUFFIX_TOKENS, seed_offset=5000 + idx * 10 + c)
                cold_samples.append(measure_ttft_ms(llm, prefix + cold_suf, sampling))
                last_prefix = prefix
            cold_p50 = statistics.median(cold_samples)

            warm_samples = [
                measure_ttft_ms(
                    llm,
                    last_prefix + build_exact_token_ids(tok_a, SUFFIX_TOKENS, seed_offset=6000 + idx * 100 + r),
                    sampling,
                )
                for r in range(WARM_RUNS)
            ]
            warm_sorted = sorted(warm_samples)
            warm_p50 = statistics.median(warm_sorted)
            warm_p95 = percentile_nearest_rank(warm_sorted, 0.95)
            lengths_out.append(
                {
                    "prefix_tokens": plen,
                    "cold_ttft_ms": round(cold_p50, 2),
                    "warm_p50_ms": round(warm_p50, 2),
                    "warm_p95_ms": round(warm_p95, 2),
                    "speedup": round(cold_p50 / warm_p50, 2) if warm_p50 > 0 else 0.0,
                }
            )

        fp8_comparison.append(
            {
                "kv_dtype": dtype_label,
                "num_gpu_blocks": num_blocks,
                "block_size": bsize,
                "kv_cache_tokens": kv_tokens,
                "latencies": lengths_out,
            }
        )

        del llm
        gc.collect()
        torch.cuda.empty_cache()
        time.sleep(5)

    # Part B: Hybrid DeltaNet + Attention Block Cliff on Qwen/Qwen3.5-4B
    tok_b = AutoTokenizer.from_pretrained(MODEL_HYBRID)
    llm_h = LLM(
        model=MODEL_HYBRID,
        dtype="bfloat16",
        enable_prefix_caching=True,
        max_model_len=8192,
        gpu_memory_utilization=0.85,
        enforce_eager=False,
    )
    h_blocks, h_bsize, h_kv_tokens = get_kv_capacity(llm_h)

    for w in range(3):
        measure_ttft_ms(llm_h, build_exact_token_ids(tok_b, 128, seed_offset=990 + w), sampling)

    # Sweep around the resolved hybrid block boundary B
    B = h_bsize
    sweep_specs = [
        ("below_1_block", max(256, B - 16)),
        ("exact_1_block", B),
        ("exact_2_blocks", 2 * B),
        ("exact_4_blocks", 4 * B),
        ("unaligned_4_blocks_plus", 4 * B + max(16, B - 16)),
    ]

    hybrid_sweep = []
    for idx, (label, plen) in enumerate(sweep_specs):
        cold_samples = []
        last_prefix = None
        for c in range(COLD_RUNS):
            try_reset_cache(llm_h)
            prefix = build_exact_token_ids(tok_b, plen, seed_offset=200 + idx * 20 + c)
            cold_suf = build_exact_token_ids(tok_b, SUFFIX_TOKENS, seed_offset=7000 + idx * 10 + c)
            cold_samples.append(measure_ttft_ms(llm_h, prefix + cold_suf, sampling))
            last_prefix = prefix
        cold_p50 = statistics.median(cold_samples)

        warm_samples = [
            measure_ttft_ms(
                llm_h,
                last_prefix + build_exact_token_ids(tok_b, SUFFIX_TOKENS, seed_offset=8000 + idx * 100 + r),
                sampling,
            )
            for r in range(WARM_RUNS)
        ]
        warm_sorted = sorted(warm_samples)
        warm_p50 = statistics.median(warm_sorted)
        warm_p95 = percentile_nearest_rank(warm_sorted, 0.95)
        hybrid_sweep.append(
            {
                "label": label,
                "prefix_tokens": plen,
                "full_blocks_cached": plen // B,
                "tail_tokens_lost": plen % B,
                "cold_ttft_ms": round(cold_p50, 2),
                "warm_p50_ms": round(warm_p50, 2),
                "warm_p95_ms": round(warm_p95, 2),
                "speedup": round(cold_p50 / warm_p50, 2) if warm_p50 > 0 else 0.0,
            }
        )

    del llm_h
    gc.collect()
    torch.cuda.empty_cache()

    result = {
        "experiment_id": "E6",
        "timestamp_utc": datetime.now(timezone.utc).isoformat(),
        "gpu_name": gpu_name,
        "gpu_vram_mb": gpu_vram_mb,
        "cuda_version": torch.version.cuda,
        "torch_version": torch.__version__,
        "vllm_version": vllm.__version__,
        "enforce_eager": False,
        "suffix_tokens": SUFFIX_TOKENS,
        "cold_runs": COLD_RUNS,
        "warm_runs": WARM_RUNS,
        "part_a_fp8": {
            "model": MODEL_FP8,
            "comparison": fp8_comparison,
        },
        "part_b_hybrid": {
            "model": MODEL_HYBRID,
            "resolved_block_size": h_bsize,
            "num_gpu_blocks": h_blocks,
            "kv_cache_tokens": None,
            "kv_cache_tokens_note": "Group-aware kv_cache_size_tokens differs from num_gpu_blocks * block_size on hybrid architectures",
            "sweep": hybrid_sweep,
        },
    }
    print("===BENCHMARK_JSON_START===")
    print(json.dumps(result, indent=2))
    print("===BENCHMARK_JSON_END===")


if __name__ == "__main__":
    run_benchmark()
