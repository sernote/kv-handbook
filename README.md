# The Prefix & KV Caching Handbook

**English** · [Русский](./README.ru.md)

[![Read Online](https://img.shields.io/badge/Read-Online-264bed?style=flat-square)](https://notevskii.tech/kv-handbook/en/)
[![Deploy Handbook](https://github.com/sernote/kv-handbook/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/sernote/kv-handbook/actions/workflows/deploy-pages.yml)
[![License: MIT / CC BY 4.0](https://img.shields.io/badge/License-MIT_%2F_CC_BY_4.0-555555?style=flat-square)](#license)

[![The Prefix & KV Caching Handbook](./public/og/en/home.png)](https://notevskii.tech/kv-handbook/en/)

An interactive engineering reference on LLM **Prefix & KV Caching** — from 4 KiB NVMe pages (`MFlashKV`), attention co-design (`MLA`, `Mamba/SWA`), and serving engines (`vLLM`, `SGLang`, `TensorRT-LLM`, `CacheBlend`, `LMCache`, `Mooncake`, `DualPath`) to managed provider APIs, multi-turn MCP agents, security (`PROMPTPEEK`, `KVGov`), and unit economics.

- **8 chapters** with live math, diagrams, and **25 interactive figures**
- **3 reproducible GPU benchmarks** measured on **NVIDIA RTX PRO 6000 Blackwell (95 GiB)** (`vLLM 0.35.0`)
- **Instant search (`⌘K` / `Ctrl+K`)** across chapters, sections, labs, and anti-pattern rules
- **Print-friendly light layout** that preserves active simulator settings and expands margin notes
- **Agent-ready progressive disclosure** via [`/llms.txt`](https://notevskii.tech/kv-handbook/llms.txt), clean Markdown chapters (`index.md`), reference sheets (`providers.md`, `anti-patterns.md`, `benchmarks.md`), and [`/en/agent/`](https://notevskii.tech/kv-handbook/en/agent/)

---

## Table of Contents

| Part | Chapter | Key Interactive Labs & Benchmarks |
|---|---|---|
| **0** | [The Map: Five Cache Planes & The Applicability Gate](https://notevskii.tech/kv-handbook/en/chapters/00-map/) | Cache bill breakdown, decode vs prefix vs response reuse, five cache planes |
| **1** | [Silicon, Attention & Model–KV Co-Design](https://notevskii.tech/kv-handbook/en/chapters/01-silicon-attention/) | Causal mask, MHA/GQA/MQA storage, **Experiment E6** (`2.00×` FP8 KV capacity on `Qwen3-4B-2507`, predicted & confirmed **`832`-token** hybrid block cliff on `Qwen3.8-27B`) |
| **2** | [Inside the Serving Engine: Single-Node KV Reuse](https://notevskii.tech/kv-handbook/en/chapters/02-engine-kv/) | **KV Block Hash Chain vs RadixAttention Simulator**, **Experiment E1** (`238.1×` offline single-request speedup at 64K: `4,986.4 → 20.9 ms`), **Experiment E7** (online `vllm serve` ITL p99 `−97%`), Drylay timestamp sim |
| **3** | [The Memory Hierarchy & Storage–Model Co-Design](https://notevskii.tech/kv-handbook/en/chapters/03-memory-hierarchy-mflashkv/) | **Offload vs Recompute Roofline Simulator**, `MFlashKV` 4 KiB NVMe page diagram |
| **4** | [Distributed Serving, PD Disaggregation & Routing](https://notevskii.tech/kv-handbook/en/chapters/04-distributed-routing-dualpath/) | **Multi-Replica Routing & Eviction Simulator**, Drylay session affinity sim, `DualPath` dual-path KV read diagram |
| **5** | [Managed Providers, Gateways & Wrapper Traps](https://notevskii.tech/kv-handbook/en/chapters/05-providers-wrappers/) | **20-Surface Provider, Wrapper & Engine Matrix**, **Usage JSON Inspector** |
| **6** | [Agentic Loops, Tools, MCP & Context Engineering](https://notevskii.tech/kv-handbook/en/chapters/06-agents-mcp-compaction/) | **15-Turn Agent Loop & Compaction Simulator**, Drylay API cost sim, history edit cost figure |
| **7** | [Security, CTO/CAIO Economics & The Cache Clinic](https://notevskii.tech/kv-handbook/en/chapters/07-security-economics-clinic/) | **Honest API ROI Calculator**, **16 Anti-Patterns** (`AP-1`–`AP-15` + `AP-9b`), **6-Step Prefix Clinic**, Cache Scorecard |

---

## Short Citation Permalinks

Every chapter, simulator, benchmark, and anti-pattern rule has a stable short URL (prefix with `/ru` for Russian):

| Type | Pattern | Examples |
|---|---|---|
| Parts | `/p/<0-7>` | [`/p/0`](https://notevskii.tech/kv-handbook/p/0) · [`/p/4`](https://notevskii.tech/kv-handbook/p/4) · [`/ru/p/6`](https://notevskii.tech/kv-handbook/ru/p/6) |
| Simulators | `/sim/<id>` | [`hash`](https://notevskii.tech/kv-handbook/sim/hash) · [`roofline`](https://notevskii.tech/kv-handbook/sim/roofline) · [`routing`](https://notevskii.tech/kv-handbook/sim/routing) · [`providers`](https://notevskii.tech/kv-handbook/sim/providers) · [`agent`](https://notevskii.tech/kv-handbook/sim/agent) · [`roi`](https://notevskii.tech/kv-handbook/sim/roi) · [`clinic`](https://notevskii.tech/kv-handbook/sim/clinic) |
| Experiments | `/exp/<id>` | [`/exp/e1`](https://notevskii.tech/kv-handbook/exp/e1) · [`/exp/e6`](https://notevskii.tech/kv-handbook/exp/e6) · [`/exp/e7`](https://notevskii.tech/kv-handbook/exp/e7) |
| Anti-patterns | `/ap/<code>` | [`/ap/1`](https://notevskii.tech/kv-handbook/ap/1) · [`/ap/9b`](https://notevskii.tech/kv-handbook/ap/9b) · [`/ap/15`](https://notevskii.tech/kv-handbook/ap/15) |

---

## Reproducible GPU Benchmarks

The scripts behind **Experiments E1, E6, and E7** live in [`notebooks/`](./notebooks/README.md), with raw JSON outputs saved in `src/data/benchmarks/`:

- [`notebooks/e1_vllm_apc_block_sweep.py`](./notebooks/e1_vllm_apc_block_sweep.py) — crossed 3-round vLLM APC sweep (`block_size = 16 / 32 / 64`, `1K–64K`), tail probe, 32K quadratic drift on `Qwen/Qwen3-4B-Instruct-2507`, and `Qwen/Qwen3-Coder-30B-A3B-Instruct` 64K control
- [`notebooks/e6_fp8_hybrid_kv.py`](./notebooks/e6_fp8_hybrid_kv.py) — exact `2.00×` FP8 vs BF16 KV capacity (`util=0.90` + fixed `16 GiB` control + needle check) on `Qwen/Qwen3-4B-Instruct-2507` and `832`-token hybrid block cliff on `Qwen/Qwen3.8-27B`
- [`notebooks/e7_streaming_itl_interference.py`](./notebooks/e7_streaming_itl_interference.py) — online `vllm serve` streaming TTFT and neighbor `p95/p99` ITL under cold vs warm 32K prefill interference

See [`notebooks/README.md`](./notebooks/README.md) for GPU requirements, dependencies, and exact run commands.

---

## Companion Ecosystem

- **[`sernote/audit-prompt-caching`](https://github.com/sernote/audit-prompt-caching)** — companion audit skill and scripts whose `rules.json` (`AP-1`–`AP-15` + `AP-9b`), provider SHA-256 provenance, and clinic demo payloads sync directly into this repository.
- **[Drylay](https://drylay.tech)** — interactive system simulation engine powering the live queue, affinity, and API-cost case studies embedded in Parts 2, 4, 6, and 7.

---

## Local Development

Requires **Node.js >= 20**.

```bash
npm install               # Install Astro, MDX, React, Tailwind v4, KaTeX
npm run dev               # Local dev server (http://localhost:4321/kv-handbook/en/ and /ru/)
BASE_PATH="" npm run dev  # Optional: serve at root (http://localhost:4321/en/ and /ru/)

npm run sync:check        # Verify offline snapshot integrity (rules, providers, clinic demo)
npm run check:i18n        # Verify EN <-> RU chapter, anchor, widget, i18n key, and rule parity
npm run check:simulators  # Verify simulator math, queue snapshots, billing, and usage parsing
npm run generate:og       # Regenerate bilingual OpenGraph link previews in public/og/
npm run build             # Run sync:check, check:i18n, check:simulators, tsc, and astro build
npm run preview           # Serve the production build locally
```

### Skill Sync Configuration

When no local checkout is present, `npm run sync:check` validates the committed snapshot inside `src/data/synced/`, `src/data/providers.json`, and `src/data/clinic-demo.json`. To sync directly from a local [`audit-prompt-caching`](https://github.com/sernote/audit-prompt-caching) checkout:

```bash
SKILL_SOURCE_DIR=/path/to/audit-prompt-caching npm run sync:skill
```

### Deployment

Built as a pure static site (`dist/`) and deployed automatically to **GitHub Pages** on every push to `main` via [`.github/workflows/deploy-pages.yml`](./.github/workflows/deploy-pages.yml) (`SITE_URL=https://notevskii.tech`, `BASE_PATH=/kv-handbook`). Pull requests run the same verification pipeline through [`.github/workflows/ci.yml`](./.github/workflows/ci.yml).

---

## Contributing

Found an outdated provider pricing tier, a changed vLLM/SGLang/TensorRT-LLM flag, a math error, or a translation issue? Read [`CONTRIBUTING.md`](./CONTRIBUTING.md) or open an issue using the structured templates.

See [`docs/SOURCES.md`](./docs/SOURCES.md) for the bibliography and [`docs/STYLE_GUIDE.md`](./docs/STYLE_GUIDE.md) for editorial conventions.

---

## Citation

```bibtex
@misc{notevskii2026kvhandbook,
  author       = {Notevskii, Sergei},
  title        = {The Prefix \& KV Caching Handbook},
  year         = {2026},
  howpublished = {\url{https://notevskii.tech/kv-handbook/en/}},
  note         = {Source code and benchmarks: https://github.com/sernote/kv-handbook}
}
```

---

## License

- **Source code, simulators, build scripts, and benchmark notebooks:** [MIT License](./LICENSE) (c) 2026 Sergei Notevskii.
- **Handbook prose, figures, and diagrams:** [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) (attribution required).
