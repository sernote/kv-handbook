# Reproducible GPU Benchmarks

Standalone Python scripts for the live GPU measurements cited in **The Prefix & KV Caching Handbook**. Both scripts were executed on a single **NVIDIA L4 (24 GB)** with **vLLM `0.35.0`** and CUDA Graphs enabled (`enforce_eager=False`).

| Script | Handbook Part | Models | Stored Output |
|---|---|---|---|
| [`e1_vllm_apc_block_sweep.py`](./e1_vllm_apc_block_sweep.py) | [Part 2 — Engine KV](https://notevskii.tech/kv-handbook/en/chapters/02-engine-kv/#exp-e1) | `Qwen/Qwen3-8B` | [`src/data/benchmarks/e1-vllm-apc.json`](../src/data/benchmarks/e1-vllm-apc.json) |
| [`e6_fp8_hybrid_kv.py`](./e6_fp8_hybrid_kv.py) | [Part 1 — Silicon & Attention](https://notevskii.tech/kv-handbook/en/chapters/01-silicon-attention/#exp-e6) | `Qwen/Qwen3-8B`, `Qwen/Qwen3.5-4B` | [`src/data/benchmarks/e6-fp8-hybrid.json`](../src/data/benchmarks/e6-fp8-hybrid.json) |

## Requirements

- Linux environment with a CUDA GPU (`>= 24 GB` VRAM recommended)
- Python packages: `torch`, `transformers`, `vllm` (results in this repo used `vllm==0.35.0`)
- Hugging Face access to download `Qwen/Qwen3-8B` and `Qwen/Qwen3.5-4B`

## Running

```bash
pip install torch transformers "vllm==0.35.0"

python3 notebooks/e1_vllm_apc_block_sweep.py > e1.log
python3 notebooks/e6_fp8_hybrid_kv.py > e6.log
```

Each script prints a single JSON payload wrapped between:

```text
===BENCHMARK_JSON_START===
...
===BENCHMARK_JSON_END===
```

## Notes

- **E1** sweeps aligned prefixes from `1,024` to `16,384` tokens (`N = 3` cold runs with `reset_prefix_cache()`, `N = 20` warm runs with a 32-token suffix) across `block_size = 16` and `32`, plus an unaligned tail probe (`4,111` / `4,127` tokens) and a 1-token mid-prefix drift probe at `4,096` tokens (`N = 5` per offset).
- **E6** compares BF16 vs FP8 KV-cache capacity and warm APC latency on `Qwen/Qwen3-8B` (Part A), then probes the hybrid DeltaNet + Attention prefix block-alignment cliff on `Qwen/Qwen3.5-4B` (Part B). It sets `VLLM_ENABLE_V1_MULTIPROCESSING=0` so it can inspect `llm.llm_engine.vllm_config.cache_config` directly inside the script.
- When comparing sequential passes on a single GPU, always check the cold baseline as well as warm latency to avoid mistaking thermal throttling or clock drift for a block-size speedup.
