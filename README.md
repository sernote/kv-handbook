# The Prefix & KV Caching Handbook / Хэндбук по Prefix & KV-кэшированию

Bilingual (EN + RU) interactive engineering handbook on LLM KV & Prefix Caching — from 4 KiB NVMe pages (`MFlashKV`), attention co-design (`MLA`, `Mamba/SWA`), and serving engines (`vLLM`, `SGLang`, `CacheBlend`, `LMCache`, `Dynamo`, `DualPath`) to managed provider APIs, multi-turn MCP agents, security (`PROMPTPEEK`/`KVGov`), and CTO/CAIO unit economics.

## Commands

```bash
npm install          # Install Astro, MDX, React, Tailwind v4, KaTeX
npm run dev          # Local dev server (http://localhost:4321/en/ and /ru/)
npm run sync:skill   # 3-tier sync from audit-prompt-caching (rules.json, SHA-256 providers, clinic demo)
npm run sync:check   # Verify zero drift against skill references and 100% EN/RU rule parity
npm run check:i18n   # Verify EN ↔ RU chapter, anchor, widget, i18n key, and rule parity
npm run check:simulators # Check example values, queue snapshots, billing and usage parsing
npm run generate:og  # Render bilingual link previews from the cover and chapter illustrations
npm run build        # Check synced data, translations, simulator math and TypeScript, then build dist/
npm run preview      # Serve the production build locally
```

## Reader and figures

Open `/ru/` or `/en/` for the full book. Press **⌘K** or **Ctrl+K** to find chapters, sections, interactive figures and AP rules. Each figure has a link to its position in the current edition.

The full book and individual chapters share the reader styles and figure controls. The browser’s Print command uses a light layout in either theme, preserves the current figure settings and expands the chapter notes.

When adding a figure, use a stable ID in both languages, add it to `practices` in `src/lib/contents.ts` and render it with `client:visible` in both MDX files. Regenerate the link previews after changing the cover drawing, chapter illustrations or short titles.

## Deployment

Pure static output (`dist/`) designed for a dedicated standalone domain on Cloudflare Pages (custom domain, automatic HTTPS, PR previews, zero backend).

## Skill Sync Configuration

By default, `scripts/sync-skill-data.mjs` reads from `/Users/notevskii/.agents/skills/audit-prompt-caching` (read-only). Override with:

```bash
SKILL_SOURCE_DIR=/path/to/audit-prompt-caching npm run sync:check
```

## Roadmap

- **Phase 0 (Done):** Astro + MDX + React + Tailwind + KaTeX scaffold, Distill/HF editorial design system, EN + RU parity CI, 3-tier skill sync, 8-part skeleton, curated `docs/SOURCES.md`.
- **Phase 1 (Done):** Golden Vertical Slice — full Part 0 & Part 2 (EN + RU), Interactive Simulator #1 (KV-Block Hash Chain vs Radix Tree), and Colab Pro+ NVIDIA L4 (24 GB) Experiment E1 (`Qwen/Qwen3-8B`, CUDA Graphs).
- **Phase 2 (Done):** Parts 1, 3, 4 (EN + RU) + Roofline Explorer (#2) + Routing & Eviction Simulator (#3) + DualPath SVG + live Colab L4 Experiment E6 (`Qwen3-8B` FP8 KV + `Qwen3.5-4B` hybrid `block_size=576`).
- **Phase 3 (Done):** Parts 5, 6, 7 (EN + RU — all 8/8 parts complete) + Live Provider Matrix (#4) + 15-Turn Agent Loop Timeline (#5) + Honest ROI Calculator (#6) + Synced AP-1–AP-15 Catalog + 6-Step Prefix Clinic (#7).
- **Phase 4:** The reader, 24 interactive figures, bilingual OG cards and short citation permalinks (`/ap/15`, `/sim/roi`) are in place. Final EN/RU editing and the standalone Cloudflare Pages launch remain.
