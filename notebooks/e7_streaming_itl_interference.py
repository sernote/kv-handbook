"""
Experiment E7 (RTX PRO 6000 Blackwell): Online `vllm serve` Streaming TTFT & Neighbor p95/p99 ITL
under Cold vs Warm 32K Prefill Interference.

Measures 3 identical 35-second windows against a single vLLM server
(Qwen/Qwen3-4B-Instruct-2507, BF16, FLASHINFER, block_size=64, chunked prefill ON
with default max_num_batched_tokens=8192):
  A — Control: 8 concurrent streaming decode requests (256-tok prompt, 256-tok output).
  B — Cold 32K prefill: same 8 streams + unique 32K request every 2.0s (0 cached tokens).
  C — Warm 32K prefill (APC hit): same 8 streams + pre-warmed 32K prefix + unique 32-tok suffix.

Collects both client-side SSE timing (TTFT / ITL) and server-side Prometheus /metrics deltas.
Run:
    python3 notebooks/e7_streaming_itl_interference.py
"""

import asyncio
import json
import math
import os
import re
import signal
import statistics
import subprocess
import sys
import time
from datetime import datetime, timezone

import aiohttp
from transformers import AutoTokenizer

MODEL = "Qwen/Qwen3-4B-Instruct-2507"
PORT = 8000
BASE_URL = f"http://127.0.0.1:{PORT}"
WINDOW_S = 35.0
INJECT_INTERVAL_S = 2.0
BG_CONCURRENCY = 8
BG_PROMPT_TOKENS = 256
BG_MAX_TOKENS = 256
PREFILL_TOKENS = 32768
SUFFIX_TOKENS = 32

BASE_TEXT = (
    "You are a senior distributed systems engineer auditing LLM inference prefix caches. "
    "Keep system instructions, tool schemas, and repository context immutable across turns. "
    "Measure time-to-first-token, block hash stability, and KV memory utilization carefully. "
)


def summarize_ms(vals: list[float]) -> dict | None:
    if not vals:
        return None
    s = sorted(vals)
    p95 = s[min(len(s) - 1, max(0, math.ceil(0.95 * len(s)) - 1))]
    p99 = s[min(len(s) - 1, max(0, math.ceil(0.99 * len(s)) - 1))]
    return {
        "n": len(s),
        "p50_ms": round(statistics.median(s), 3),
        "p95_ms": round(p95, 3),
        "p99_ms": round(p99, 3),
        "max_ms": round(s[-1], 3),
    }


def build_exact_token_ids(tokenizer, target_len: int, seed_offset: int = 0) -> list[int]:
    chunk = tokenizer.encode(BASE_TEXT, add_special_tokens=False)
    ids: list[int] = []
    while len(ids) < target_len:
        ids.extend(chunk)
    ids = ids[:target_len]
    if seed_offset:
        vocab = min(getattr(tokenizer, "vocab_size", 100000), 100000)
        ids[0] = 100 + ((ids[0] + int(seed_offset) * 97) % (vocab - 1000))
        if len(ids) > 1:
            ids[1] = 100 + ((ids[1] + int(seed_offset) * 31) % (vocab - 1000))
    return ids


def build_unique_suffix(tokenizer, length: int, suffix_id: int) -> list[int]:
    chunk = tokenizer.encode(" Question: summarize the cached context and return token.", add_special_tokens=False)
    ids: list[int] = []
    while len(ids) < length:
        ids.extend(chunk)
    ids = ids[:length]
    vocab = min(getattr(tokenizer, "vocab_size", 100000), 100000)
    ids[0] = 200 + ((int(suffix_id) * 131 + 17) % (vocab - 1000))
    ids[1] = 200 + ((int(suffix_id) * 53 + 7) % (vocab - 1000))
    return ids


def parse_prometheus(text: str) -> dict:
    out: dict = {}
    for line in text.splitlines():
        if not line or line.startswith("#"):
            continue
        m = re.match(r'^([a-zA-Z_:][a-zA-Z0-9_:]*)(?:\{([^}]*)\})?\s+([0-9eE.+-]+)$', line)
        if not m:
            continue
        name, labels_s, val_s = m.group(1), m.group(2) or "", m.group(3)
        if not any(
            k in name
            for k in (
                "time_to_first_token",
                "inter_token_latency",
                "prefix_cache",
                "num_preemptions",
                "generation_tokens_total",
            )
        ):
            continue
        val = float(val_s)
        if "_bucket" in name:
            ml = re.search(r'le="([^"]+)"', labels_s)
            if ml:
                le = ml.group(1)
                out.setdefault(name, {})[le] = out.get(name, {}).get(le, 0.0) + val
        else:
            out[name] = out.get(name, 0.0) + val
    return out


def hist_quantile(delta: dict[str, float], q: float) -> float | None:
    items = sorted((float(le), c) for le, c in delta.items() if le != "+Inf")
    total = max([c for _, c in items] + ([delta["+Inf"]] if "+Inf" in delta else [0.0]))
    if total <= 0:
        return None
    target = q * total
    prev_le, prev_c = 0.0, 0.0
    for le, c in items:
        if c >= target:
            dc = c - prev_c
            return round((prev_le + ((target - prev_c) / dc) * (le - prev_le)) * 1000.0, 3) if dc > 0 else round(le * 1000.0, 3)
        prev_le, prev_c = le, c
    return None


async def stream_one(session: aiohttp.ClientSession, prompt_ids: list[int], max_tokens: int) -> dict:
    payload = {
        "model": MODEL,
        "prompt": prompt_ids,
        "max_tokens": max_tokens,
        "temperature": 0.0,
        "ignore_eos": True,
        "stream": True,
        "stream_options": {"include_usage": True},
    }
    t0 = time.perf_counter()
    first_t = None
    tok_times: list[float] = []
    usage = None
    try:
        async with session.post(f"{BASE_URL}/v1/completions", json=payload, timeout=aiohttp.ClientTimeout(total=120)) as resp:
            if resp.status != 200:
                return {"ok": False, "error": f"HTTP {resp.status}"}
            async for raw in resp.content:
                line = raw.decode("utf-8", errors="replace").strip()
                if not line.startswith("data:"):
                    continue
                ds = line[5:].strip()
                if ds == "[DONE]":
                    break
                obj = json.loads(ds)
                if obj.get("usage"):
                    usage = obj["usage"]
                ch = obj.get("choices") or []
                if ch and (ch[0].get("text") or ""):
                    now = time.perf_counter()
                    if first_t is None:
                        first_t = now
                    tok_times.append(now)
    except Exception as exc:
        return {"ok": False, "error": f"{type(exc).__name__}: {exc}"}

    itls = [(tok_times[i] - tok_times[i - 1]) * 1000.0 for i in range(1, len(tok_times))]
    cached = ((usage or {}).get("prompt_tokens_details") or {}).get("cached_tokens")
    return {
        "ok": True,
        "ttft_ms": round((first_t - t0) * 1000.0, 3) if first_t else None,
        "itls_ms": itls,
        "cached_tokens": cached,
    }


async def run_window(session: aiohttp.ClientSession, tok, name: str, mode: str) -> dict:
    warm_prefix = None
    if mode == "warm":
        warm_prefix = build_exact_token_ids(tok, PREFILL_TOKENS, seed_offset=55001)
        await stream_one(session, warm_prefix + build_unique_suffix(tok, SUFFIX_TOKENS, 5500100), 1)
        await asyncio.sleep(1.0)

    async with session.get(f"{BASE_URL}/metrics") as r:
        m_before = parse_prometheus(await r.text())

    stop_t = time.perf_counter() + WINDOW_S
    bg_res, pf_res = [], []
    counter = 0

    async def bg_worker() -> None:
        nonlocal counter
        while time.perf_counter() < stop_t:
            counter += 1
            seed = {"control": 10000, "cold": 20000, "warm": 30000}[mode] + counter
            bg_res.append(await stream_one(session, build_exact_token_ids(tok, BG_PROMPT_TOKENS, seed), BG_MAX_TOKENS))

    async def injector() -> None:
        if mode == "control":
            return
        idx = 0
        t0 = time.perf_counter()
        tasks = []
        while (due := t0 + idx * INJECT_INTERVAL_S) < stop_t:
            if (wait := due - time.perf_counter()) > 0:
                await asyncio.sleep(wait)
            idx += 1
            pref = build_exact_token_ids(tok, PREFILL_TOKENS, 60000 + idx) if mode == "cold" else warm_prefix
            suf = build_unique_suffix(tok, SUFFIX_TOKENS, (6000000 if mode == "cold" else 7000000) + idx)

            async def one(p=pref, s=suf):
                pf_res.append(await stream_one(session, p + s, 16))

            tasks.append(asyncio.create_task(one()))
        if tasks:
            await asyncio.gather(*tasks)

    await asyncio.gather(*(bg_worker() for _ in range(BG_CONCURRENCY)), injector())
    async with session.get(f"{BASE_URL}/metrics") as r:
        m_after = parse_prometheus(await r.text())

    bg_ok = [x for x in bg_res if x["ok"]]
    pf_ok = [x for x in pf_res if x["ok"]]
    itl_b = m_before.get("vllm:inter_token_latency_seconds_bucket", {})
    itl_a = m_after.get("vllm:inter_token_latency_seconds_bucket", {})
    itl_delta = {le: itl_a[le] - itl_b.get(le, 0.0) for le in itl_a}
    hits = m_after.get("vllm:prefix_cache_hits_total", 0.0) - m_before.get("vllm:prefix_cache_hits_total", 0.0)
    queries = m_after.get("vllm:prefix_cache_queries_total", 0.0) - m_before.get("vllm:prefix_cache_queries_total", 0.0)
    return {
        "name": name,
        "bg_completed": len(bg_ok),
        "bg_errors": len(bg_res) - len(bg_ok),
        "bg_ttft_summary": summarize_ms([x["ttft_ms"] for x in bg_ok if x["ttft_ms"] is not None]),
        "bg_itl_summary": summarize_ms([v for x in bg_ok for v in x["itls_ms"]]),
        "pf_completed": len(pf_ok),
        "pf_ttft_summary": summarize_ms([x["ttft_ms"] for x in pf_ok if x["ttft_ms"] is not None]),
        "prometheus_deltas": {
            "itl_approx_p99_ms": hist_quantile(itl_delta, 0.99),
            "prefix_cache_hit_ratio": round(hits / queries, 4) if queries > 0 else None,
            "generation_tokens_total": m_after.get("vllm:generation_tokens_total", 0.0) - m_before.get("vllm:generation_tokens_total", 0.0),
            "num_preemptions": m_after.get("vllm:num_preemptions_total", 0.0) - m_before.get("vllm:num_preemptions_total", 0.0),
        },
    }


async def run_all() -> dict:
    tok = AutoTokenizer.from_pretrained(MODEL)
    async with aiohttp.ClientSession() as session:
        for _ in range(120):
            try:
                async with session.get(f"{BASE_URL}/health", timeout=aiohttp.ClientTimeout(total=2)) as r:
                    if r.status == 200:
                        break
            except Exception:
                pass
            await asyncio.sleep(1.0)
        conds = []
        for name, mode in [("A_control", "control"), ("B_cold_32k_prefill", "cold"), ("C_warm_32k_prefill", "warm")]:
            conds.append(await run_window(session, tok, name, mode))
            await asyncio.sleep(3.0)
        return {"experiment_id": "E7", "timestamp_utc": datetime.now(timezone.utc).isoformat(), "model": MODEL, "conditions": conds}


def main() -> None:
    cmd = [
        sys.executable, "-m", "vllm.entrypoints.openai.api_server",
        "--model", MODEL,
        "--dtype", "bfloat16",
        "--attention-backend", "FLASHINFER",
        "--block-size", "64",
        "--max-model-len", "66560",
        "--gpu-memory-utilization", "0.90",
        "--enable-prefix-caching",
        "--enable-prompt-tokens-details",
        "--port", str(PORT),
    ]
    proc = subprocess.Popen(cmd, start_new_session=True)
    try:
        res = asyncio.run(run_all())
    finally:
        try:
            os.killpg(os.getpgid(proc.pid), signal.SIGTERM)
            proc.wait(timeout=15)
        except Exception:
            os.killpg(os.getpgid(proc.pid), signal.SIGKILL)
    print(f"===BENCHMARK_JSON_START===\n{json.dumps(res, indent=2)}\n===BENCHMARK_JSON_END===")


if __name__ == "__main__":
    main()
