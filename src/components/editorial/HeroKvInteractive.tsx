import { useState } from 'react';
import type { Locale } from '@/i18n';
import e1Data from '@/data/benchmarks/e1-vllm-apc.json';

interface Props {
  locale: Locale;
}

type StepId = 0 | 1 | 2 | 3;

export default function HeroKvInteractive({ locale }: Props) {
  const isRu = locale === 'ru';
  const [step, setStep] = useState<StepId>(0);

  const speedup16k =
    e1Data.block_sweep.find((r) => r.block_size === 16 && r.prefix_tokens === 16384)?.speedup ?? 59.8;
  const speedupLabel = speedup16k.toLocaleString(isRu ? 'ru-RU' : 'en-US', { maximumFractionDigits: 1 });

  const steps: { id: StepId; short: string; caption: string }[] = [
    {
      id: 0,
      short: isRu ? '1. Тёплый hit' : '1. Warm Hit',
      caption: isRu
        ? 'Ход N переиспользует блоки 0–2 (System + Tools + History) прямо из HBM GPU и считает prefill только для нового хвоста (Блок 3).'
        : 'Turn N reuses Blocks 0–2 (System + Tools + History) straight from GPU HBM and only runs prefill on new tokens (Block 3).',
    },
    {
      id: 1,
      short: isRu ? '2. Цепочка хэшей' : '2. Hash Chain',
      caption: isRu
        ? 'Каждый KV-блок адресуется цепочкой хэшей Hᵢ = Hash(Hᵢ₋₁, Tᵢ): блок 2 совпадает только если совпали блоки 0 и 1.'
        : 'Every KV block is addressed by a chained hash Hᵢ = Hash(Hᵢ₋₁, Tᵢ): Block 2 only hits if Blocks 0 and 1 matched byte-for-byte.',
    },
    {
      id: 2,
      short: isRu ? '3. Сдвиг 1 ток.' : '3. 1-Tok Drift',
      caption: isRu
        ? `Один изменённый токен в TOOLS/MCP ломает H₁ и каскадно инвалидирует Блоки 1–3 — на 16K это штраф ${speedupLabel}× по TTFT.`
        : `A single mutated token in TOOLS/MCP breaks H₁ and cascade-invalidates Blocks 1–3 — a ${speedupLabel}× TTFT penalty at 16K.`,
    },
    {
      id: 3,
      short: isRu ? '4. Внешний KV' : '4. External KV',
      caption: isRu
        ? 'Когда HBM заполнен, блоки асинхронно выгружаются и возвращаются через NVMe (MFlashKV 4 KiB), CPU DRAM (Mooncake) или RDMA (DualPath).'
        : 'When HBM fills, blocks spill and restore asynchronously across NVMe (MFlashKV 4 KiB), CPU DRAM (Mooncake), or RDMA (DualPath).',
    },
  ];

  const isDrift = step === 2;
  const band1Active = step === 0 || step === 2;
  const band2Active = true;
  const band3Active = step === 3;

  const nextStep = () => setStep((s) => (((s + 1) % 4) as StepId));
  const prevStep = () => setStep((s) => (((s + 3) % 4) as StepId));

  return (
    <div className="figure-canvas relative overflow-hidden rounded-xl border border-[var(--border-subtle)] p-4 sm:p-5">
      {/* Top Bar: Title + Step Navigation */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono text-[11px] font-semibold tracking-wider uppercase text-[var(--text-muted)]">
          {isRu ? 'Интерактивная схема · Иерархия KV' : 'Interactive Map · KV Hierarchy'}
        </span>
        <div className="flex items-center gap-1 font-mono text-[11px]">
          <button
            type="button"
            onClick={prevStep}
            aria-label={isRu ? 'Предыдущий шаг' : 'Previous step'}
            className="cursor-pointer rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          >
            ←
          </button>
          <span className="px-1.5 text-[var(--text-muted)] tabular-nums">{step + 1}/4</span>
          <button
            type="button"
            onClick={nextStep}
            aria-label={isRu ? 'Следующий шаг' : 'Next step'}
            className="cursor-pointer rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          >
            →
          </button>
        </div>
      </div>

      {/* Step Selector Pills */}
      <div className="mb-3 flex flex-wrap gap-1.5" role="tablist" aria-label={isRu ? 'Шаги схемы' : 'Diagram steps'}>
        {steps.map((s) => {
          const active = step === s.id;
          const isDriftBtn = s.id === 2;
          return (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setStep(s.id)}
              className={`cursor-pointer rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold transition ${
                active
                  ? isDriftBtn
                    ? 'border-[var(--color-drift)] bg-[var(--color-drift-soft)] text-[var(--color-drift)]'
                    : 'border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--bg-page)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
              }`}
            >
              {s.short}
            </button>
          );
        })}
      </div>

      {/* Collision-Free 3-Band SVG with Dedicated Connector Gutters */}
      <svg
        viewBox="0 0 540 388"
        className="w-full h-auto"
        role="img"
        aria-label={isRu ? 'Интерактивная архитектура KV и префикс-кэша' : 'Interactive KV & Prefix Caching Architecture'}
      >
        <defs>
          <marker id="hk-arrow-hit" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto">
            <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="var(--color-hit)" />
          </marker>
          <marker id="hk-arrow-drift" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto">
            <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="var(--color-drift)" />
          </marker>
          <marker id="hk-arrow-write" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto">
            <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="var(--color-write)" />
          </marker>
          <marker id="hk-arrow-evict" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto">
            <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="var(--color-evict)" />
          </marker>
          <marker id="hk-arrow-muted" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto">
            <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="var(--text-muted)" />
          </marker>
        </defs>

        {/* ================= BAND 1: REQUEST STREAM (y=8..88) ================= */}
        <g
          className="cursor-pointer transition-opacity duration-200"
          style={{ opacity: band1Active ? 1 : 0.3 }}
          onClick={() => setStep(0)}
        >
          <rect
            x="8"
            y="8"
            width="524"
            height="80"
            rx="10"
            fill="var(--bg-surface)"
            stroke="var(--border-subtle)"
            strokeWidth="1.2"
          />
          <text x="20" y="25" fill="var(--text-muted)" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
            01 · {isRu ? 'ПОТОК ЗАПРОСОВ И АГЕНТОВ' : 'REQUEST & AGENT STREAM'}
          </text>

          {/* SYSTEM */}
          <rect x="20" y="35" width="116" height="40" rx="6" fill="var(--color-hit-soft)" stroke="var(--color-hit)" strokeWidth="1.3" />
          <text x="78" y="59" textAnchor="middle" fill="var(--color-hit)" fontSize="10.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
            SYSTEM
          </text>

          {/* TOOLS / MCP */}
          <rect
            x="146"
            y="35"
            width="122"
            height="40"
            rx="6"
            fill={isDrift ? 'var(--color-drift-soft)' : 'var(--color-hit-soft)'}
            stroke={isDrift ? 'var(--color-drift)' : 'var(--color-hit)'}
            strokeWidth={isDrift ? '1.8' : '1.3'}
          />
          <text
            x="207"
            y={isDrift ? '53' : '59'}
            textAnchor="middle"
            fill={isDrift ? 'var(--color-drift)' : 'var(--color-hit)'}
            fontSize="10.5"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="700"
          >
            TOOLS / MCP
          </text>
          {isDrift && (
            <text x="207" y="67" textAnchor="middle" fill="var(--color-drift)" fontSize="8.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
              {isRu ? '✕ изменён 1 ток.' : '✕ 1-tok edit'}
            </text>
          )}

          {/* HISTORY */}
          <rect x="278" y="35" width="116" height="40" rx="6" fill="var(--color-hit-soft)" stroke="var(--color-hit)" strokeWidth="1.3" />
          <text x="336" y="59" textAnchor="middle" fill="var(--color-hit)" fontSize="10.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
            HISTORY
          </text>

          {/* TURN N */}
          <rect x="404" y="35" width="116" height="40" rx="6" fill="var(--color-write-soft)" stroke="var(--color-write)" strokeWidth="1.3" />
          <text x="462" y="59" textAnchor="middle" fill="var(--color-write)" fontSize="10.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
            TURN N (NEW)
          </text>
        </g>

        {/* ================= GUTTER 1: CLEAN VERTICAL ARROWS (y=88..122) ================= */}
        <g style={{ opacity: band1Active ? 1 : 0.3 }}>
          <line x1="78" y1="88" x2="78" y2="117" stroke="var(--color-hit)" strokeWidth="1.6" markerEnd="url(#hk-arrow-hit)" />
          <line
            x1="207"
            y1="88"
            x2="207"
            y2="117"
            stroke={isDrift ? 'var(--color-drift)' : 'var(--color-hit)'}
            strokeWidth={isDrift ? '2' : '1.6'}
            className={isDrift ? 'kv-flow-animated' : undefined}
            markerEnd={isDrift ? 'url(#hk-arrow-drift)' : 'url(#hk-arrow-hit)'}
          />
          <line x1="336" y1="88" x2="336" y2="117" stroke={isDrift ? 'var(--color-drift)' : 'var(--color-hit)'} strokeWidth="1.6" markerEnd={isDrift ? 'url(#hk-arrow-drift)' : 'url(#hk-arrow-hit)'} />
          <line x1="462" y1="88" x2="462" y2="117" stroke="var(--color-write)" strokeWidth="1.5" strokeDasharray="3 3" markerEnd="url(#hk-arrow-write)" />
        </g>

        {/* ================= BAND 2: GPU HBM HASH CHAIN (y=122..236) ================= */}
        <g
          className="cursor-pointer transition-opacity duration-200"
          style={{ opacity: band2Active ? 1 : 0.3 }}
          onClick={() => setStep(step === 1 ? 2 : 1)}
        >
          <rect
            x="8"
            y="122"
            width="524"
            height="114"
            rx="10"
            fill="var(--bg-surface)"
            stroke={isDrift ? 'var(--color-drift)' : step === 1 ? 'var(--color-hit)' : 'var(--border-subtle)'}
            strokeWidth={step === 1 || isDrift ? '1.6' : '1.2'}
          />
          <text x="20" y="139" fill="var(--text-muted)" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
            02 · {isRu ? 'GPU HBM · ЦЕПОЧКА ХЭШЕЙ KV-БЛОКОВ' : 'GPU HBM · PAGED KV HASH CHAIN'}
          </text>

          {/* Block 0 */}
          <rect x="20" y="150" width="106" height="48" rx="7" fill="var(--bg-subtle)" stroke="var(--color-hit)" strokeWidth="1.6" />
          <text x="73" y="170" textAnchor="middle" fill="var(--text-primary)" fontSize="10.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
            {isRu ? 'Блок 0' : 'Block 0'}
          </text>
          <text x="73" y="187" textAnchor="middle" fill="var(--color-hit)" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
            H₀ · HIT
          </text>

          {/* H0 -> H1 */}
          <line
            x1="126"
            y1="174"
            x2="148"
            y2="174"
            stroke={isDrift ? 'var(--color-drift)' : 'var(--color-hit)'}
            strokeWidth="1.8"
            className={step === 1 || isDrift ? 'kv-flow-animated' : undefined}
            markerEnd={isDrift ? 'url(#hk-arrow-drift)' : 'url(#hk-arrow-hit)'}
          />

          {/* Block 1 */}
          <rect
            x="152"
            y="150"
            width="106"
            height="48"
            rx="7"
            fill={isDrift ? 'var(--color-drift-soft)' : 'var(--bg-subtle)'}
            stroke={isDrift ? 'var(--color-drift)' : 'var(--color-hit)'}
            strokeWidth={isDrift ? '2' : '1.6'}
          />
          <text x="205" y="170" textAnchor="middle" fill="var(--text-primary)" fontSize="10.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
            {isRu ? 'Блок 1' : 'Block 1'}
          </text>
          <text x="205" y="187" textAnchor="middle" fill={isDrift ? 'var(--color-drift)' : 'var(--color-hit)'} fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
            {isDrift ? 'H₁′ · DRIFT!' : 'H₁ · HIT'}
          </text>

          {/* H1 -> H2 */}
          <line
            x1="258"
            y1="174"
            x2="280"
            y2="174"
            stroke={isDrift ? 'var(--color-drift)' : 'var(--color-hit)'}
            strokeWidth="1.8"
            className={step === 1 || isDrift ? 'kv-flow-animated' : undefined}
            markerEnd={isDrift ? 'url(#hk-arrow-drift)' : 'url(#hk-arrow-hit)'}
          />

          {/* Block 2 */}
          <rect
            x="284"
            y="150"
            width="106"
            height="48"
            rx="7"
            fill={isDrift ? 'var(--color-drift-soft)' : 'var(--bg-subtle)'}
            stroke={isDrift ? 'var(--color-drift)' : 'var(--color-hit)'}
            strokeWidth="1.6"
          />
          <text x="337" y="170" textAnchor="middle" fill="var(--text-primary)" fontSize="10.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
            {isRu ? 'Блок 2' : 'Block 2'}
          </text>
          <text x="337" y="187" textAnchor="middle" fill={isDrift ? 'var(--color-drift)' : 'var(--color-hit)'} fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
            {isDrift ? 'H₂′ · MISS' : 'H₂ · HIT'}
          </text>

          {/* H2 -> H3 */}
          <line
            x1="390"
            y1="174"
            x2="412"
            y2="174"
            stroke={isDrift ? 'var(--color-drift)' : 'var(--color-write)'}
            strokeWidth="1.8"
            className={step === 1 || isDrift ? 'kv-flow-animated' : undefined}
            markerEnd={isDrift ? 'url(#hk-arrow-drift)' : 'url(#hk-arrow-write)'}
          />

          {/* Block 3 */}
          <rect
            x="416"
            y="150"
            width="104"
            height="48"
            rx="7"
            fill={isDrift ? 'var(--color-drift-soft)' : 'var(--color-write-soft)'}
            stroke={isDrift ? 'var(--color-drift)' : 'var(--color-write)'}
            strokeWidth="1.6"
          />
          <text x="468" y="170" textAnchor="middle" fill="var(--text-primary)" fontSize="10.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
            {isRu ? 'Блок 3' : 'Block 3'}
          </text>
          <text x="468" y="187" textAnchor="middle" fill={isDrift ? 'var(--color-drift)' : 'var(--color-write)'} fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
            {isDrift ? 'H₃′ · MISS' : 'PREFILL'}
          </text>

          {/* Inline Status Strip inside Band 2 (y=206..228) */}
          <rect
            x="20"
            y="206"
            width="500"
            height="22"
            rx="5"
            fill={isDrift ? 'var(--color-drift-soft)' : 'var(--color-hit-soft)'}
          />
          <text
            x="270"
            y="220"
            textAnchor="middle"
            fill={isDrift ? 'var(--color-drift)' : 'var(--color-hit)'}
            fontSize="9.5"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="700"
          >
            {isDrift
              ? isRu
                ? `✕ Сдвиг 1 токена → каскадный промах B1–B3 → ${speedupLabel}× штраф TTFT на 16K`
                : `✕ 1-tok drift → cascade miss B1–B3 → ${speedupLabel}× TTFT penalty at 16K`
              : step === 1
                ? isRu
                  ? 'H₀ = Hash(root, T₀, salt) → H₁ = Hash(H₀, T₁) → H₂ = Hash(H₁, T₂)'
                  : 'H₀ = Hash(root, T₀, salt) → H₁ = Hash(H₀, T₁) → H₂ = Hash(H₁, T₂)'
                : isRu
                  ? '✓ 3 из 4 блоков прочитаны из HBM (75% hit) · пересчёт только Блока 3'
                  : '✓ 3 of 4 blocks reused from HBM (75% hit) · only Block 3 runs prefill'}
          </text>
        </g>

        {/* ================= GUTTER 2: EXTERNAL SPILL CONNECTOR (y=236..270) ================= */}
        <g style={{ opacity: band3Active ? 1 : 0.32 }}>
          <line
            x1="96"
            y1="236"
            x2="96"
            y2="265"
            stroke="var(--color-evict)"
            strokeWidth="1.8"
            className={band3Active ? 'kv-flow-animated' : undefined}
            markerEnd="url(#hk-arrow-evict)"
          />
          <line
            x1="270"
            y1="236"
            x2="270"
            y2="265"
            stroke="var(--color-evict)"
            strokeWidth="1.8"
            className={band3Active ? 'kv-flow-animated' : undefined}
            markerEnd="url(#hk-arrow-evict)"
          />
          <line
            x1="444"
            y1="236"
            x2="444"
            y2="265"
            stroke="var(--color-evict)"
            strokeWidth="1.8"
            className={band3Active ? 'kv-flow-animated' : undefined}
            markerEnd="url(#hk-arrow-evict)"
          />
          <rect x="168" y="242" width="204" height="19" rx="9.5" fill="var(--bg-surface)" stroke="var(--border-subtle)" strokeWidth="1" />
          <text x="270" y="254.5" textAnchor="middle" fill="var(--color-evict)" fontSize="9" fontFamily="JetBrains Mono, monospace" fontWeight="700">
            {isRu ? 'выгрузка и возврат KV (DMA / RDMA)' : 'async KV spill & restore (DMA / RDMA)'}
          </text>
        </g>

        {/* ================= BAND 3: EXTERNAL KV & CLUSTER FABRIC (y=270..378) ================= */}
        <g
          className="cursor-pointer transition-opacity duration-200"
          style={{ opacity: band3Active ? 1 : 0.3 }}
          onClick={() => setStep(3)}
        >
          <rect
            x="8"
            y="270"
            width="524"
            height="108"
            rx="10"
            fill="var(--bg-surface)"
            stroke={band3Active ? 'var(--color-evict)' : 'var(--border-subtle)'}
            strokeWidth={band3Active ? '1.6' : '1.2'}
          />
          <text x="20" y="287" fill="var(--text-muted)" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
            03 · {isRu ? 'ВНЕШНИЙ KV И КЛАСТЕРНЫЙ ТРАНСПОРТ' : 'EXTERNAL KV & CLUSTER FABRIC'}
          </text>

          <rect x="20" y="298" width="158" height="68" rx="7" fill="var(--bg-subtle)" stroke="var(--color-evict)" strokeWidth="1.4" />
          <text x="99" y="318" textAnchor="middle" fill="var(--color-evict)" fontSize="10.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
            NVMe · MFlashKV
          </text>
          <text x="99" y="336" textAnchor="middle" fill="var(--text-secondary)" fontSize="9.5" fontFamily="IBM Plex Sans, sans-serif">
            {isRu ? 'Страницы SSD 4 KiB' : '4 KiB SSD pages'}
          </text>
          <text x="99" y="353" textAnchor="middle" fill="var(--text-muted)" fontSize="8.8" fontFamily="JetBrains Mono, monospace">
            {isRu ? '16 ток FP8 = 4 KiB/слой' : '16 tok FP8 = 4 KiB/layer'}
          </text>

          <rect x="191" y="298" width="158" height="68" rx="7" fill="var(--bg-subtle)" stroke="var(--border-strong)" strokeWidth="1.3" />
          <text x="270" y="318" textAnchor="middle" fill="var(--text-primary)" fontSize="10.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
            DRAM · Mooncake
          </text>
          <text x="270" y="336" textAnchor="middle" fill="var(--text-secondary)" fontSize="9.5" fontFamily="IBM Plex Sans, sans-serif">
            LMCache / HiCache
          </text>
          <text x="270" y="353" textAnchor="middle" fill="var(--text-muted)" fontSize="8.8" fontFamily="JetBrains Mono, monospace">
            {isRu ? 'асинхронный DMA' : 'async DMA offload'}
          </text>

          <rect x="362" y="298" width="158" height="68" rx="7" fill="var(--bg-subtle)" stroke="var(--border-strong)" strokeWidth="1.3" />
          <text x="441" y="318" textAnchor="middle" fill="var(--text-primary)" fontSize="10.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
            RDMA · DualPath
          </text>
          <text x="441" y="336" textAnchor="middle" fill="var(--text-secondary)" fontSize="9.5" fontFamily="IBM Plex Sans, sans-serif">
            llm-d / Dynamo / NIXL
          </text>
          <text x="441" y="353" textAnchor="middle" fill="var(--text-muted)" fontSize="8.8" fontFamily="JetBrains Mono, monospace">
            {isRu ? 'PD-дизагрегация' : 'PD disaggregation'}
          </text>
        </g>
      </svg>

      {/* Active Step Editorial Caption */}
      <div className="mt-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--text-secondary)]">
        <span className="mr-1.5 font-mono font-bold text-[var(--text-primary)]">{steps[step].short}:</span>
        {steps[step].caption}
      </div>
    </div>
  );
}
