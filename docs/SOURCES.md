# Curated Sources & Research Map

Living bibliography for **The Prefix & KV Caching Handbook**, mapping verified author materials and external primary engineering references to Parts 0–7.

---

## 1. Author's Corpus (Sergei Notevskii)

| ID | Source | Primary Chapters |
|---|---|---|
| `SKILL` | `sernote/audit-prompt-caching` (30 `references/*.md`, `rules.json` AP-1–AP-15, 9 audit scripts) | Parts 0, 2, 4, 5, 6, 7 + 3-tier sync |
| `H1` | [«Погоди переезжать на дешёвую модель: считаем effective cost с учётом кэша»](https://habr.com/ru/companies/bitrix/articles/1008320/) + `corrections.md` | Parts 0, 5, 7 + Widget #6 |
| `H2` | [«Один timestamp, один round-robin, один плавающий список tools: 7 анти-паттернов…»](https://habr.com/ru/companies/bitrix/articles/1016734/) | Parts 0, 2, 7 + Widget #1 |
| `H3` | [«Короткий промпт ≠ дешёвый промпт: как оптимизация ломает prefix cache в LLM-агентах»](https://habr.com/ru/companies/bitrix/articles/1033822/) | Part 6 + Widget #5 |
| `H4` / `H5` | [«Синдром бесконечного окна»](https://habr.com/ru/companies/bitrix/articles/976528/) & [«Навыки агентов»](https://habr.com/ru/companies/bitrix/articles/980654/) | Parts 6, 7 |
| `DRAFTS` | Local `docs/content/2026-09-05-cache-series/drafts/`: `sticky-vs-prefix.md`, `router-state-vllm-dynamo.md`, `kv-offload.md`, `habr-cache-router-production.md`, `batch-and-cache-telegram.md` | Parts 3, 4, 5 |
| `OSS-AUDITS` | Local `reports/`: **Codex** (effort, compaction, fork, Opus prewarm), **HumanLayer**, **Cline**, **Warp**, **usage-loss** | Parts 5, 6, 7 |
| `DEMO` | Local `stream-demo/` (`00-bad.json` → `05-final.json`) | Part 7 Interactive Clinic (#7) |
| `TG` / `V1` | Telegram `TG1–TG7` + YouTube livestream [«Каждый токен на счету»](https://www.youtube.com/watch?v=X71ZfXMKslo) | Callouts & cases across Parts 0–7 |

---

## 2. External Primary Sources by Part

### Part 1 — Silicon, Attention & Model–KV Co-Design
- **DeepSeek MLA & Sparse Attention** — low-rank latent KV compression and sparse-MLA serving in vLLM.
- **vLLM Hybrid KV Cache Manager** (`vllm.ai/blog/`) — `KVCacheGroups`, SWA + Mamba/SSM sub-block shared-prefix checkpoints (`--enable-mamba-shared-prefix-checkpoint`, `--prefix-match-unit`).
- **MiniMax MSA2** — sparse attention co-designed with `MFlashKV` two-layer predictive lookahead.

### Part 2 — Inside the Serving Engine (Single-Node KV Reuse)
- **vLLM Blog & Architecture** — [vllm.ai/blog/](https://vllm.ai/blog/) (V1 Automatic Prefix Caching, lazy invalidation, block hash chains).
- **Aleksa Gordić — Inside vLLM** — [aleksagordic.com/blog/vllm](https://www.aleksagordic.com/blog/vllm) (clear architectural breakdown of vLLM scheduler, PagedAttention, and prefix caching).
- **SGLang / LMSYS** — RadixAttention, radix-tree prefix indexing, Longest Prefix Match (LPM) scheduling.
- **NVIDIA TensorRT-LLM** — [kv_cache_reuse.md](https://github.com/NVIDIA/TensorRT-LLM/blob/main/docs/source/kv_cache_reuse.md) (**Early KV Cache Reuse**, **Priority-Based Eviction & retention durations** for system prefixes, SWA `enable_branch_snapshot`).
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
- Official provider docs tracked via SHA-256 provenance in `src/data/providers.json` (OpenAI, Anthropic, Gemini, Bedrock, Azure, OpenRouter, DeepSeek, Moonshot/Kimi, Qwen, MiniMax, Mistral, xAI, Tencent, Xiaomi, YandexGPT, z.ai, Vercel AI SDK, Mastra).

### Part 6 — Agentic Loops, Tools, MCP & Context Engineering
- **Manus** — [Context Engineering for AI Agents: Lessons from Building Manus](https://manus.im/blog/Context-Engineering-for-AI-Agents-Lessons-from-Building-Manus) («KV-cache hit rate is the single most important metric for a production-stage AI agent» — logit/state-machine tool masking, append-only context, filesystem pointers, tail recitation).
- **Anthropic Engineering** — *Lessons from Building Claude Code: Prompt Caching Is Everything* & *Effective Context Engineering for AI Agents* (static/dynamic system prompt boundaries, warm-cache `/compact` summarization, micro-compaction, tool-result clearing).
- **Open-Source AI Harnesses** — comparative code-level patterns from **Claude Code**, **OpenAI Codex CLI**, **Cline**, **Aider** (`--cache-prompts`, stable repo map), **OpenCode**, **HumanLayer**, and **Warp**.
- **Conference Talk Aggregator** — [giftsofprometheus.com/agent](https://giftsofprometheus.com/agent) (AI Engineer, BAAI, Yunqi talks & transcripts for real-world quotes and cases).

### Part 7 — Security, Economics & The Cache Clinic
- **Timing Side-Channels:** *PROMPTPEEK* (NDSS 2025), *Auditing Prompt Caching in Language Model APIs* (arXiv:2502.07776), *EarlyBird*, *InputSnatch*, *PrefixWall*.
- **Defenses:** *KVGov* (cryptographic per-principal salts), vLLM `cache_salt`, ZDR & data residency boundaries.
