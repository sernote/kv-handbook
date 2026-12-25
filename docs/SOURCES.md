# Curated Sources & Research Map

Living bibliography for **The Prefix & KV Caching Handbook**, mapping public author materials, in-repository artifacts, and primary engineering references to Parts 0–7.

---

## 1. Author's Public Materials & In-Repo Artifacts

| Source | Primary Chapters |
|---|---|
| [`sernote/audit-prompt-caching`](https://github.com/sernote/audit-prompt-caching) (rules `AP-1`–`AP-15` + `AP-9b`, provider references, audit scripts) | Parts 0, 2, 4, 5, 6, 7 |
| [«Погоди переезжать на дешёвую модель: считаем effective cost с учётом кэша»](https://habr.com/ru/companies/bitrix/articles/1008320/) (Habr) | Parts 0, 5, 7 |
| [«Один timestamp, один round-robin, один плавающий список tools: 7 анти-паттернов…»](https://habr.com/ru/companies/bitrix/articles/1016734/) (Habr) | Parts 0, 2, 7 |
| [«Короткий промпт ≠ дешёвый промпт: как оптимизация ломает prefix cache в LLM-агентах»](https://habr.com/ru/companies/bitrix/articles/1033822/) (Habr) | Part 6 |
| [«Синдром бесконечного окна»](https://habr.com/ru/companies/bitrix/articles/976528/) & [«Навыки агентов»](https://habr.com/ru/companies/bitrix/articles/980654/) (Habr) | Parts 6, 7 |
| [«Каждый токен на счету»](https://www.youtube.com/watch?v=X71ZfXMKslo) (YouTube livestream) | Parts 0–7 |
| [`notebooks/`](../notebooks/README.md) & `src/data/benchmarks/` (`e1-vllm-apc.json`, `e6-fp8-hybrid.json`, `e7-streaming-itl.json`) | Parts 1, 2 |
| `src/data/clinic-responses-demo.json` (6-step OpenAI Responses API payload pairs) | Part 7 (`#sim-clinic`) |

---

## 2. External Primary Sources by Part

### Part 1 — Silicon, Attention & Model–KV Co-Design
- **DeepSeek MLA & Sparse Attention** — low-rank latent KV compression and sparse-MLA serving in vLLM.
- **vLLM Hybrid KV Cache Manager** ([vllm.ai/blog/](https://vllm.ai/blog/)) — `KVCacheGroups`, SWA + Mamba/SSM sub-block shared-prefix checkpoints (`--enable-mamba-shared-prefix-checkpoint`, `--prefix-match-unit`).
- **MiniMax MSA2** — sparse attention co-designed with `MFlashKV` two-layer predictive lookahead.

### Part 2 — Inside the Serving Engine (Single-Node KV Reuse)
- **vLLM Blog & Architecture** — [vllm.ai/blog/](https://vllm.ai/blog/) (V1 Automatic Prefix Caching, lazy invalidation, block hash chains).
- **Aleksa Gordić — Inside vLLM** — [aleksagordic.com/blog/vllm](https://www.aleksagordic.com/blog/vllm) (architectural breakdown of vLLM scheduler, PagedAttention, and prefix caching).
- **SGLang / LMSYS** — RadixAttention, radix-tree prefix indexing, Longest Prefix Match (LPM) scheduling.
- **NVIDIA TensorRT-LLM** — [kvcache.md](https://github.com/NVIDIA/TensorRT-LLM/blob/main/docs/source/features/kvcache.md) (**Partial Reuse** via `enable_partial_reuse`, **Priority-Based Eviction & retention durations**, SWA `enable_branch_snapshot`).
- **CacheBlend** — non-prefix modular KV reuse via selective cross-attention recomputation.

### Part 3 — The Memory Hierarchy & Storage–Model Co-Design
- **vLLM KV Offloading Connector** — [vllm.ai/blog/2026-01-08-kv-offloading-connector](https://vllm.ai/blog/2026-01-08-kv-offloading-connector) (`OffloadingConnector`, `SimpleCPUOffloadConnector`, `TieringOffloadingSpec`, async `cudaMemcpyAsync` DMA overlap).
- **Mooncake / KVCache.ai** — [kvcache.ai/blog/](https://kvcache.ai/blog/) (`Mooncake Store` DRAM+NVMe tiered pool, `Mooncake Transfer Engine` GPUDirect RDMA zero-copy, `MooncakeStoreConnector`, prediction-based early-rejection scheduler).
- **MiniMax MFlashKV** — [github.com/MiniMax-AI/MFlashKV](https://github.com/MiniMax-AI/MFlashKV) (8-bit KV aligned to 4 KiB NVMe SSD pages, tiered HBM vs NVMe, two-layer predictive lookahead, GPU-driven async NVMe I/O bypassing CPU/VFS).
- **LMCache** (`lmcache.ai`) & **SGLang HiCache** — pluggable SERDE, multi-tier GPU/DRAM/NVMe/Redis/S3 pooling.

### Part 4 — Distributed Serving, PD Disaggregation & Routing
- **`llm-d`** ([llm-d.ai](https://llm-d.ai/)) — Kubernetes-native prefix-cache-aware Endpoint Picker (EPP) and disaggregated serving.
- **`vllm-router`** & **NVIDIA Dynamo** (KV Router + FlashIndexer, KV event streams, state recovery).
- **NVIDIA NIXL** & **vLLM Hybrid SSM/FA Disaggregation** (dual descriptor views, physical-to-logical block bridging).
- **DeepSeek `DualPath`** — dual-path KV loading via decode storage NICs + RDMA compute fabric to eliminate prefill storage-NIC saturation.

### Part 5 — Managed Providers, Gateways & Wrapper Traps
- Official provider docs tracked via SHA-256 provenance in [`src/data/providers.json`](../src/data/providers.json) (OpenAI, Anthropic, Gemini, Bedrock, Azure, OpenRouter, DeepSeek, Moonshot/Kimi, Qwen, MiniMax, Mistral, xAI, Tencent, Xiaomi, YandexGPT, z.ai, vLLM, SGLang, Vercel AI SDK, Mastra).

### Part 6 — Agentic Loops, Tools, MCP & Context Engineering
- **Manus** — [Context Engineering for AI Agents: Lessons from Building Manus](https://manus.im/blog/Context-Engineering-for-AI-Agents-Lessons-from-Building-Manus) (tool masking, append-only context, filesystem pointers, tail recitation).
- **Anthropic Engineering** — *Lessons from Building Claude Code: Prompt Caching Is Everything* & *Effective Context Engineering for AI Agents* (static/dynamic system prompt boundaries, warm-cache `/compact` summarization, micro-compaction, tool-result clearing).
- **AI Harnesses** — comparative patterns from **Claude Code**, **OpenAI Codex CLI**, **Cursor / GitHub Copilot**, **OpenCode**, **DeepSeek Harness**, and **Qwen Code**.
- **Conference Talk Aggregator** — [giftsofprometheus.com/agent](https://giftsofprometheus.com/agent) (AI Engineer, BAAI, Yunqi talks & transcripts).

### Part 7 — Security, Economics & The Cache Clinic
- **Timing Side-Channels:** *PROMPTPEEK* (NDSS 2025), *Auditing Prompt Caching in Language Model APIs* (arXiv:2502.07776), *EarlyBird*, *InputSnatch*.
- **Defenses:** *CacheSolidarity* (`arXiv:2603.10726`), *KVGov* (`arXiv:2608.09225`, evaluated in simulation), vLLM `cache_salt`, ZDR & data residency boundaries.
