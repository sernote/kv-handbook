# Contributing

Thank you for helping keep **The Prefix & KV Caching Handbook** accurate and useful.

## Ways to contribute

- **Report outdated provider or engine specs:** managed provider caching rules, pricing tiers, TTLs, and serving engine flags (`vLLM`, `SGLang`, `TensorRT-LLM`, `llama-server`, `Ollama`, `MLX-LM`) evolve fast. Use the **Provider / Engine Update** issue template and include a link to the primary documentation or release notes.
- **Report factual, formula, or simulator errors:** use the **Content Correction** issue template with the chapter URL, anchor (e.g. `#sim-roi`), and reproduction details.
- **Submit a pull request:** typo fixes, clearer explanations, updated docs links, and verified benchmark data are welcome.

## EN / RU parity rules

This handbook is strictly bilingual. Every structural change must stay aligned between `src/content/chapters/en/` and `src/content/chapters/ru/`:

1. Match `##` heading counts and `sectionIds` in chapter frontmatter.
2. Keep the same embedded MDX components (`<Callout>`, `<MarginNote>`, simulators, charts) in both locales.
3. Mirror any new interactive figure in `practices` inside [`src/lib/contents.ts`](./src/lib/contents.ts) and render it with `client:visible`.
4. Follow [`docs/STYLE_GUIDE.md`](./docs/STYLE_GUIDE.md) for tone and Russian terminology.

`npm run check:i18n` enforces structural parity automatically.

## Synced data (`src/data/synced/`)

Do **not** edit `src/data/synced/rules.*.json` or `src/data/synced/manifest.json` by hand. Those files are synced from [`sernote/audit-prompt-caching`](https://github.com/sernote/audit-prompt-caching) via `scripts/sync-skill-data.mjs`. To change an anti-pattern rule (`AP-1`–`AP-15`, `AP-9b`), open an issue or PR in `audit-prompt-caching` first.

## Local verification

Before opening a pull request, run:

```bash
npm run check:i18n
npm run check:simulators
npx tsc --noEmit
npx astro build
```

Or run the full pipeline in one command (uses the offline snapshot if no local `audit-prompt-caching` checkout is present):

```bash
npm run build
```

If you change cover art, chapter illustrations, or short chapter titles, regenerate OpenGraph cards:

```bash
npm run generate:og
```

## License

By contributing, you agree that code contributions are licensed under the [MIT License](./LICENSE) and handbook prose, figures, and diagrams are licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
