import { useState } from 'react';
import type { Locale } from '@/i18n';

interface Props {
  locale: Locale;
}

type LensId = 'all' | 'axis1' | 'axis2' | 'planes';

interface NodeInfo {
  id: string;
  band: 'axis1' | 'axis2' | 'planes';
  titleEn: string;
  titleRu: string;
  descEn: string;
  descRu: string;
  leverEn: string;
  leverRu: string;
  partNum: number;
}

const NODES: Record<string, NodeInfo> = {
  prefill: {
    id: 'prefill',
    band: 'axis1',
    titleEn: 'Token Prefill',
    titleRu: 'Prefill токенов',
    descEn: 'Processes all prompt tokens in parallel via large GEMMs, saturating GPU Tensor Cores.',
    descRu: 'Прогоняет все входные токены параллельно через крупные GEMM, нагружая Tensor Cores.',
    leverEn: 'Prefix caching skips redundant prefill directly — cutting TTFT by up to 59.8× at 16K.',
    leverRu: 'Префикс-кэш напрямую пропускает повторный prefill — ускоряя TTFT до 59,8× на 16K.',
    partNum: 1,
  },
  compression: {
    id: 'compression',
    band: 'axis1',
    titleEn: 'KV Compression (GQA · MLA · FP8 · Hybrid)',
    titleRu: 'Сжатие KV (GQA · MLA · FP8 · Hybrid)',
    descEn: 'Determines how many bytes each token occupies in HBM — from 188 KiB/tok (GQA) down to 20–68 KiB/tok (Hybrid / MLA).',
    descRu: 'Определяет объём KV на токен в HBM — от 188 КиБ/ток (GQA) до 20–68 КиБ/ток (Hybrid / MLA).',
    leverEn: 'Smaller KV fits more concurrent sessions in HBM and makes PCIe/NVMe/RDMA offload viable.',
    leverRu: 'Меньший KV вмещает больше сессий в HBM и делает выгрузку по PCIe/NVMe/RDMA выгодной.',
    partNum: 1,
  },
  hierarchy: {
    id: 'hierarchy',
    band: 'axis1',
    titleEn: 'Memory Hierarchy (HBM → DRAM → 4 KiB NVMe)',
    titleRu: 'Иерархия памяти (HBM → DRAM → 4 KiB NVMe)',
    descEn: 'Spills cold KV blocks out of scarce GPU HBM into CPU DRAM, local NVMe (MFlashKV), or RDMA pools.',
    descRu: 'Выгружает остывшие KV-блоки из дефицитной HBM GPU в CPU DRAM, локальный NVMe (MFlashKV) или RDMA-пулы.',
    leverEn: 'Offload only wins when restore time beats GPU prefill recompute and read reuse amortizes writes.',
    leverRu: 'Выгрузка выигрывает только когда чтение быстрее пересчёта prefill, а повторы окупают запись.',
    partNum: 3,
  },
  decode: {
    id: 'decode',
    band: 'axis1',
    titleEn: 'Decode (Bandwidth-Bound)',
    titleRu: 'Decode (упор в полосу HBM)',
    descEn: 'Generates output tokens one by one, streaming weights + full KV cache from HBM on every step.',
    descRu: 'Генерирует выходные токены по одному, читая из HBM веса и весь KV-кэш на каждом шаге.',
    leverEn: 'Prefix caching does NOT speed up output decode — output tokens remain 4×–5× pricier.',
    leverRu: 'Префикс-кэш НЕ ускоряет генерацию ответа — выходные токены остаются в 4–5× дороже.',
    partNum: 1,
  },
  indexing: {
    id: 'indexing',
    band: 'axis2',
    titleEn: 'Engine Indexing (APC · Radix · CacheBlend)',
    titleRu: 'Индексация в движке (APC · Radix · CacheBlend)',
    descEn: 'Tracks resident KV blocks across requests via chained block hashes (vLLM) or radix trees (SGLang).',
    descRu: 'Отслеживает живые KV-блоки между запросами через цепочку хэшей (vLLM) или radix-дерево (SGLang).',
    leverEn: 'A single mutated token breaks the chained hash and cascade-invalidates every block after it.',
    leverRu: 'Один изменённый токен ломает цепочку хэшей и каскадно сбрасывает все блоки после него.',
    partNum: 2,
  },
  routers: {
    id: 'routers',
    band: 'axis2',
    titleEn: 'Cache-Aware Routers (vllm-router · llm-d · Dynamo)',
    titleRu: 'Кэш-роутеры (vllm-router · llm-d · Dynamo)',
    descEn: 'Routes requests to warm GPU replicas while balancing live queue depth and KV utilization.',
    descRu: 'Направляет запросы на тёплые реплики GPU с учётом текущей длины очереди и заполнения KV.',
    leverEn: 'Pure prefix pinning without queue weight causes hot-worker p99 spikes.',
    leverRu: 'Жёсткая привязка к префиксу без веса очереди вызывает всплеск p99 на горячем воркере.',
    partNum: 4,
  },
  agents: {
    id: 'agents',
    band: 'axis2',
    titleEn: 'APIs & Agents (MCP · AP-15 · Compaction)',
    titleRu: 'API и агенты (MCP · AP-15 · Compaction)',
    descEn: 'Keeps multi-turn agent histories append-only and stabilizes tool lists, effort flags, and breakpoints.',
    descRu: 'Держит многошаговые истории агентов append-only и стабилизирует списки инструментов и флаги.',
    leverEn: 'Rolling-window truncation rewrites history every turn; checkpoint /compact preserves prefix economics.',
    leverRu: 'Скользящее окно перезаписывает историю на каждом шаге; checkpoint /compact сохраняет экономику.',
    partNum: 6,
  },
  roi: {
    id: 'roi',
    band: 'axis2',
    titleEn: 'ROI & Security (Effective Cost · ZDR)',
    titleRu: 'ROI и безопасность (Effective Cost · ZDR)',
    descEn: 'Measures true total-bill savings (including output share & paid writes) and enforces tenant isolation.',
    descRu: 'Считает реальную экономию всего счёта (с учётом output и платной записи) и изоляцию тенантов.',
    leverEn: 'Use cache_salt / org isolation to prevent cross-tenant timing side-channels.',
    leverRu: 'Используйте cache_salt / изоляцию организаций против побочных каналов по времени.',
    partNum: 7,
  },
  engine_kv: {
    id: 'engine_kv',
    band: 'planes',
    titleEn: 'Plane 1: engine_kv (GPU HBM)',
    titleRu: 'Плоскость 1: engine_kv (GPU HBM)',
    descEn: 'Physical attention KV blocks managed inside vLLM, SGLang, or TensorRT-LLM.',
    descRu: 'Физические KV-блоки внимания внутри vLLM, SGLang или TensorRT-LLM.',
    leverEn: 'Primary metrics: prefix hit ratio and prefill TTFT.',
    leverRu: 'Главные метрики: доля попаданий префикса и prefill TTFT.',
    partNum: 2,
  },
  external_kv: {
    id: 'external_kv',
    band: 'planes',
    titleEn: 'Plane 2: external_kv (DRAM / NVMe / RDMA)',
    titleRu: 'Плоскость 2: external_kv (DRAM / NVMe / RDMA)',
    descEn: 'Offloaded KV tensors stored in Mooncake, LMCache, OffloadingConnector, or MFlashKV.',
    descRu: 'Выгруженные KV-тензоры в Mooncake, LMCache, OffloadingConnector или MFlashKV.',
    leverEn: 'Watch for cross-process hash mismatches (AP-14) and PCIe/NIC saturation.',
    leverRu: 'Следите за расхождением хэшей между процессами (AP-14) и насыщением PCIe/NIC.',
    partNum: 3,
  },
  provider_prompt: {
    id: 'provider_prompt',
    band: 'planes',
    titleEn: 'Plane 3: provider_prompt (Managed APIs)',
    titleRu: 'Плоскость 3: provider_prompt (Managed API)',
    descEn: 'Vendor-managed prefix KV on OpenAI, Anthropic, Gemini, Bedrock, and DeepSeek.',
    descRu: 'Провайдерский префикс-кэш в OpenAI, Anthropic, Gemini, Bedrock и DeepSeek.',
    leverEn: 'Watch paid-write churn (1.25×–2.0×) and usage denominator bugs.',
    leverRu: 'Следите за платной перезаписью (1,25×–2,0×) и ошибками знаменателя в usage.',
    partNum: 5,
  },
  gateway_response: {
    id: 'gateway_response',
    band: 'planes',
    titleEn: 'Plane 4: gateway_response (≠ KV Cache)',
    titleRu: 'Плоскость 4: gateway_response (≠ KV-кэш)',
    descEn: 'Exact full HTTP/LLM response cache in proxies like LiteLLM or Cloudflare AI Gateway.',
    descRu: 'Точный кэш готового HTTP/LLM-ответа в прокси вроде LiteLLM или Cloudflare AI Gateway.',
    leverEn: 'Never merge response hits into KV prefix hit-rate dashboards.',
    leverRu: 'Никогда не смешивайте хиты ответов с метриками KV/префикс-кэша.',
    partNum: 0,
  },
  semantic_response: {
    id: 'semantic_response',
    band: 'planes',
    titleEn: 'Plane 5: semantic_response (≠ KV Cache)',
    titleRu: 'Плоскость 5: semantic_response (≠ KV-кэш)',
    descEn: 'Embedding-similarity lookup returning a prior answer for a semantically close prompt.',
    descRu: 'Поиск по близости эмбеддингов, возвращающий прошлый ответ на похожий запрос.',
    leverEn: 'Risk of false-positive semantic collisions; completely separate from KV reuse.',
    leverRu: 'Риск ложных семантических коллизий; никак не связан с переиспользованием KV.',
    partNum: 0,
  },
};

export default function TwoAxesExplorer({ locale }: Props) {
  const isRu = locale === 'ru';
  const [lens, setLens] = useState<LensId>('all');
  const [selectedId, setSelectedId] = useState<string>('indexing');

  const activeNode = NODES[selectedId] ?? NODES.indexing;

  const lenses: { id: LensId; label: string }[] = [
    { id: 'all', label: isRu ? 'Обзор' : 'Overview' },
    { id: 'axis1', label: isRu ? 'Ось 1 · Внутри запроса' : 'Axis 1 · Within Request' },
    { id: 'axis2', label: isRu ? 'Ось 2 · Между запросами' : 'Axis 2 · Across Requests' },
    { id: 'planes', label: isRu ? 'Граница · 5 плоскостей' : 'Hard Boundary · 5 Planes' },
  ];

  const bandOpacity = (b: 'axis1' | 'axis2' | 'planes') => (lens === 'all' || lens === b ? 1 : 0.24);
  const isSelected = (id: string) => selectedId === id;

  return (
    <figure className="wide-breakout my-10">
      <div className="figure-canvas overflow-hidden rounded-xl border border-[var(--border-subtle)] p-4 sm:p-5">
        {/* Top Bar + Lens Selector */}
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
          <div>
            <div className="font-mono text-[11px] font-bold tracking-wider uppercase text-[var(--color-hit)]">
              {isRu ? 'Интерактивная карта · Рисунок 0.1' : 'Interactive Map · Figure 0.1'}
            </div>
            <div className="mt-0.5 font-editorial text-base font-bold text-[var(--text-primary)]">
              {isRu ? 'Две оси KV × Префикс-кэша и пять плоскостей' : 'Two Axes of KV × Prefix Caching & Five Planes'}
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label={isRu ? 'Фильтр слоёв' : 'Diagram lens'}>
            {lenses.map((l) => (
              <button
                key={l.id}
                type="button"
                role="tab"
                aria-selected={lens === l.id}
                onClick={() => setLens(l.id)}
                className={`cursor-pointer rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold transition ${
                  lens === l.id
                    ? 'border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--bg-page)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                }`}
              >
                {l.label}
              </button>
            ))}
          </div>
        </div>

        {/* Collision-Free 3-Band Interactive SVG */}
        <svg
          viewBox="0 0 800 396"
          className="w-full h-auto"
          role="img"
          aria-label="Two Axes: KV Cache vs Prefix Reuse and 5 Cache Planes"
        >
          <defs>
            <marker id="tx-arrow-evict" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto">
              <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="var(--color-evict)" />
            </marker>
            <marker id="tx-arrow-hit" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto">
              <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="var(--color-hit)" />
            </marker>
          </defs>

          {/* ================= BAND 1: AXIS 1 (y=8..106) ================= */}
          <g className="transition-opacity duration-200" style={{ opacity: bandOpacity('axis1') }}>
            <rect x="8" y="8" width="784" height="98" rx="10" fill="var(--bg-surface)" stroke="var(--border-subtle)" strokeWidth="1.2" />
            <text x="22" y="27" fill="var(--color-evict)" fontSize="10.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
              {isRu
                ? 'ОСЬ 1 · ВНУТРИ ОДНОГО ЗАПРОСА (KV MEMORY — «ЧТО ХРАНИМ И ПЕРЕНОСИМ»)'
                : 'AXIS 1 · WITHIN ONE REQUEST (KV MEMORY — “WHAT WE STORE & TRANSFER”)'}
            </text>

            {/* Prefill */}
            <g className="cursor-pointer" onClick={() => setSelectedId('prefill')}>
              <rect
                x="22"
                y="38"
                width="154"
                height="56"
                rx="7"
                fill="var(--color-write-soft)"
                stroke="var(--color-write)"
                strokeWidth={isSelected('prefill') ? '2.4' : '1.3'}
              />
              <text x="99" y="61" textAnchor="middle" fill="var(--text-primary)" fontSize="11" fontFamily="JetBrains Mono, monospace" fontWeight="700">
                {isRu ? 'Prefill токенов' : 'Token Prefill'}
              </text>
              <text x="99" y="79" textAnchor="middle" fill="var(--color-write)" fontSize="9.5" fontFamily="IBM Plex Sans, sans-serif" fontWeight="600">
                {isRu ? 'упор в вычисления' : 'compute-bound'}
              </text>
            </g>

            <line
              x1="176"
              y1="66"
              x2="212"
              y2="66"
              stroke="var(--color-evict)"
              strokeWidth="1.8"
              className={lens === 'axis1' ? 'kv-flow-animated' : undefined}
              markerEnd="url(#tx-arrow-evict)"
            />

            {/* Compression */}
            <g className="cursor-pointer" onClick={() => setSelectedId('compression')}>
              <rect
                x="216"
                y="38"
                width="174"
                height="56"
                rx="7"
                fill="var(--bg-subtle)"
                stroke="var(--color-evict)"
                strokeWidth={isSelected('compression') ? '2.4' : '1.3'}
              />
              <text x="303" y="61" textAnchor="middle" fill="var(--text-primary)" fontSize="11" fontFamily="JetBrains Mono, monospace" fontWeight="700">
                {isRu ? 'Сжатие KV' : 'KV Compression'}
              </text>
              <text x="303" y="79" textAnchor="middle" fill="var(--text-secondary)" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                GQA · MLA · FP8 · Hybrid
              </text>
            </g>

            <line
              x1="390"
              y1="66"
              x2="426"
              y2="66"
              stroke="var(--color-evict)"
              strokeWidth="1.8"
              className={lens === 'axis1' ? 'kv-flow-animated' : undefined}
              markerEnd="url(#tx-arrow-evict)"
            />

            {/* Hierarchy */}
            <g className="cursor-pointer" onClick={() => setSelectedId('hierarchy')}>
              <rect
                x="430"
                y="38"
                width="184"
                height="56"
                rx="7"
                fill="var(--color-evict-soft)"
                stroke="var(--color-evict)"
                strokeWidth={isSelected('hierarchy') ? '2.4' : '1.4'}
              />
              <text x="522" y="61" textAnchor="middle" fill="var(--text-primary)" fontSize="11" fontFamily="JetBrains Mono, monospace" fontWeight="700">
                {isRu ? 'Иерархия памяти' : 'Memory Hierarchy'}
              </text>
              <text x="522" y="79" textAnchor="middle" fill="var(--color-evict)" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="600">
                HBM → DRAM → 4 KiB NVMe
              </text>
            </g>

            <line
              x1="614"
              y1="66"
              x2="650"
              y2="66"
              stroke="var(--color-evict)"
              strokeWidth="1.8"
              className={lens === 'axis1' ? 'kv-flow-animated' : undefined}
              markerEnd="url(#tx-arrow-evict)"
            />

            {/* Decode */}
            <g className="cursor-pointer" onClick={() => setSelectedId('decode')}>
              <rect
                x="654"
                y="38"
                width="124"
                height="56"
                rx="7"
                fill="var(--bg-subtle)"
                stroke={isSelected('decode') ? 'var(--text-primary)' : 'var(--border-strong)'}
                strokeWidth={isSelected('decode') ? '2.2' : '1.3'}
              />
              <text x="716" y="61" textAnchor="middle" fill="var(--text-primary)" fontSize="11" fontFamily="JetBrains Mono, monospace" fontWeight="700">
                Decode
              </text>
              <text x="716" y="79" textAnchor="middle" fill="var(--text-muted)" fontSize="9.5" fontFamily="IBM Plex Sans, sans-serif">
                {isRu ? 'упор в память' : 'bandwidth-bound'}
              </text>
            </g>
          </g>

          {/* ================= BRIDGE GUTTER (y=106..144) — ZERO TEXT COLLISION ================= */}
          <g className="transition-opacity duration-200" style={{ opacity: lens === 'planes' ? 0.22 : 1 }}>
            <line
              x1="522"
              y1="106"
              x2="522"
              y2="139"
              stroke="var(--color-hit)"
              strokeWidth="1.8"
              className={lens === 'axis2' ? 'kv-flow-animated' : undefined}
              strokeDasharray="4 3"
              markerEnd="url(#tx-arrow-hit)"
            />
            <rect x="534" y="114" width={isRu ? '254' : '226'} height="20" rx="10" fill="var(--bg-surface)" stroke="var(--border-subtle)" strokeWidth="1" />
            <text x={isRu ? '661' : '647'} y="127.5" textAnchor="middle" fill="var(--color-hit)" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
              {isRu ? 'сохраняем и индексируем KV между запросами' : 'persist & index KV across requests'}
            </text>
          </g>

          {/* ================= BAND 2: AXIS 2 (y=144..242) ================= */}
          <g className="transition-opacity duration-200" style={{ opacity: bandOpacity('axis2') }}>
            <rect x="8" y="144" width="784" height="98" rx="10" fill="var(--bg-surface)" stroke="var(--border-subtle)" strokeWidth="1.2" />
            <text x="22" y="163" fill="var(--color-hit)" fontSize="10.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
              {isRu
                ? 'ОСЬ 2 · МЕЖДУ ЗАПРОСАМИ (PREFIX & MODULAR REUSE — «КАК ПЕРЕИСПОЛЬЗУЕМ»)'
                : 'AXIS 2 · ACROSS REQUESTS (PREFIX & MODULAR REUSE — “HOW WE REUSE”)'}
            </text>

            {/* Engine Indexing */}
            <g className="cursor-pointer" onClick={() => setSelectedId('indexing')}>
              <rect
                x="22"
                y="174"
                width="174"
                height="56"
                rx="7"
                fill="var(--color-hit-soft)"
                stroke="var(--color-hit)"
                strokeWidth={isSelected('indexing') ? '2.4' : '1.4'}
              />
              <text x="109" y="197" textAnchor="middle" fill="var(--text-primary)" fontSize="11" fontFamily="JetBrains Mono, monospace" fontWeight="700">
                {isRu ? 'Индексация в движке' : 'Engine Indexing'}
              </text>
              <text x="109" y="215" textAnchor="middle" fill="var(--color-hit)" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="600">
                APC · Radix · CacheBlend
              </text>
            </g>

            <line
              x1="196"
              y1="202"
              x2="226"
              y2="202"
              stroke="var(--color-hit)"
              strokeWidth="1.8"
              className={lens === 'axis2' ? 'kv-flow-animated' : undefined}
              markerEnd="url(#tx-arrow-hit)"
            />

            {/* Cache Routers */}
            <g className="cursor-pointer" onClick={() => setSelectedId('routers')}>
              <rect
                x="230"
                y="174"
                width="174"
                height="56"
                rx="7"
                fill="var(--bg-subtle)"
                stroke="var(--color-hit)"
                strokeWidth={isSelected('routers') ? '2.4' : '1.3'}
              />
              <text x="317" y="197" textAnchor="middle" fill="var(--text-primary)" fontSize="11" fontFamily="JetBrains Mono, monospace" fontWeight="700">
                {isRu ? 'Кэш-роутеры' : 'Cache Routers'}
              </text>
              <text x="317" y="215" textAnchor="middle" fill="var(--text-secondary)" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                vllm-router · llm-d · Dynamo
              </text>
            </g>

            <line
              x1="404"
              y1="202"
              x2="434"
              y2="202"
              stroke="var(--color-hit)"
              strokeWidth="1.8"
              className={lens === 'axis2' ? 'kv-flow-animated' : undefined}
              markerEnd="url(#tx-arrow-hit)"
            />

            {/* APIs & Agents */}
            <g className="cursor-pointer" onClick={() => setSelectedId('agents')}>
              <rect
                x="438"
                y="174"
                width="172"
                height="56"
                rx="7"
                fill="var(--bg-subtle)"
                stroke="var(--color-hit)"
                strokeWidth={isSelected('agents') ? '2.4' : '1.3'}
              />
              <text x="524" y="197" textAnchor="middle" fill="var(--text-primary)" fontSize="11" fontFamily="JetBrains Mono, monospace" fontWeight="700">
                {isRu ? 'API и агенты' : 'APIs & Agents'}
              </text>
              <text x="524" y="215" textAnchor="middle" fill="var(--text-secondary)" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                MCP · AP-15 · Compaction
              </text>
            </g>

            <line
              x1="610"
              y1="202"
              x2="640"
              y2="202"
              stroke="var(--color-hit)"
              strokeWidth="1.8"
              className={lens === 'axis2' ? 'kv-flow-animated' : undefined}
              markerEnd="url(#tx-arrow-hit)"
            />

            {/* ROI & Security */}
            <g className="cursor-pointer" onClick={() => setSelectedId('roi')}>
              <rect
                x="644"
                y="174"
                width="134"
                height="56"
                rx="7"
                fill="var(--color-drift-soft)"
                stroke="var(--color-drift)"
                strokeWidth={isSelected('roi') ? '2.4' : '1.3'}
              />
              <text x="711" y="197" textAnchor="middle" fill="var(--text-primary)" fontSize="11" fontFamily="JetBrains Mono, monospace" fontWeight="700">
                {isRu ? 'ROI и риски' : 'ROI & Security'}
              </text>
              <text x="711" y="215" textAnchor="middle" fill="var(--color-drift)" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="600">
                Effective Cost · ZDR
              </text>
            </g>
          </g>

          {/* ================= BAND 3: FIVE CACHE PLANES (y=260..386) ================= */}
          <g className="transition-opacity duration-200" style={{ opacity: bandOpacity('planes') }}>
            <rect x="8" y="260" width="784" height="126" rx="10" fill="var(--bg-surface)" stroke="var(--border-subtle)" strokeWidth="1.2" />
            <text x="22" y="280" fill="var(--text-muted)" fontSize="10" fontFamily="JetBrains Mono, monospace" fontWeight="700">
              {isRu
                ? 'ПЯТЬ ПЛОСКОСТЕЙ КЭШИРОВАНИЯ (ЖЁСТКАЯ ГРАНИЦА: KV/PREFIX REUSE ≠ RESPONSE CACHE)'
                : 'FIVE CACHE PLANES (HARD BOUNDARY: KV/PREFIX REUSE ≠ RESPONSE CACHE)'}
            </text>

            {/* 3 KV/Prefix Planes */}
            <g className="cursor-pointer" onClick={() => setSelectedId('engine_kv')}>
              <rect
                x="22"
                y="296"
                width="144"
                height="72"
                rx="7"
                fill="var(--color-hit-soft)"
                stroke="var(--color-hit)"
                strokeWidth={isSelected('engine_kv') ? '2.4' : '1.3'}
              />
              <text x="94" y="324" textAnchor="middle" fill="var(--color-hit)" fontSize="11" fontFamily="JetBrains Mono, monospace" fontWeight="700">
                engine_kv
              </text>
              <text x="94" y="346" textAnchor="middle" fill="var(--text-secondary)" fontSize="9.5" fontFamily="IBM Plex Sans, sans-serif">
                vLLM · SGLang · TRT-LLM
              </text>
            </g>

            <g className="cursor-pointer" onClick={() => setSelectedId('external_kv')}>
              <rect
                x="174"
                y="296"
                width="146"
                height="72"
                rx="7"
                fill="var(--color-evict-soft)"
                stroke="var(--color-evict)"
                strokeWidth={isSelected('external_kv') ? '2.4' : '1.3'}
              />
              <text x="247" y="324" textAnchor="middle" fill="var(--color-evict)" fontSize="11" fontFamily="JetBrains Mono, monospace" fontWeight="700">
                external_kv
              </text>
              <text x="247" y="346" textAnchor="middle" fill="var(--text-secondary)" fontSize="9.5" fontFamily="IBM Plex Sans, sans-serif">
                MFlashKV · Mooncake
              </text>
            </g>

            <g className="cursor-pointer" onClick={() => setSelectedId('provider_prompt')}>
              <rect
                x="328"
                y="296"
                width="148"
                height="72"
                rx="7"
                fill="var(--color-write-soft)"
                stroke="var(--color-write)"
                strokeWidth={isSelected('provider_prompt') ? '2.4' : '1.3'}
              />
              <text x="402" y="324" textAnchor="middle" fill="var(--color-write)" fontSize="11" fontFamily="JetBrains Mono, monospace" fontWeight="700">
                provider_prompt
              </text>
              <text x="402" y="346" textAnchor="middle" fill="var(--text-secondary)" fontSize="9.5" fontFamily="IBM Plex Sans, sans-serif">
                OpenAI · Claude · Gemini
              </text>
            </g>

            {/* Hard Boundary Wall */}
            <line x1="494" y1="292" x2="494" y2="372" stroke="var(--color-drift)" strokeWidth="2" strokeDasharray="4 3" />
            <circle cx="494" cy="332" r="11" fill="var(--bg-surface)" stroke="var(--color-drift)" strokeWidth="1.6" />
            <text x="494" y="336" textAnchor="middle" fill="var(--color-drift)" fontSize="11" fontFamily="JetBrains Mono, monospace" fontWeight="700">
              ≠
            </text>

            {/* 2 Response Planes */}
            <g className="cursor-pointer" onClick={() => setSelectedId('gateway_response')}>
              <rect
                x="512"
                y="296"
                width="128"
                height="72"
                rx="7"
                fill="var(--bg-subtle)"
                stroke={isSelected('gateway_response') ? 'var(--text-primary)' : 'var(--border-strong)'}
                strokeWidth={isSelected('gateway_response') ? '2.2' : '1.3'}
              />
              <text x="576" y="324" textAnchor="middle" fill="var(--text-primary)" fontSize="10.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
                gateway_response
              </text>
              <text x="576" y="346" textAnchor="middle" fill="var(--text-muted)" fontSize="9.5" fontFamily="IBM Plex Sans, sans-serif">
                {isRu ? 'Точный ответ прокси' : 'Exact proxy hit'}
              </text>
            </g>

            <g className="cursor-pointer" onClick={() => setSelectedId('semantic_response')}>
              <rect
                x="648"
                y="296"
                width="130"
                height="72"
                rx="7"
                fill="var(--bg-subtle)"
                stroke={isSelected('semantic_response') ? 'var(--text-primary)' : 'var(--border-strong)'}
                strokeWidth={isSelected('semantic_response') ? '2.2' : '1.3'}
              />
              <text x="713" y="324" textAnchor="middle" fill="var(--text-primary)" fontSize="10.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
                semantic_response
              </text>
              <text x="713" y="346" textAnchor="middle" fill="var(--text-muted)" fontSize="9.5" fontFamily="IBM Plex Sans, sans-serif">
                {isRu ? 'Сходство эмбеддингов' : 'Embedding match'}
              </text>
            </g>
          </g>
        </svg>

        {/* Interactive Node Inspector Drawer */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 py-3 text-xs">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono font-bold text-[var(--text-primary)]">
                {isRu ? activeNode.titleRu : activeNode.titleEn}
              </span>
              <span className="font-mono text-[10px] text-[var(--text-muted)]">
                {isRu ? '(кликните любой блок выше)' : '(click any node above)'}
              </span>
            </div>
            <p className="mt-1 leading-relaxed text-[var(--text-secondary)]">
              {isRu ? activeNode.descRu : activeNode.descEn}{' '}
              <strong className="font-semibold text-[var(--text-primary)]">
                {isRu ? activeNode.leverRu : activeNode.leverEn}
              </strong>
            </p>
          </div>
          {activeNode.partNum > 0 && (
            <a
              href={`#part-${activeNode.partNum}`}
              className="shrink-0 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono text-[11px] font-semibold text-[var(--text-primary)] transition hover:border-[var(--color-hit)] hover:text-[var(--color-hit)]"
            >
              {isRu ? `Часть ${activeNode.partNum} →` : `Part ${activeNode.partNum} →`}
            </a>
          )}
        </div>
      </div>

      <figcaption className="mt-2.5 font-mono text-xs leading-relaxed text-[var(--text-muted)]">
        {isRu
          ? 'Рисунок 0.1 — Интерактивная карта двух осей книги (KV-память внутри запроса × переиспользование префикса между запросами) и жёсткой границы между KV/prefix-плоскостями и кэшем ответов.'
          : 'Figure 0.1 — Interactive map of the two-axis mental model (within-request KV memory × cross-request prefix reuse) and the hard telemetry boundary between KV/prefix planes and response caches.'}
      </figcaption>
    </figure>
  );
}
