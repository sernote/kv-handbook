#!/usr/bin/env node
/**
 * Generates the static agent-ready progressive disclosure layer into dist/:
 *   L0: /llms.txt                          (< 6,000 chars: symptom/question -> URL router)
 *   L1: /{en,ru}/index.md                  (DecisionSummary of all 8 chapters + Applicability Gate)
 *   L2: /{en,ru}/chapters/<slug>/index.md  (clean Markdown per chapter, raw TeX, < 48,000 chars)
 *   L2: /{en,ru}/reference/anti-patterns.md (all 16 rules)
 *   L2: /{en,ru}/reference/providers.md    (all 20 providers with review dates & vendor docs)
 *   L2: /{en,ru}/reference/benchmarks.md   (E1, E6A, E6B, E7 summaries & conditions)
 *   L3: /data/{providers.json,rules.en.json,rules.ru.json,benchmarks/{e1,e6,e7}.json}
 *
 * Fails the build (exit 1) if any unknown JSX component appears in MDX or any contract assertion fails.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const SITE = (process.env.SITE_URL || 'https://notevskii.tech').replace(/\/$/, '');
const BASE = (process.env.BASE_PATH ?? '/kv-handbook').replace(/\/$/, '');
const FULL_BASE = `${SITE}${BASE}`;

const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
const writeOut = (rel, content) => {
  const target = path.join(DIST, rel);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content, 'utf8');
};

const providersDoc = readJson('src/data/providers.json');
const rulesEn = readJson('src/data/synced/rules.en.json');
const rulesRu = readJson('src/data/synced/rules.ru.json');
const manifest = readJson('src/data/synced/manifest.json');
const e1 = readJson('src/data/benchmarks/e1-vllm-apc.json');
const e6 = readJson('src/data/benchmarks/e6-fp8-hybrid.json');
const e7 = readJson('src/data/benchmarks/e7-streaming-itl.json');

// Parse citations.ts id -> { num, title, url }
const citationsRaw = fs.readFileSync(path.join(ROOT, 'src/data/citations.ts'), 'utf8');
const citations = new Map();
for (const m of citationsRaw.matchAll(
  /num:\s*(\d+)[\s\S]*?id:\s*'([^']+)'[\s\S]*?title:\s*'([^']+)'[\s\S]*?url:\s*'([^']+)'/g,
)) {
  citations.set(m[2], { num: m[1], title: m[3], url: m[4] });
}

function parseFrontmatter(raw) {
  const m = raw.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) throw new Error('Missing YAML frontmatter');
  const fm = {};
  for (const line of m[1].split('\n')) {
    const kv = line.match(/^([a-zA-Z0-9_]+):\s*(.*)$/);
    if (kv) {
      let val = kv[2].trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      fm[kv[1]] = val;
    }
  }
  return { fm, body: m[2] };
}

function cleanHtmlInline(s) {
  return s
    .replace(/<code>\{'([^']*)'\}<\/code>/g, '`$1`')
    .replace(/<code>\{"([^"]*)"\}<\/code>/g, '`$1`')
    .replace(/<code>([\s\S]*?)<\/code>/g, '`$1`')
    .replace(/<strong>([\s\S]*?)<\/strong>/g, '**$1**')
    .replace(/<em>([\s\S]*?)<\/em>/g, '*$1*')
    .replace(/&gt;/g, '>')
    .replace(/&lt;/g, '<')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractAttr(tag, name) {
  const m = tag.match(new RegExp(`${name}="([^"]*)"`));
  return m ? m[1] : '';
}

function renderProvidersTable(locale) {
  const ru = locale === 'ru';
  const rows = providersDoc.providers.map(
    (p) =>
      `| ${p.name} | \`${p.plane}\` | \`${p.mode}\` | ${p.last_reviewed} | [docs](${p.official_doc_url}) |`,
  );
  return [
    ru
      ? `> **Матрица 20 провайдеров, шлюзов и движков** (снимок ${manifest.synced_at.slice(0, 10)}; подробные заметки: [reference/providers.md](../../reference/providers.md), сырой JSON: [data/providers.json](../../../data/providers.json))`
      : `> **20-Surface Provider, Gateway & Engine Matrix** (snapshot ${manifest.synced_at.slice(0, 10)}; full notes: [reference/providers.md](../../reference/providers.md), raw JSON: [data/providers.json](../../../data/providers.json))`,
    '',
    ru
      ? '| Система | Слой | Режим | Проверено | Документация |'
      : '| System | Plane | Mode | Reviewed | Docs |',
    '|---|---|---|---|---|',
    ...rows,
  ].join('\n');
}

function renderRulesTable(locale) {
  const ru = locale === 'ru';
  const doc = ru ? rulesRu : rulesEn;
  const rows = doc.rules.map(
    (r) => `| \`${r.id}\` | ${r.default_severity} | ${r.summary.replace(/\|/g, '\\|')} |`,
  );
  return [
    ru
      ? `> **Каталог 16 антипаттернов (AP-1..AP-15)** (полные правила с \`search\`/\`fix\`/\`avoid\`/\`validation\`: [reference/anti-patterns.md](../../reference/anti-patterns.md), JSON: [data/rules.ru.json](../../../data/rules.ru.json))`
      : `> **16 Anti-Pattern Rules (AP-1..AP-15)** (full rules with \`search\`/\`fix\`/\`avoid\`/\`validation\`: [reference/anti-patterns.md](../../reference/anti-patterns.md), JSON: [data/rules.en.json](../../../data/rules.en.json))`,
    '',
    ru ? '| ID | Важность | Суть |' : '| ID | Severity | Summary |',
    '|---|---|---|',
    ...rows,
  ].join('\n');
}

function renderE1Summary(locale) {
  const ru = locale === 'ru';
  const s64 = e1.block_sweep.filter((r) => r.prefix_tokens === 65536);
  const lines = s64.map(
    (r) => `- \`B=${r.block_size}\`: cold ${r.cold_ttft_ms} ms -> warm p50 ${r.warm_p50_ms} ms (${r.speedup}x)`,
  );
  const ctrl = e1.large_model_control_64k;
  return [
    ru
      ? `> **Интерактивный график E1** (${e1.gpu_name}, \`${e1.model}\`, vLLM ${e1.vllm_version}, 64K):`
      : `> **Interactive Chart E1** (${e1.gpu_name}, \`${e1.model}\`, vLLM ${e1.vllm_version}, 64K):`,
    ...lines,
    `- Control \`${ctrl.model}\` (64K, B=${ctrl.block_size}): cold ${ctrl.cold_p50_ms} ms -> warm p50 ${ctrl.warm_p50_ms} ms (${ctrl.speedup}x, cached ${ctrl.warm_cached_tokens[0]})`,
    ru
      ? `> Полная сводка: [reference/benchmarks.md](../../reference/benchmarks.md) · Сырой JSON: [data/benchmarks/e1.json](../../../data/benchmarks/e1.json)`
      : `> Full summary: [reference/benchmarks.md](../../reference/benchmarks.md) · Raw JSON: [data/benchmarks/e1.json](../../../data/benchmarks/e1.json)`,
  ].join('\n');
}

function renderE6Summary(locale) {
  const ru = locale === 'ru';
  const bf = e6.part_a_fp8.util_0_90.find((r) => r.kv_label === 'bf16');
  const fp = e6.part_a_fp8.util_0_90.find((r) => r.kv_label === 'fp8');
  return [
    ru
      ? `> **Интерактивный график E6** (${e6.gpu_name}, vLLM ${e6.vllm_version}):`
      : `> **Interactive Chart E6** (${e6.gpu_name}, vLLM ${e6.vllm_version}):`,
    `- E6A (\`${e6.part_a_fp8.model}\`): BF16 ${bf.kv_cache_tokens} tok -> FP8 ${fp.kv_cache_tokens} tok (2.00x); 64K cold +4.9%, warm read -12.8%; 6-probe smoke check BF16 6/6 vs uncalibrated FP8 5/6.`,
    `- E6B (\`${e6.part_b_hybrid.model}\`): predicted & confirmed \`block_size=${e6.part_b_hybrid.resolved_block_size}\`; 831 tok = 0 cached (136.4 ms) -> 832 tok = 832 cached (44.9 ms, 3.02x); 4,160 tok = 45.2 ms (12.95x).`,
    ru
      ? `> Полная сводка: [reference/benchmarks.md](../../reference/benchmarks.md) · Сырой JSON: [data/benchmarks/e6.json](../../../data/benchmarks/e6.json)`
      : `> Full summary: [reference/benchmarks.md](../../reference/benchmarks.md) · Raw JSON: [data/benchmarks/e6.json](../../../data/benchmarks/e6.json)`,
  ].join('\n');
}

function renderE7Summary(locale) {
  const ru = locale === 'ru';
  const [a, b, c] = e7.conditions;
  return [
    ru
      ? `> **Интерактивный график E7** (\`vllm serve\`, ${e7.gpu_name}, \`${e7.model}\`, chunked prefill 8,192):`
      : `> **Interactive Chart E7** (\`vllm serve\`, ${e7.gpu_name}, \`${e7.model}\`, chunked prefill 8,192):`,
    `- A Control: BG ITL p99 ${a.bg_itl_summary.p99_ms} ms (Prom ${a.prometheus_deltas.itl_approx_p99_ms} ms), ${a.prometheus_deltas.generation_tokens_total} gen tok, ${a.bg_completed} BG reqs.`,
    `- B Cold 32K (~82% GPU prefill load): BG ITL p99 ${b.bg_itl_summary.p99_ms} ms (77x, Prom ${b.prometheus_deltas.itl_approx_p99_ms} ms), ${b.prometheus_deltas.generation_tokens_total} gen tok (-83.5%), ${b.bg_completed} BG reqs.`,
    `- C Warm 32K (APC 94.3% hit): BG ITL p99 ${c.bg_itl_summary.p99_ms} ms (-97% vs B, 2.3x vs A; Prom ${c.prometheus_deltas.itl_approx_p99_ms} ms), ${c.prometheus_deltas.generation_tokens_total} gen tok, ${c.bg_completed} BG reqs, 32K TTFT p50 ${c.pf_ttft_summary.p50_ms} ms (vs ${b.pf_ttft_summary.p50_ms} ms).`,
    ru
      ? `> Полная сводка: [reference/benchmarks.md](../../reference/benchmarks.md) · Сырой JSON: [data/benchmarks/e7.json](../../../data/benchmarks/e7.json)`
      : `> Full summary: [reference/benchmarks.md](../../reference/benchmarks.md) · Raw JSON: [data/benchmarks/e7.json](../../../data/benchmarks/e7.json)`,
  ].join('\n');
}

const SIMPLE_COMPONENTS = {
  BillComparison: (l) =>
    l === 'ru'
      ? '> **[Интерактив: Сравнение счёта]** При 100 выходных токенах скидка 90% на 90% входа режет счёт на 71%, а при 1 000 выходных токенов (5× дороже входа) — лишь на 36% (`$0,018` → `$0,01152`).'
      : '> **[Interactive: Bill Comparison]** At 100 output tokens, a 90% discount on 90% of input cuts total bill by 71%; at 1,000 output tokens (5× input price), total savings drop to 36% (`$0.018` → `$0.01152`).',
  ReusePath: (l) =>
    l === 'ru'
      ? '> **[Схема: Decode vs Prefix vs Response cache]** Внутри одного запроса KV-кэш ускоряет decode; между запросами prefix cache переиспользует общий префикс prefill; response cache возвращает готовый ответ без вызова модели.'
      : '> **[Figure: Decode vs Prefix vs Response cache]** Within one request KV cache speeds up decode; across requests prefix cache reuses shared prefill KV; response cache replays an output without invoking the model.',
  CachePlanes: (l) =>
    l === 'ru'
      ? '> **[Схема: Пять плоскостей кэша]** `engine_kv`, `external_kv`, `provider_prompt` (переиспользование KV/prefill) строго отделены от `gateway_response` и `semantic_response` (кэш готовых ответов).'
      : '> **[Figure: Five Cache Planes]** `engine_kv`, `external_kv`, and `provider_prompt` (KV/prefill reuse) are strictly distinct from `gateway_response` and `semantic_response` (response caching).',
  CausalMask: (l) =>
    l === 'ru'
      ? '> **[Схема: Каузальная маска внимания]** Токены префикса зависят только от предыдущих токенов, поэтому их K/V тензоры неизменны при добавлении нового хвоста.'
      : '> **[Figure: Causal Attention Mask]** Prefix tokens attend only to earlier tokens, so their K/V tensors remain invariant when new suffix tokens are appended.',
  AttentionHeads: (l) =>
    l === 'ru'
      ? '> **[Схема: MHA → GQA → MQA → MLA]** Сокращение числа KV-голов и переход к латентному вектору MLA уменьшают объём KV на токен в 4–10×.'
      : '> **[Figure: MHA → GQA → MQA → MLA]** Reducing KV heads and compressing into MLA latents cuts KV memory per token by 4–10×.',
  KvBlockHashSimulator: (l) =>
    l === 'ru'
      ? `> **[Симулятор: Цепочка хэшей KV-блоков и RadixAttention]** Интерактивная лаборатория: ${FULL_BASE}/ru/sim/hash/`
      : `> **[Simulator: KV-Block Hash Chain vs RadixAttention]** Interactive lab: ${FULL_BASE}/sim/hash/`,
  OffloadRooflineSimulator: (l) =>
    l === 'ru'
      ? `> **[Симулятор: Roofline выгрузки KV]** Баланс \`R × (T_recompute − T_read) − T_write\` для \`R ∈ [0, 20]\`. Интерактивная лаборатория: ${FULL_BASE}/ru/sim/roofline/`
      : `> **[Simulator: Offload vs Recompute Roofline]** Balance \`R × (T_recompute − T_read) − T_write\` for \`R ∈ [0, 20]\`. Interactive lab: ${FULL_BASE}/sim/roofline/`,
  PagePacking: (l) =>
    l === 'ru'
      ? '> **[Схема: MFlashKV 4 KiB NVMe]** 16 токенов × 256-мерный FP8-вектор = 4 096 Б = ровно одна страница NVMe 4 KiB на слой.'
      : '> **[Figure: MFlashKV 4 KiB NVMe Packing]** 16 tokens × 256-dim FP8 vector = 4,096 B = exactly one 4 KiB NVMe page per layer.',
  RoutingEvictionSimulator: (l) =>
    l === 'ru'
      ? `> **[Симулятор: Роутинг и вытеснение на N репликах]** Сравнение \`round-robin\`, \`sticky-session\`, \`prefix-pure\` и \`prefix-queue\`. Интерактивная лаборатория: ${FULL_BASE}/ru/sim/routing/`
      : `> **[Simulator: Multi-Replica Routing & Eviction]** Compares \`round-robin\`, \`sticky-session\`, \`prefix-pure\`, and \`prefix-queue\`. Interactive lab: ${FULL_BASE}/sim/routing/`,
  DualPathInteractive: (l) =>
    l === 'ru'
      ? '> **[Схема: DeepSeek DualPath]** Балансировка загрузки KV из внешнего хранилища между Storage NIC prefill-узла (Путь A) и простаивающим Storage NIC decode-узла с перебросом по RDMA (Путь B).'
      : '> **[Figure: DeepSeek DualPath]** Balances external KV reads between the Prefill Storage NIC (Path A) and idle Decode Storage NIC forwarded over RDMA (Path B).',
  UsageJsonAuditor: (l) =>
    l === 'ru'
      ? '> **[Инспектор JSON usage]** Различает включённый знаменатель (OpenAI/Gemini/vLLM) и раздельный знаменатель (Anthropic/Bedrock), где `null`/`undefined` ≠ `0`.'
      : '> **[Usage JSON Inspector]** Distinguishes inclusive denominators (OpenAI/Gemini/vLLM) from additive denominators (Anthropic/Bedrock), where `null`/`undefined` ≠ `0`.',
  HistoryCut: (l) =>
    l === 'ru'
      ? '> **[Схема: Правка истории агента]** Удаление середины 40-ходовой истории (ход #20) сохраняет 9,5K токенов, но заставляет переписать 10,5K токенов хвоста.'
      : '> **[Figure: Editing Agent History]** Deleting the middle of a 40-turn history (turn #20) keeps 9.5K cached tokens but forces rewriting 10.5K tail tokens.',
  AgentLoopSimulator: (l) =>
    l === 'ru'
      ? `> **[Симулятор: 15-ходовой агент]** Append-only \`$0,306\` (90% hit) < checkpoint \`/compact\` \`$0,331\` < скользящее окно \`$0,518\` (65% hit) < AP-4 + AP-15 \`$0,689\`. Лаборатория: ${FULL_BASE}/ru/sim/agent/`
      : `> **[Simulator: 15-Turn Agent Loop]** Append-only \`$0.306\` (90% hit) < checkpoint \`/compact\` \`$0.331\` < rolling window \`$0.518\` (65% hit) < AP-4 + AP-15 \`$0.689\`. Lab: ${FULL_BASE}/sim/agent/`,
  HonestRoiCalculator: (l) =>
    l === 'ru'
      ? `> **[Калькулятор: Честный ROI кэша]** Учитывает налог выходных токенов и доплату за запись (\`N_min = ceil((w - 1) / (1 - r))\`). Лаборатория: ${FULL_BASE}/ru/sim/roi/`
      : `> **[Calculator: Honest Paid-Write ROI]** Accounts for output-token dilution and paid cache writes (\`N_min = ceil((w - 1) / (1 - r))\`). Lab: ${FULL_BASE}/sim/roi/`,
  PrefixClinicWidget: (l) =>
    l === 'ru'
      ? `> **[Клиника префикса]** 6-шаговая стабилизация payload Responses API: общий префикс растёт с 74 Б (1%) до 5 891 Б (99%). Лаборатория: ${FULL_BASE}/ru/sim/clinic/`
      : `> **[Prefix Clinic]** 6-step Responses API payload stabilization: shared prefix grows from 74 B (1%) to 5,891 B (99%). Lab: ${FULL_BASE}/sim/clinic/`,
  CacheScorecardWidget: (l) =>
    l === 'ru'
      ? '> **[Самоаудит готовности кэша]** 5-пунктовый чек-лист: плоскость кэша, стабильность префикса в CI, контракт usage, роутинг/очереди, окупаемость записи.'
      : '> **[Cache Readiness Scorecard]** 5-point self-audit: cache plane, CI prefix stability, usage contract, routing/queues, and paid-write ROI.',
  DrylayEmbed: (l, tag) => {
    const slug = extractAttr(tag, 'slug');
    return l === 'ru'
      ? `> **[Drylay-симуляция: \`${slug}\`]** Интерактивный A/B-кейс доступен на веб-странице главы.`
      : `> **[Drylay A/B Simulation: \`${slug}\`]** Interactive case available on the chapter web page.`;
  },
};

function transformMdxToMarkdown(rawBody, locale) {
  let out = rawBody.replace(/^import\s+[\s\S]*?;\s*$/gm, '');

  // 1. DecisionSummary (multiline self-closing)
  let decisionSummary = null;
  out = out.replace(/<DecisionSummary[\s\S]*?\/>/g, (tag) => {
    const cost = extractAttr(tag, 'cost');
    const latency = extractAttr(tag, 'latency');
    const risk = extractAttr(tag, 'risk');
    const takeaway = extractAttr(tag, 'takeaway');
    decisionSummary = { cost, latency, risk, takeaway };
    const ru = locale === 'ru';
    return [
      ru ? '> **Сводка решений:**' : '> **Decision Summary:**',
      `> - **${ru ? 'Стоимость' : 'Cost'}:** ${cost}`,
      `> - **${ru ? 'Задержка' : 'Latency'}:** ${latency}`,
      `> - **${ru ? 'Риск' : 'Risk'}:** ${risk}`,
      `> - **${ru ? 'Вывод' : 'Takeaway'}:** ${takeaway}`,
    ].join('\n');
  });

  // 2. Callout & MarginNote (paired tags)
  out = out.replace(/<Callout([^>]*)>([\s\S]*?)<\/Callout>/g, (_, attrs, inner) => {
    const title = extractAttr(attrs, 'title') || (locale === 'ru' ? 'Важно' : 'Note');
    return `> **${title}:** ${cleanHtmlInline(inner)}`;
  });
  out = out.replace(/<MarginNote([^>]*)>([\s\S]*?)<\/MarginNote>/g, (_, attrs, inner) => {
    const label = extractAttr(attrs, 'label') || (locale === 'ru' ? 'Заметка' : 'Note');
    return `> **${label}:** ${cleanHtmlInline(inner)}`;
  });

  // 3. Cite (inline self-closing)
  out = out.replace(/<Cite([^>]*)\/>/g, (_, attrs) => {
    const id = extractAttr(attrs, 'id');
    const c = citations.get(id);
    if (!c) throw new Error(`Unknown citation id "${id}" in MDX`);
    return `[${c.num}](${c.url})`;
  });

  // 4. Data-driven rich components
  out = out.replace(/<ProviderMatrixWidget[^>]*\/>/g, () => renderProvidersTable(locale));
  out = out.replace(/<AntiPatternCatalog[^>]*\/>/g, () => renderRulesTable(locale));
  out = out.replace(/<BenchmarkE1Chart[^>]*\/>/g, () => renderE1Summary(locale));
  out = out.replace(/<BenchmarkE6Chart[^>]*\/>/g, () => renderE6Summary(locale));
  out = out.replace(/<BenchmarkE7Chart[^>]*\/>/g, () => renderE7Summary(locale));

  // 5. Simple registered components
  for (const [name, fn] of Object.entries(SIMPLE_COMPONENTS)) {
    out = out.replace(new RegExp(`<${name}[^>]*\\/>`, 'g'), (tag) => fn(locale, tag));
  }

  // 6. Clean HTML <details>/<summary>/<div class="reveal-body"> wrappers into clean Markdown
  out = out
    .replace(/<details[^>]*>\s*<summary>([\s\S]*?)<\/summary>\s*<div[^>]*>/g, (_, s) => `**${s.trim()}**\n`)
    .replace(/<\/div>\s*<\/details>/g, '');

  // Normalize blank lines
  out = out.replace(/\n{3,}/g, '\n\n').trim() + '\n';

  // Strict check: NO unknown JSX components left outside code fences / inline code
  const stripped = out
    .replace(/```[\s\S]*?```/g, '')
    .replace(/`[^`\n]+`/g, '');
  const unknownJsx = stripped.match(/<[A-Z][A-Za-z0-9_]*/g);
  if (unknownJsx) {
    throw new Error(`Unreplaced JSX component(s) in generated Markdown: ${[...new Set(unknownJsx)].join(', ')}`);
  }

  return { markdown: out, decisionSummary };
}

// 1. Copy L3 raw JSON data
writeOut('data/providers.json', JSON.stringify(providersDoc, null, 2) + '\n');
writeOut('data/rules.en.json', JSON.stringify(rulesEn, null, 2) + '\n');
writeOut('data/rules.ru.json', JSON.stringify(rulesRu, null, 2) + '\n');
writeOut('data/benchmarks/e1.json', JSON.stringify(e1, null, 2) + '\n');
writeOut('data/benchmarks/e6.json', JSON.stringify(e6, null, 2) + '\n');
writeOut('data/benchmarks/e7.json', JSON.stringify(e7, null, 2) + '\n');

const generatedMdFiles = [];
const chaptersMeta = { en: [], ru: [] };

// 2. Generate L2 chapter Markdown + L2 reference sheets + L1 index.md per locale
for (const locale of ['en', 'ru']) {
  const ru = locale === 'ru';
  const dir = path.join(ROOT, 'src/content/chapters', locale);
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.mdx')).sort();

  for (const file of files) {
    const slug = file.replace(/\.mdx$/, '');
    const raw = fs.readFileSync(path.join(dir, file), 'utf8');
    const { fm, body } = parseFrontmatter(raw);
    const { markdown, decisionSummary } = transformMdxToMarkdown(body, locale);

    const header = [
      `# ${ru ? 'Часть' : 'Part'} ${fm.partNumber}: ${fm.title}`,
      '',
      `> ${fm.subtitle}`,
      `> Web: ${FULL_BASE}/${locale}/chapters/${slug}/ · Index: ${FULL_BASE}/${locale}/index.md · Router: ${FULL_BASE}/llms.txt`,
      '',
    ].join('\n');

    const fullMd = header + markdown;
    const rel = `${locale}/chapters/${slug}/index.md`;
    writeOut(rel, fullMd);
    generatedMdFiles.push({ rel, chars: fullMd.length });
    chaptersMeta[locale].push({
      partNumber: Number(fm.partNumber),
      slug,
      title: fm.title,
      subtitle: fm.subtitle,
      decisionSummary,
    });
  }

  // Reference: anti-patterns.md
  const rDoc = ru ? rulesRu : rulesEn;
  const apMd = [
    ru ? '# Каталог антипаттернов префикс-кэша (AP-1..AP-15)' : '# Prefix-Caching Anti-Pattern Catalog (AP-1..AP-15)',
    '',
    ru
      ? `> Источник истины: \`sernote/audit-prompt-caching\` (${rDoc.rules.length} правил, снимок ${manifest.synced_at.slice(0, 10)}). Сырой JSON: ${FULL_BASE}/data/rules.ru.json`
      : `> Source of truth: \`sernote/audit-prompt-caching\` (${rDoc.rules.length} rules, snapshot ${manifest.synced_at.slice(0, 10)}). Raw JSON: ${FULL_BASE}/data/rules.en.json`,
    '',
    ...rDoc.rules.flatMap((r) => [
      `## ${r.id} (${r.default_severity} · ${r.category})`,
      `- **${ru ? 'Суть' : 'Summary'}:** ${r.summary}`,
      `- **${ru ? 'Где искать' : 'Search'}:** ${r.search}`,
      `- **${ru ? 'Исправление' : 'Fix'}:** ${r.fix}`,
      `- **${ru ? 'Чего избегать' : 'Avoid'}:** ${r.avoid}`,
      `- **${ru ? 'Проверка' : 'Validation'}:** ${r.validation}`,
      '',
    ]),
  ].join('\n');
  writeOut(`${locale}/reference/anti-patterns.md`, apMd);
  generatedMdFiles.push({ rel: `${locale}/reference/anti-patterns.md`, chars: apMd.length });

  // Reference: providers.md
  const provMd = [
    ru ? '# Матрица провайдеров, шлюзов и движков (20 систем)' : '# Provider, Gateway & Engine Cache Matrix (20 Surfaces)',
    '',
    ru
      ? `> Снимок ${manifest.synced_at.slice(0, 10)}. Тарифы и флаги провайдеров меняются — сверяйте актуальные детали по ссылкам на документацию вендоров. Сырой JSON: ${FULL_BASE}/data/providers.json`
      : `> Snapshot ${manifest.synced_at.slice(0, 10)}. Provider pricing and flags evolve — verify current details at the linked vendor docs. Raw JSON: ${FULL_BASE}/data/providers.json`,
    '',
    ...providersDoc.providers.flatMap((p) => [
      `## ${p.name} (\`${p.id}\`)`,
      `- **${ru ? 'Слой' : 'Plane'}:** \`${p.plane}\` · **${ru ? 'Режим' : 'Mode'}:** \`${p.mode}\` · **${ru ? 'Проверено' : 'Reviewed'}:** ${p.last_reviewed}`,
      `- **${ru ? 'Документация' : 'Official docs'}:** ${p.official_doc_url}`,
      `- **${ru ? 'Заметки' : 'Notes'}:** ${ru ? p.notes_ru : p.notes_en}`,
      '',
    ]),
  ].join('\n');
  writeOut(`${locale}/reference/providers.md`, provMd);
  generatedMdFiles.push({ rel: `${locale}/reference/providers.md`, chars: provMd.length });

  // Reference: benchmarks.md
  const benchMd = [
    ru ? '# Сводка живых GPU-экспериментов (E1, E6A, E6B, E7)' : '# Measured GPU Benchmarks Summary (E1, E6A, E6B, E7)',
    '',
    ru
      ? `> Стенд: **${e1.gpu_name}** (95 ГиБ, \`sm_120\`), CUDA ${e1.cuda_version}, vLLM ${e1.vllm_version}, \`FLASHINFER\`. Скрипты воспроизведения: https://github.com/sernote/kv-handbook/tree/main/notebooks`
      : `> Hardware: **${e1.gpu_name}** (95 GiB, \`sm_120\`), CUDA ${e1.cuda_version}, vLLM ${e1.vllm_version}, \`FLASHINFER\`. Scripts: https://github.com/sernote/kv-handbook/tree/main/notebooks`,
    '',
    '## E1: vLLM APC Block-Size Sweep & 32K Drift (Offline Single-Request)',
    renderE1Summary(locale),
    `- 64K cold baseline across 27 runs (3 runs x 3 crossed rounds x 3 block sizes): 4,965.2–5,003.8 ms (0.78% spread; 9 per-round medians: 4,978.1–4,997.5 ms, 0.39%).`,
    `- Unaligned 4,159-token tail: B=16 caches 4,144 (15 lost, 10.2 ms), B=32 caches 4,128 (31 lost, 10.3 ms), B=64 caches 4,096 (63 lost, 11.0 ms).`,
    `- 32K single-token drift (B=64, 15.1 ms warm): 0% -> 1,615.5 ms, 25% -> 1,395.2 ms, 50% -> 1,045.2 ms, 75% -> 590.0 ms, 95% -> 162.3 ms.`,
    '',
    '## E6A & E6B: FP8 KV Capacity & Hybrid 832-Token Block Cliff',
    renderE6Summary(locale),
    `- E6B operational note: default max_num_seqs=1024 failed on 95 GiB (604 Mamba blocks); ran with max_num_seqs=64 (29.31 GiB, 577 blocks, 248,778 tok -> ~124 KiB/tok effective at 8K). Opt-in vLLM 0.35.0 flags --enable-mamba-shared-prefix-checkpoint + --prefix-match-unit (e.g. 64) shrink the default 832-token cliff.`,
    '',
    '## E7: Online Streaming ITL Interference (`vllm serve`)',
    renderE7Summary(locale),
    `- Caveats: ~82% GPU prefill load (1.65 s cold 32K every 2.0 s), single chunked-prefill budget (max_num_batched_tokens=8192), single A->B->C pass.`,
    '',
  ].join('\n');
  writeOut(`${locale}/reference/benchmarks.md`, benchMd);
  generatedMdFiles.push({ rel: `${locale}/reference/benchmarks.md`, chars: benchMd.length });

  // L1 index.md
  const indexMd = [
    ru ? '# Хэндбук по Prefix & KV-кэшированию — Карта для агентов (L1)' : '# The Prefix & KV Caching Handbook — Agent Index (L1)',
    '',
    ru
      ? `> Двуязычный инженерный справочник по Prefix & KV-кэшированию LLM. Роутер L0: ${FULL_BASE}/llms.txt · Веб-версия: ${FULL_BASE}/ru/`
      : `> Bilingual engineering reference on LLM Prefix & KV Caching. L0 Router: ${FULL_BASE}/llms.txt · Web: ${FULL_BASE}/en/`,
    '',
    ru ? '## Справочники (L2) и сырые данные (L3)' : '## Reference Sheets (L2) & Raw Data (L3)',
    `- [Anti-patterns AP-1..AP-15](${FULL_BASE}/${locale}/reference/anti-patterns.md) · JSON: ${FULL_BASE}/data/rules.${locale}.json`,
    `- [20 Providers & Engines](${FULL_BASE}/${locale}/reference/providers.md) · JSON: ${FULL_BASE}/data/providers.json`,
    `- [Measured GPU Benchmarks E1/E6/E7](${FULL_BASE}/${locale}/reference/benchmarks.md) · JSONs: e1.json, e6.json, e7.json`,
    '',
    ru ? '## Главы (L2) и сводки решений' : '## Chapters (L2) & Decision Summaries',
    ...chaptersMeta[locale].flatMap((c) => [
      `### ${ru ? 'Часть' : 'Part'} ${c.partNumber}: [${c.title}](${FULL_BASE}/${locale}/chapters/${c.slug}/index.md)`,
      c.decisionSummary
        ? `- **${ru ? 'Стоимость' : 'Cost'}:** ${c.decisionSummary.cost}\n- **${ru ? 'Задержка' : 'Latency'}:** ${c.decisionSummary.latency}\n- **${ru ? 'Риск' : 'Risk'}:** ${c.decisionSummary.risk}\n- **${ru ? 'Вывод' : 'Takeaway'}:** ${c.decisionSummary.takeaway}`
        : `- ${c.subtitle}`,
      '',
    ]),
  ].join('\n');
  writeOut(`${locale}/index.md`, indexMd);
  generatedMdFiles.push({ rel: `${locale}/index.md`, chars: indexMd.length });
}

// 3. Generate L0 llms.txt (strictly < 6,000 chars)
const llmsTxt = `# The Prefix & KV Caching Handbook

> Interactive bilingual (EN + RU) engineering reference on LLM Prefix & KV Caching, with measured vLLM 0.35.0 benchmarks on NVIDIA RTX PRO 6000 Blackwell (95 GiB), 16 anti-pattern rules (AP-1..AP-15), and a 20-surface provider/engine cache matrix.

## Progressive Disclosure Map
- L1 Executive Index (all 8 chapter takeaways): [EN](${FULL_BASE}/en/index.md) · [RU](${FULL_BASE}/ru/index.md)
- L2 Reference Sheets (<15K chars each):
  - [Anti-patterns AP-1..AP-15](${FULL_BASE}/en/reference/anti-patterns.md) · [RU](${FULL_BASE}/ru/reference/anti-patterns.md)
  - [20 Providers, Gateways & Engines](${FULL_BASE}/en/reference/providers.md) · [RU](${FULL_BASE}/ru/reference/providers.md)
  - [Measured GPU Benchmarks E1/E6/E7](${FULL_BASE}/en/reference/benchmarks.md) · [RU](${FULL_BASE}/ru/reference/benchmarks.md)
- L3 Raw JSON Data (fetch only for exact calculations):
  - [providers.json](${FULL_BASE}/data/providers.json) · [rules.en.json](${FULL_BASE}/data/rules.en.json) · [rules.ru.json](${FULL_BASE}/data/rules.ru.json)
  - [e1.json](${FULL_BASE}/data/benchmarks/e1.json) · [e6.json](${FULL_BASE}/data/benchmarks/e6.json) · [e7.json](${FULL_BASE}/data/benchmarks/e7.json)

## Start by Question (EN · replace /en/ with /ru/ for Russian)
- \`cached_tokens\` is 0 or dropped unexpectedly: [Anti-patterns](${FULL_BASE}/en/reference/anti-patterns.md), [Part 6: Agents & Compaction](${FULL_BASE}/en/chapters/06-agents-mcp-compaction/index.md), [Part 5: Usage Contract](${FULL_BASE}/en/chapters/05-providers-wrappers/index.md)
- Hybrid DeltaNet/Mamba block size (832 tok), FP8 KV capacity, KV memory math: [Part 1: Silicon & Attention](${FULL_BASE}/en/chapters/01-silicon-attention/index.md), [Benchmarks](${FULL_BASE}/en/reference/benchmarks.md)
- vLLM / SGLang / TRT-LLM block size, TTFT, streaming ITL interference: [Part 2: Engine KV](${FULL_BASE}/en/chapters/02-engine-kv/index.md), [Benchmarks](${FULL_BASE}/en/reference/benchmarks.md)
- Offload KV to DRAM / NVMe / S3 vs recompute, MFlashKV, Mooncake, LMCache: [Part 3: Memory Hierarchy](${FULL_BASE}/en/chapters/03-memory-hierarchy-mflashkv/index.md)
- Multi-replica routing, sticky vs queue-aware, PD disaggregation, DualPath: [Part 4: Distributed Routing](${FULL_BASE}/en/chapters/04-distributed-routing-dualpath/index.md)
- Provider TTL, write multipliers, gateway/SDK traps (verify at linked vendor docs): [Providers](${FULL_BASE}/en/reference/providers.md), [Part 5](${FULL_BASE}/en/chapters/05-providers-wrappers/index.md)
- Security (PROMPTPEEK, cache_salt, CacheSolidarity, KVGov), paid-write ROI, final clinic: [Part 7: Security & Economics](${FULL_BASE}/en/chapters/07-security-economics-clinic/index.md)
- Five cache planes & Applicability Gate: [Part 0: The Map](${FULL_BASE}/en/chapters/00-map/index.md)

## Auditing a Repository or Production Logs
- Use the companion agent skill instead of reading prose: [audit-prompt-caching](https://github.com/sernote/audit-prompt-caching)
`;

writeOut('llms.txt', llmsTxt);

// 4. Strict build-time contract assertions
const errors = [];
if (llmsTxt.length >= 6000) errors.push(`llms.txt too large: ${llmsTxt.length} chars (limit 6,000)`);
for (const { rel, chars } of generatedMdFiles) {
  if (chars >= 48000) errors.push(`${rel} exceeds 48,000 chars (${chars})`);
}
for (const locale of ['en', 'ru']) {
  const provText = fs.readFileSync(path.join(DIST, `${locale}/reference/providers.md`), 'utf8');
  for (const p of providersDoc.providers) {
    if (!provText.includes(p.name)) errors.push(`${locale}/reference/providers.md missing provider "${p.name}"`);
  }
  const apText = fs.readFileSync(path.join(DIST, `${locale}/reference/anti-patterns.md`), 'utf8');
  for (const r of rulesEn.rules) {
    if (!apText.includes(`## ${r.id} `)) errors.push(`${locale}/reference/anti-patterns.md missing rule "${r.id}"`);
  }
}
// Verify every internal URL in llms.txt exists in dist/
for (const m of llmsTxt.matchAll(new RegExp(`${FULL_BASE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/([^\\s)]+)`, 'g'))) {
  const target = path.join(DIST, m[1]);
  if (!fs.existsSync(target)) errors.push(`Dead internal link in llms.txt: ${m[1]}`);
}

if (errors.length) {
  console.error('Agent docs generation FAILED:');
  for (const e of errors) console.error('  -', e);
  process.exit(1);
}

const maxMd = Math.max(...generatedMdFiles.map((f) => f.chars));
console.log(
  `OK: generated agent docs (llms.txt=${llmsTxt.length} chars, ${generatedMdFiles.length} Markdown files, max=${maxMd} chars, 6 JSON files, 20/20 providers, 16/16 rules).`,
);
