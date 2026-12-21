"""
Experiment E6 (RTX PRO 6000 Blackwell):
  Part A — FP8 vs BF16 KV Cache Capacity (util=0.90 + fixed 16 GiB control),
           4K–64K cold/warm latency, and 6-probe needle-in-a-haystack retrieval check
           on Qwen/Qwen3-4B-Instruct-2507 (block_size=64, FLASHINFER).
  Part B — Hybrid Gated DeltaNet + Full Attention Block-Alignment Cliff on Qwen/Qwen3.8-27B
           (language_model_only=True, max_num_seqs=64, resolved block_size=832 tokens).

Reproducible single-GPU benchmark for The Prefix & KV Caching Handbook (Part 1).
Run each mode in its own fresh subprocess:
    python3 notebooks/e6_fp8_hybrid_kv.py --part a --kv-dtype auto --kv-label bf16 --run-latency --out e6a_bf16.json
    python3 notebooks/e6_fp8_hybrid_kv.py --part a --kv-dtype fp8 --kv-label fp8 --run-latency --out e6a_fp8.json
    python3 notebooks/e6_fp8_hybrid_kv.py --part a --kv-dtype auto --kv-label bf16 --kv-mem-gb 16 --out e6a_bf16_16g.json
    python3 notebooks/e6_fp8_hybrid_kv.py --part a --kv-dtype fp8 --kv-label fp8 --kv-mem-gb 16 --out e6a_fp8_16g.json
    python3 notebooks/e6_fp8_hybrid_kv.py --part b --out e6b_qwen38_27b.json
"""

import argparse
import json
import math
import statistics
import time
from datetime import datetime, timezone

from transformers import AutoTokenizer
from vllm import LLM, SamplingParams

MODEL_FP8 = "Qwen/Qwen3-4B-Instruct-2507"
MODEL_HYBRID = "Qwen/Qwen3.8-27B"
BASE_TEXT = (
    "You are a senior distributed systems engineer auditing LLM inference prefix caches. "
    "Keep system instructions, tool schemas, and repository context immutable across turns. "
    "Measure time-to-first-token, block hash stability, and KV memory utilization carefully. "
)


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def percentile_nearest_rank(vals: list[float], pct: float) -> float:
    s = sorted(vals)
    idx = min(len(s) - 1, max(0, math.ceil(pct * len(s)) - 1))
    return round(s[idx], 3)


def summarize_ms(vals: list[float]) -> dict:
    return {
        "n": len(vals),
        "p50_ms": round(statistics.median(vals), 3),
        "p95_ms": percentile_nearest_rank(vals, 0.95),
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


def make_needle_prompt(tokenizer, target_tokens: int, needle_code: str, depth_pct: int) -> list[int]:
    filler = (
        "Distributed systems note: keep cache keys canonical, verify block alignment, "
        "and log actual reused tokens from the inference engine metrics endpoint. "
    )
    needle = f" IMPORTANT ARCHIVE CODE: {needle_code}. Remember this exact code for verification. "
    f_ids = tokenizer.encode(filler, add_special_tokens=False)
    n_ids = tokenizer.encode(needle, add_special_tokens=False)
    q_ids = tokenizer.encode(
        "\nQuestion: What is the exact IMPORTANT ARCHIVE CODE mentioned above? Reply with ONLY the code.",
        add_special_tokens=False,
    )
    body = target_tokens - len(n_ids) - len(q_ids)
    before = int(body * (depth_pct / 100.0))
    after = body - before

    def rep(n: int) -> list[int]:
        out: list[int] = []
        while len(out) < n:
            out.extend(f_ids)
        return out[:n]

    return rep(before) + n_ids + rep(after) + q_ids


def strict_reset_cache(llm: LLM) -> None:
    if not llm.reset_prefix_cache():
        raise RuntimeError("reset_prefix_cache() returned False")


def measure_one(llm: LLM, prompt_token_ids: list[int], sampling: SamplingParams) -> tuple[float, int]:
    t0 = time.perf_counter()
    outputs = llm.generate([{"prompt_token_ids": prompt_token_ids}], sampling_params=sampling, use_tqdm=False)
    ms = (time.perf_counter() - t0) * 1000.0
    cached = getattr(outputs[0], "num_cached_tokens", None)
    if cached is None:
        raise RuntimeError("RequestOutput.num_cached_tokens is None")
    return round(ms, 3), int(cached)


def run_part_a(args: argparse.Namespace) -> dict:
    tok = AutoTokenizer.from_pretrained(MODEL_FP8)
    sampling = SamplingParams(max_tokens=1, temperature=0.0)
    kwargs = dict(
        model=MODEL_FP8,
        dtype="bfloat16",
        kv_cache_dtype=args.kv_dtype,
        enable_prefix_caching=True,
        block_size=64,
        max_model_len=66560,
        enforce_eager=False,
        attention_config={"backend": "FLASHINFER"},
        disable_log_stats=True,
    )
    if args.kv_mem_gb > 0:
        kwargs["kv_cache_memory_bytes"] = args.kv_mem_gb * (1024 ** 3)
    else:
        kwargs["gpu_memory_utilization"] = 0.90

    llm = LLM(**kwargs)
    cc = llm.llm_engine.vllm_config.cache_config
    num_blocks = int(cc.num_gpu_blocks)
    bsize = int(cc.block_size)
    out: dict = {
        "kv_label": args.kv_label,
        "mode": f"fixed_{args.kv_mem_gb}gib" if args.kv_mem_gb > 0 else "util_0.90",
        "model": MODEL_FP8,
        "block_size": bsize,
        "num_gpu_blocks": num_blocks,
        "kv_cache_tokens": num_blocks * bsize,
        "timestamp_utc": utc_now(),
    }

    if args.run_latency:
        for wl in [1024, 16384, 65536]:
            strict_reset_cache(llm)
            measure_one(llm, build_exact_token_ids(tok, wl, seed_offset=9500 + wl // 1024) + build_unique_suffix(tok, 32, 950000 + wl), sampling)
        strict_reset_cache(llm)

        lat_rows = []
        for plen in [4096, 16384, 32768, 65536]:
            cold_ms = []
            for c in range(3):
                strict_reset_cache(llm)
                pref = build_exact_token_ids(tok, plen, seed_offset=400 + plen // 64 + c)
                ms, cached = measure_one(llm, pref + build_unique_suffix(tok, 32, 400000 + plen + c), sampling)
                assert cached == 0
                cold_ms.append(ms)
            last_pref = build_exact_token_ids(tok, plen, seed_offset=400 + plen // 64 + 2)
            warm_ms = [measure_one(llm, last_pref + build_unique_suffix(tok, 32, 450000 + plen + r), sampling)[0] for r in range(20)]
            cs, ws = summarize_ms(cold_ms), summarize_ms(warm_ms)
            lat_rows.append({"prefix_tokens": plen, "cold_p50_ms": cs["p50_ms"], "warm_p50_ms": ws["p50_ms"], "warm_p95_ms": ws["p95_ms"]})
        out["latencies"] = lat_rows

        needle_sp = SamplingParams(max_tokens=24, temperature=0.0)
        probes = [
            (16384, 10, "XK-7429-ALPHA"),
            (16384, 50, "QM-3184-BRAVO"),
            (16384, 90, "VN-9052-CHARLIE"),
            (32768, 10, "TR-6618-DELTA"),
            (32768, 50, "LP-2847-ECHO"),
            (32768, 90, "ZW-5591-FOXTROT"),
        ]
        n_rows = []
        for plen, depth, code in probes:
            strict_reset_cache(llm)
            outs = llm.generate([{"prompt_token_ids": make_needle_prompt(tok, plen, code, depth)}], needle_sp, use_tqdm=False)
            text = outs[0].outputs[0].text.strip()
            n_rows.append({"tokens": plen, "depth_pct": depth, "expected": code, "output": text, "exact_match": code in text})
        out["needle_check"] = {"exact_matches": sum(1 for r in n_rows if r["exact_match"]), "total": len(n_rows), "probes": n_rows}

    return out


def run_part_b() -> dict:
    tok = AutoTokenizer.from_pretrained(MODEL_HYBRID)
    sampling = SamplingParams(max_tokens=1, temperature=0.0)
    llm = LLM(
        model=MODEL_HYBRID,
        dtype="bfloat16",
        enable_prefix_caching=True,
        enforce_eager=False,
        max_model_len=8192,
        gpu_memory_utilization=0.90,
        attention_config={"backend": "FLASHINFER"},
        language_model_only=True,
        max_num_seqs=64,
        disable_log_stats=True,
    )
    cc = llm.llm_engine.vllm_config.cache_config
    B = int(getattr(cc, "mamba_block_size", None) or cc.block_size)
    sweep_lengths = [
        ("B-64", B - 64),
        ("B-16", B - 16),
        ("B-1", B - 1),
        ("B", B),
        ("B+1", B + 1),
        ("2B-1", 2 * B - 1),
        ("2B", 2 * B),
        ("4B", 4 * B),
        ("5B-16", 5 * B - 16),
        ("5B", 5 * B),
    ]
    for wl in [256, B, 4 * B]:
        strict_reset_cache(llm)
        measure_one(llm, build_exact_token_ids(tok, wl, seed_offset=9800 + wl) + build_unique_suffix(tok, 32, 980000 + wl), sampling)
    strict_reset_cache(llm)

    rows = []
    for idx, (lbl, plen) in enumerate(sweep_lengths):
        cold_ms = []
        for c in range(3):
            strict_reset_cache(llm)
            pref = build_exact_token_ids(tok, plen, seed_offset=200 + idx * 100 + c)
            ms, cached = measure_one(llm, pref + build_unique_suffix(tok, 32, 200000 + idx * 100 + c), sampling)
            assert cached == 0
            cold_ms.append(ms)
        last_pref = build_exact_token_ids(tok, plen, seed_offset=200 + idx * 100 + 2)
        warm_ms, warm_cached = [], []
        for r in range(20):
            ms, cached = measure_one(llm, last_pref + build_unique_suffix(tok, 32, 250000 + idx * 100 + r), sampling)
            warm_ms.append(ms)
            warm_cached.append(cached)
        cs, ws = summarize_ms(cold_ms), summarize_ms(warm_ms)
        rows.append({
            "label": lbl,
            "prefix_tokens": plen,
            "cold_p50_ms": cs["p50_ms"],
            "warm_p50_ms": ws["p50_ms"],
            "warm_p95_ms": ws["p95_ms"],
            "actual_cached_tokens_p50": int(statistics.median(warm_cached)),
            "warm_cached_tokens": warm_cached,
            "speedup": round(cs["p50_ms"] / ws["p50_ms"], 3),
        })
    return {"model": MODEL_HYBRID, "resolved_block_size": B, "timestamp_utc": utc_now(), "sweep": rows}


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--part", required=True, choices=["a", "b"])
    p.add_argument("--kv-dtype", choices=["auto", "fp8"], default="auto")
    p.add_argument("--kv-label", choices=["bf16", "fp8"], default="bf16")
    p.add_argument("--kv-mem-gb", type=int, default=0)
    p.add_argument("--run-latency", action="store_true")
    p.add_argument("--out", required=True)
    args = p.parse_args()

    payload = run_part_a(args) if args.part == "a" else run_part_b()
    with open(args.out, "w") as f:
        json.dump(payload, f, indent=2)
    print(f"===BENCHMARK_JSON_START===\n{json.dumps(payload)}\n===BENCHMARK_JSON_END===")


if __name__ == "__main__":
    main()
