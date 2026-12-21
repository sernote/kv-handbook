"""
Experiment E1 (RTX PRO 6000 Blackwell): vLLM Automatic Prefix Caching (APC) Block-Size Sweep (16 / 32 / 64),
Unaligned-Tail Quantization Probe (4,096 / 4,111 / 4,127 / 4,159 / 4,160),
1-Token Mid-Prefix Drift Forensics (4K with #B-1 vs #B boundary + 32K quadratic curve),
and optional 64K large-model control (Qwen/Qwen3-Coder-30B-A3B-Instruct).

Reproducible single-GPU benchmark for The Prefix & KV Caching Handbook (Part 2).
Uses production CUDA Graphs (enforce_eager=False), explicit FLASHINFER backend
(avoids CUDA 13 / Driver 580 PTX mismatch in _vllm_fa2_C), crossed 3-round block order
([16,32,64], [32,64,16], [64,16,32]), strict reset_prefix_cache() assertions,
and verified RequestOutput.num_cached_tokens on every call.

Each configuration runs in its own isolated subprocess. Run:
    python3 notebooks/e1_vllm_apc_block_sweep.py --mode sweep --block-size 64 --round 0 --out e1_r0_bs64.json
    python3 notebooks/e1_vllm_apc_block_sweep.py --mode tail --block-size 64 --out e1_tail_bs64.json
    python3 notebooks/e1_vllm_apc_block_sweep.py --mode drift --block-size 64 --out e1_drift_bs64.json
    python3 notebooks/e1_vllm_apc_block_sweep.py --mode control64k --model Qwen/Qwen3-Coder-30B-A3B-Instruct --block-size 64 --out e1_ctrl64k.json
"""

import argparse
import json
import math
import random
import statistics
import subprocess
import time
from datetime import datetime, timezone

import torch
from transformers import AutoTokenizer
import vllm
from vllm import LLM, SamplingParams

BASE_TEXT = (
    "You are a senior distributed systems engineer auditing LLM inference prefix caches. "
    "Keep system instructions, tool schemas, and repository context immutable across turns. "
    "Measure time-to-first-token, block hash stability, and KV memory utilization carefully. "
)


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def get_gpu_telemetry() -> dict:
    q = "name,memory.total,memory.used,temperature.gpu,power.draw,power.limit,clocks.sm,clocks.mem"
    out = subprocess.check_output(
        ["nvidia-smi", f"--query-gpu={q}", "--format=csv,noheader,nounits"],
        text=True,
        timeout=10,
    ).strip().splitlines()[0]
    p = [x.strip() for x in out.split(",")]
    return {
        "name": p[0],
        "memory_total_mib": int(p[1]),
        "memory_used_mib": int(p[2]),
        "temperature_c": float(p[3]) if p[3] not in ("N/A", "[N/A]", "") else None,
        "power_draw_w": float(p[4]) if p[4] not in ("N/A", "[N/A]", "") else None,
        "power_limit_w": float(p[5]) if p[5] not in ("N/A", "[N/A]", "") else None,
        "clock_sm_mhz": int(p[6]) if p[6] not in ("N/A", "[N/A]", "") else None,
        "clock_mem_mhz": int(p[7]) if p[7] not in ("N/A", "[N/A]", "") else None,
    }


def percentile_nearest_rank(vals: list[float], pct: float) -> float:
    s = sorted(vals)
    idx = min(len(s) - 1, max(0, math.ceil(pct * len(s)) - 1))
    return round(s[idx], 3)


def summarize_ms(vals: list[float]) -> dict:
    s = sorted(vals)
    return {
        "n": len(s),
        "min_ms": round(s[0], 3),
        "p50_ms": round(statistics.median(s), 3),
        "p95_ms": percentile_nearest_rank(s, 0.95),
        "p99_ms": percentile_nearest_rank(s, 0.99),
        "max_ms": round(s[-1], 3),
        "mean_ms": round(statistics.fmean(s), 3),
    }


def build_exact_token_ids(tokenizer, target_len: int, seed_offset: int = 0) -> list[int]:
    chunk_ids = tokenizer.encode(BASE_TEXT, add_special_tokens=False)
    ids: list[int] = []
    while len(ids) < target_len:
        ids.extend(chunk_ids)
    ids = ids[:target_len]
    if seed_offset:
        vocab = min(getattr(tokenizer, "vocab_size", 100000), 100000)
        ids[0] = 100 + ((ids[0] + int(seed_offset) * 97) % (vocab - 1000))
        if len(ids) > 1:
            ids[1] = 100 + ((ids[1] + int(seed_offset) * 31) % (vocab - 1000))
    return ids


def build_unique_suffix(tokenizer, length: int, suffix_id: int) -> list[int]:
    chunk_ids = tokenizer.encode(" Question: summarize the cached context and return token.", add_special_tokens=False)
    ids: list[int] = []
    while len(ids) < length:
        ids.extend(chunk_ids)
    ids = ids[:length]
    vocab = min(getattr(tokenizer, "vocab_size", 100000), 100000)
    ids[0] = 200 + ((int(suffix_id) * 131 + 17) % (vocab - 1000))
    ids[1] = 200 + ((int(suffix_id) * 53 + 7) % (vocab - 1000))
    return ids


def mutate_token(ids: list[int], idx: int, tokenizer) -> list[int]:
    out = list(ids)
    vocab = min(getattr(tokenizer, "vocab_size", 100000), 100000)
    old = out[idx]
    new = 250 + ((old + 7919) % (vocab - 1000))
    if new == old:
        new = 251 + ((old + 7927) % (vocab - 1000))
    out[idx] = new
    assert out[idx] != old
    return out


def strict_reset_cache(llm: LLM) -> None:
    if not llm.reset_prefix_cache():
        raise RuntimeError("reset_prefix_cache() returned False")


def measure_one(llm: LLM, prompt_token_ids: list[int], sampling: SamplingParams) -> tuple[float, int]:
    t0 = time.perf_counter()
    outputs = llm.generate(
        prompts=[{"prompt_token_ids": prompt_token_ids}],
        sampling_params=sampling,
        use_tqdm=False,
    )
    ms = (time.perf_counter() - t0) * 1000.0
    cached = getattr(outputs[0], "num_cached_tokens", None)
    if cached is None:
        raise RuntimeError("RequestOutput.num_cached_tokens is None")
    return round(ms, 3), int(cached)


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--mode", required=True, choices=["sweep", "tail", "drift", "control64k"])
    p.add_argument("--model", default="Qwen/Qwen3-4B-Instruct-2507")
    p.add_argument("--block-size", type=int, default=64)
    p.add_argument("--round", type=int, default=0)
    p.add_argument("--max-model-len", type=int, default=66560)
    p.add_argument("--out", required=True)
    args = p.parse_args()

    suffix_tokens = 32
    tel_start = get_gpu_telemetry()
    tokenizer = AutoTokenizer.from_pretrained(args.model)
    sampling = SamplingParams(max_tokens=1, temperature=0.0)

    t0 = time.time()
    llm = LLM(
        model=args.model,
        dtype="bfloat16",
        kv_cache_dtype="auto",
        enable_prefix_caching=True,
        block_size=args.block_size,
        max_model_len=args.max_model_len,
        gpu_memory_utilization=0.90,
        enforce_eager=False,
        attention_config={"backend": "FLASHINFER"},
        disable_log_stats=True,
    )
    load_s = round(time.time() - t0, 2)

    # Warm up kernels & CUDA Graphs at representative lengths
    warm_lens = [1024, 8192, 65536] if args.mode in ("sweep", "control64k") else [1024, 8192, 32768]
    for wl in warm_lens:
        if wl + 64 <= args.max_model_len:
            strict_reset_cache(llm)
            measure_one(
                llm,
                build_exact_token_ids(tokenizer, wl, seed_offset=9000 + wl // 1024)
                + build_unique_suffix(tokenizer, suffix_tokens, 99000 + wl),
                sampling,
            )
    strict_reset_cache(llm)

    payload: dict = {
        "mode": args.mode,
        "model": args.model,
        "block_size": args.block_size,
        "round": args.round,
        "max_model_len": args.max_model_len,
        "load_seconds": load_s,
        "timestamp_utc": utc_now(),
        "torch_version": torch.__version__,
        "cuda_version": torch.version.cuda,
        "vllm_version": vllm.__version__,
        "device_capability": list(torch.cuda.get_device_capability(0)),
        "telemetry_start": tel_start,
    }

    if args.mode == "sweep":
        lengths = [1024, 2048, 4096, 8192, 16384, 32768, 65536]
        order = list(lengths)
        random.Random(1000 + args.round).shuffle(order)
        rows = []
        for plen in order:
            cold_ms, cold_cached = [], []
            for c in range(3):
                strict_reset_cache(llm)
                # Seed excludes block_size so token IDs are identical across B=16/32/64
                pref = build_exact_token_ids(tokenizer, plen, seed_offset=100 + args.round * 1000 + plen // 64 + c)
                suf = build_unique_suffix(tokenizer, suffix_tokens, args.round * 100000 + plen + c)
                ms, cached = measure_one(llm, pref + suf, sampling)
                assert cached == 0, f"Expected 0 cached on cold, got {cached}"
                cold_ms.append(ms)
                cold_cached.append(cached)
            last_pref = build_exact_token_ids(tokenizer, plen, seed_offset=100 + args.round * 1000 + plen // 64 + 2)
            warm_ms, warm_cached = [], []
            for r in range(20):
                suf = build_unique_suffix(tokenizer, suffix_tokens, args.round * 100000 + plen + 500 + r)
                ms, cached = measure_one(llm, last_pref + suf, sampling)
                warm_ms.append(ms)
                warm_cached.append(cached)
            cs, ws = summarize_ms(cold_ms), summarize_ms(warm_ms)
            rows.append({
                "round": args.round,
                "block_size": args.block_size,
                "prefix_tokens": plen,
                "expected_cached_tokens": args.block_size * (plen // args.block_size),
                "cold_cached_tokens": cold_cached,
                "warm_cached_tokens": warm_cached,
                "cold_samples_ms": cold_ms,
                "warm_samples_ms": warm_ms,
                "cold_p50_ms": cs["p50_ms"],
                "warm_p50_ms": ws["p50_ms"],
                "warm_p95_ms": ws["p95_ms"],
                "speedup": round(cs["p50_ms"] / ws["p50_ms"], 3),
            })
        rows.sort(key=lambda x: x["prefix_tokens"])
        payload["order"] = order
        payload["rows"] = rows

    elif args.mode == "tail":
        rows = []
        for plen in [4096, 4111, 4127, 4159, 4160]:
            cold_ms = []
            for c in range(3):
                strict_reset_cache(llm)
                pref = build_exact_token_ids(tokenizer, plen, seed_offset=3000 + plen + c)
                suf = build_unique_suffix(tokenizer, suffix_tokens, 300000 + plen * 10 + c)
                ms, cached = measure_one(llm, pref + suf, sampling)
                assert cached == 0
                cold_ms.append(ms)
            last_pref = build_exact_token_ids(tokenizer, plen, seed_offset=3000 + plen + 2)
            warm_ms, warm_cached = [], []
            for r in range(20):
                suf = build_unique_suffix(tokenizer, suffix_tokens, 350000 + plen * 100 + r)
                ms, cached = measure_one(llm, last_pref + suf, sampling)
                warm_ms.append(ms)
                warm_cached.append(cached)
            expected = args.block_size * (plen // args.block_size)
            cs, ws = summarize_ms(cold_ms), summarize_ms(warm_ms)
            rows.append({
                "block_size": args.block_size,
                "prefix_tokens": plen,
                "expected_cached_tokens": expected,
                "expected_tail_loss_tokens": plen - expected,
                "actual_cached_tokens_min": min(warm_cached),
                "actual_cached_tokens_max": max(warm_cached),
                "cold_samples_ms": cold_ms,
                "warm_samples_ms": warm_ms,
                "cold_p50_ms": cs["p50_ms"],
                "warm_p50_ms": ws["p50_ms"],
                "warm_p95_ms": ws["p95_ms"],
            })
        payload["rows"] = rows

    elif args.mode == "drift":
        drift_results = {}
        bs = args.block_size
        for plen in [4096, 32768]:
            control = build_exact_token_ids(tokenizer, plen, seed_offset=7000 + plen)
            cold_base = []
            for c in range(3):
                strict_reset_cache(llm)
                ms, cached = measure_one(llm, control + build_unique_suffix(tokenizer, suffix_tokens, 700000 + plen + c), sampling)
                assert cached == 0
                cold_base.append(ms)
            warm_base = [
                measure_one(llm, control + build_unique_suffix(tokenizer, suffix_tokens, 710000 + plen + r), sampling)[0]
                for r in range(20)
            ]
            offsets = [("0%", 0)]
            if plen == 4096:
                offsets += [(f"block0_last (#{bs-1})", bs - 1), (f"block1_first (#{bs})", bs)]
            offsets += [("25%", int(plen * 0.25)), ("50%", int(plen * 0.50)), ("75%", int(plen * 0.75)), ("95%", int(plen * 0.95))]

            rows = []
            for o_idx, (label, mut_idx) in enumerate(offsets):
                mutated = mutate_token(control, mut_idx, tokenizer)
                s_ms, s_cached = [], []
                for r in range(5):
                    strict_reset_cache(llm)
                    _, prime_c = measure_one(llm, control + build_unique_suffix(tokenizer, suffix_tokens, 800000 + plen + o_idx * 100 + r), sampling)
                    assert prime_c == 0
                    ms, cached = measure_one(llm, mutated + build_unique_suffix(tokenizer, suffix_tokens, 850000 + plen + o_idx * 100 + r), sampling)
                    s_ms.append(ms)
                    s_cached.append(cached)
                sm = summarize_ms(s_ms)
                rows.append({
                    "label": label,
                    "offset_pct": round(100.0 * mut_idx / plen, 2),
                    "mutated_token_idx": mut_idx,
                    "expected_cached_tokens": bs * (mut_idx // bs),
                    "actual_cached_tokens": s_cached,
                    "samples_ms": s_ms,
                    "ttft_p50_ms": sm["p50_ms"],
                    "ttft_p95_ms": sm["p95_ms"],
                    "cold_baseline_ms": summarize_ms(cold_base)["p50_ms"],
                    "warm_baseline_ms": summarize_ms(warm_base)["p50_ms"],
                })
            drift_results[str(plen)] = {
                "cold_baseline_p50_ms": summarize_ms(cold_base)["p50_ms"],
                "warm_baseline_p50_ms": summarize_ms(warm_base)["p50_ms"],
                "offsets": rows,
            }
        payload["drift"] = drift_results

    elif args.mode == "control64k":
        plen = 65536
        cold_ms = []
        for c in range(3):
            strict_reset_cache(llm)
            pref = build_exact_token_ids(tokenizer, plen, seed_offset=9100 + c)
            ms, cached = measure_one(llm, pref + build_unique_suffix(tokenizer, suffix_tokens, 910000 + c), sampling)
            assert cached == 0
            cold_ms.append(ms)
        last_pref = build_exact_token_ids(tokenizer, plen, seed_offset=9102)
        warm_ms, warm_cached = [], []
        for r in range(10):
            ms, cached = measure_one(llm, last_pref + build_unique_suffix(tokenizer, suffix_tokens, 920000 + r), sampling)
            warm_ms.append(ms)
            warm_cached.append(cached)
        cs, ws = summarize_ms(cold_ms), summarize_ms(warm_ms)
        payload["row"] = {
            "prefix_tokens": plen,
            "cold_samples_ms": cold_ms,
            "warm_samples_ms": warm_ms,
            "warm_cached_tokens": warm_cached,
            "cold_p50_ms": cs["p50_ms"],
            "warm_p50_ms": ws["p50_ms"],
            "warm_p95_ms": ws["p95_ms"],
            "speedup": round(cs["p50_ms"] / ws["p50_ms"], 3),
        }

    payload["telemetry_end"] = get_gpu_telemetry()
    with open(args.out, "w") as f:
        json.dump(payload, f, indent=2)
    print(f"===BENCHMARK_JSON_START===\n{json.dumps(payload)}\n===BENCHMARK_JSON_END===")


if __name__ == "__main__":
    main()
