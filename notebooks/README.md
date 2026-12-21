# Reproducible GPU Benchmarks

Standalone Python scripts for the live GPU measurements cited in **The Prefix & KV Caching Handbook**. All primary results were measured on a single **NVIDIA RTX PRO 6000 Blackwell Server Edition (95 GiB VRAM, 600 W, `sm_120`)** with **CUDA `13.0`**, **PyTorch `2.14.0+cu130`**, **vLLM `0.35.0`**, **FlashInfer `0.7.6.post1`**, and CUDA Graphs enabled (`enforce_eager=False`).

| Script | Handbook Part | Models | Stored Output |
|---|---|---|---|
| [`e1_vllm_apc_block_sweep.py`](./e1_vllm_apc_block_sweep.py) | [Part 2 — Engine KV](https://notevskii.tech/kv-handbook/en/chapters/02-engine-kv/#exp-e1) | `Qwen/Qwen3-4B-Instruct-2507` (+ `Qwen/Qwen3-Coder-30B-A3B-Instruct` 64K control) | [`src/data/benchmarks/e1-vllm-apc.json`](../src/data/benchmarks/e1-vllm-apc.json) |
| [`e6_fp8_hybrid_kv.py`](./e6_fp8_hybrid_kv.py) | [Part 1 — Silicon & Attention](https://notevskii.tech/kv-handbook/en/chapters/01-silicon-attention/#exp-e6) | `Qwen/Qwen3-4B-Instruct-2507` (Part A), `Qwen/Qwen3.8-27B` (Part B) | [`src/data/benchmarks/e6-fp8-hybrid.json`](../src/data/benchmarks/e6-fp8-hybrid.json) |
| [`e7_streaming_itl_interference.py`](./e7_streaming_itl_interference.py) | [Part 2 — Engine KV](https://notevskii.tech/kv-handbook/en/chapters/02-engine-kv/#exp-e7) | `Qwen/Qwen3-4B-Instruct-2507` (`vllm serve`) | [`src/data/benchmarks/e7-streaming-itl.json`](../src/data/benchmarks/e7-streaming-itl.json) |

Historical **NVIDIA L4 (24 GB)** snapshots are archived untouched in `src/data/benchmarks/e1-vllm-apc-l4.json` and `src/data/benchmarks/e6-fp8-hybrid-l4.json`.

## Requirements

- Linux environment with a CUDA GPU (`>= 96 GB` VRAM for `Qwen3.8-27B` BF16 and `Qwen3-Coder-30B-A3B-Instruct` BF16; `>= 24 GB` suffices for `Qwen3-4B-Instruct-2507`)
- Python packages: `torch`, `transformers`, `vllm==0.35.0`, `aiohttp` (for E7)
- Hugging Face access to download ungated Qwen checkpoints

## Important `sm_120` / Driver `580.82.07` notes

- Pass explicit **`--attention-backend FLASHINFER`** (or `attention_config={"backend": "FLASHINFER"}`): auto-selected `FLASH_ATTN` (`_vllm_fa2_C`) hits `cudaErrorUnsupportedPtxVersion` on CUDA `13.0` / Driver `580.82.07`.
- For multimodal hybrids used in text-only prefix benchmarks (`Qwen/Qwen3.8-27B`), pass **`language_model_only=True`** to skip the vision tower (which otherwise selects `FLASH_ATTN`) and bound **`max_num_seqs=64`** so it stays under the available Mamba cache blocks (`604` blocks on 95 GiB).

## Running

```bash
pip install "vllm==0.35.0" aiohttp

# E1 — run each config in a fresh subprocess, crossing round orders [16,32,64] / [32,64,16] / [64,16,32]
python3 notebooks/e1_vllm_apc_block_sweep.py --mode sweep --block-size 64 --round 0 --out e1_r0_bs64.json
python3 notebooks/e1_vllm_apc_block_sweep.py --mode tail --block-size 64 --out e1_tail_bs64.json
python3 notebooks/e1_vllm_apc_block_sweep.py --mode drift --block-size 64 --out e1_drift_bs64.json
python3 notebooks/e1_vllm_apc_block_sweep.py --mode control64k --model Qwen/Qwen3-Coder-30B-A3B-Instruct --block-size 64 --out e1_ctrl64k.json

# E6A — BF16 vs FP8 KV (util=0.90 + fixed 16 GiB control + 6-probe needle retrieval)
python3 notebooks/e6_fp8_hybrid_kv.py --part a --kv-dtype auto --kv-label bf16 --run-latency --out e6a_bf16.json
python3 notebooks/e6_fp8_hybrid_kv.py --part a --kv-dtype fp8 --kv-label fp8 --run-latency --out e6a_fp8.json
python3 notebooks/e6_fp8_hybrid_kv.py --part a --kv-dtype auto --kv-label bf16 --kv-mem-gb 16 --out e6a_bf16_16g.json
python3 notebooks/e6_fp8_hybrid_kv.py --part a --kv-dtype fp8 --kv-label fp8 --kv-mem-gb 16 --out e6a_fp8_16g.json

# E6B — hybrid DeltaNet block-alignment cliff (predicts & verifies 832 tokens)
python3 notebooks/e6_fp8_hybrid_kv.py --part b --out e6b_qwen38_27b.json

# E7 — online vllm serve streaming TTFT & neighbor p95/p99 ITL
python3 notebooks/e7_streaming_itl_interference.py
```

## Notes

- **E1** enforces identical `prompt_token_ids` across `block_size = 16 / 32 / 64`, verifies `reset_prefix_cache() is True` before every cold run, and records `RequestOutput.num_cached_tokens` on every call. At 64K across 3 crossed rounds (9 cold + 60 warm per block size), cold variance stayed under `0.3%` (`4,984.8–4,987.8 ms`).
- **E6A** separates true format compression from allocator sizing by running both `gpu_memory_utilization=0.90` and a fixed `kv_cache_memory_bytes=16 GiB` control — both yield an exact **`2.00×` (`+100.0%`)** token capacity gain.
- **E6B** confirms the analytical block size **`832` tokens** (`6.26%` Mamba page padding) predicted directly from `Qwen/Qwen3.8-27B`'s `config.json`.
- **E7** measures both client-side SSE timing and server-side Prometheus `/metrics` deltas under `chunked prefill` (`max_num_batched_tokens=8192`).
