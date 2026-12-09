import { useEffect, useRef, useState } from 'react';
import type { Locale } from '@/i18n';
import e1Data from '@/data/benchmarks/e1-vllm-apc.json';
import ScrubControls from '@/components/figures/ScrubControls';
import TokenRibbon, { getTokenCellGeom, type CellState } from '@/components/figures/TokenRibbon';
import { useAutoPlayOnView } from '@/components/figures/useAutoPlayOnView';

interface Props {
  locale: Locale;
}

type StepId = 0 | 1 | 2 | 3;

// 32 cells -> 4 physical KV blocks of 8 cells, intentionally misaligned with semantic brackets!
const TOTAL = 32;
const BS = 8;
const SEM_SEGMENTS = [
  { label: 'SYS', start: 0, end: 9 },
  { label: 'TOOLS / MCP', start: 10, end: 21 },
  { label: 'HIST', start: 22, end: 28 },
  { label: 'NEW', start: 29, end: 31 },
];

export default function HeroKvInteractive({ locale }: Props) {
  const isRu = locale === 'ru';
  const [step, setStep] = useState<StepId>(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const stageRef = useRef<HTMLDivElement | null>(null);

  const { markUserInteracted } = useAutoPlayOnView(stageRef, {
    onAutoState: (shouldPlay) => setIsPlaying(shouldPlay),
  });

  useEffect(() => {
    if (!isPlaying) return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setIsPlaying(false);
      return;
    }
    const timer = window.setInterval(() => {
      setStep((prev) => (((prev + 1) % 4) as StepId));
    }, 2400);
    return () => window.clearInterval(timer);
  }, [isPlaying]);

  const speedup16k =
    e1Data.block_sweep.find((r) => r.block_size === 16 && r.prefix_tokens === 16384)?.speedup ?? 59.8;
  const speedupLabel = speedup16k.toLocaleString(isRu ? 'ru-RU' : 'en-US', { maximumFractionDigits: 1 });

  const steps: { id: StepId; label: string; caption: string }[] = [
    {
      id: 0,
      label: isRu ? '1. Тёплый hit' : '1. Warm Hit',
      caption: isRu
        ? 'Ход N берёт 3 полных блока из HBM (B0–B2) и считает prefill только для нового хвоста.'
        : 'Turn N reuses 3 full HBM blocks (B0–B2) and runs prefill only on the new suffix.',
    },
    {
      id: 1,
      label: isRu ? '2. Сетка блоков' : '2. Block Grid',
      caption: isRu
        ? 'Границы физических KV-блоков режут поперёк секций System/Tools — хвост блока теряется.'
        : 'Physical KV block boundaries cut across System/Tools sections — unaligned tails recompute.',
    },
    {
      id: 2,
      label: isRu ? '3. Сдвиг 1 ток.' : '3. 1-Tok Drift',
      caption: isRu
        ? `1 изменённый токен в TOOLS ломает H₁ и обнуляет B1–B3 — штраф ${speedupLabel}× по TTFT на 16K.`
        : `1 mutated token in TOOLS breaks H₁ and invalidates B1–B3 — ${speedupLabel}× TTFT penalty at 16K.`,
    },
    {
      id: 3,
      label: isRu ? '4. Выгрузка' : '4. Offload Tier',
      caption: isRu
        ? 'Когда HBM полон, блоки уходят на более дальние полки: DRAM (Mooncake), NVMe 4 KiB (MFlashKV) или RDMA.'
        : 'When HBM fills, blocks spill to slower shelves: DRAM (Mooncake), 4 KiB NVMe (MFlashKV), or RDMA.',
    },
  ];

  const isDrift = step === 2;
  const isOffload = step === 3;

  const statesA: CellState[] = Array.from({ length: TOTAL }, () => 'baseline');
  const statesB: CellState[] = Array.from({ length: TOTAL }, (_, idx) => {
    if (isDrift) {
      if (idx < 8) return 'hit';
      if (idx < 11) return 'tail';
      if (idx === 11) return 'mutation';
      return 'ghost';
    }
    if (idx < 24) return 'hit';
    if (idx < 29) return 'tail';
    return 'write';
  });

  const W = 460;
  const H = 228;
  const xStart = 48;
  const xEnd = 450;

  return (
    <div ref={stageRef} className="border-y border-[var(--border-subtle)] py-4">
      {/* Minimal Underline Tabs */}
      <div className="flex items-center gap-x-3.5 overflow-x-auto border-b border-[var(--border-subtle)] text-xs whitespace-nowrap">
        {steps.map((s) => {
          const active = step === s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                markUserInteracted();
                setIsPlaying(false);
                setStep(s.id);
              }}
              className={`cursor-pointer border-b-2 pb-2 font-sans text-xs font-medium transition ${
                active
                  ? s.id === 2
                    ? 'border-[var(--color-drift)] font-semibold text-[var(--color-drift)]'
                    : 'border-[var(--color-hit)] font-semibold text-[var(--text-primary)]'
                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {s.label}
            </button>
          );
        })}
      </div>

      {/* Compact Proportional Token Ribbon SVG */}
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="mt-3 w-full h-auto select-none"
        role="img"
        aria-label={isRu ? 'Пропорциональная лента KV-блоков' : 'Proportional KV block token ribbon'}
      >
        {/* 1. Misaligned Semantic Brackets above (y=8..26) */}
        {SEM_SEGMENTS.map((seg) => {
          const g1 = getTokenCellGeom(seg.start, TOTAL, BS, xStart, xEnd);
          const g2 = getTokenCellGeom(seg.end, TOTAL, BS, xStart, xEnd);
          const x1 = g1.x;
          const x2 = g2.x + g2.w;
          return (
            <g key={seg.label}>
              <path
                d={`M ${x1} 26 L ${x1} 22 L ${x2} 22 L ${x2} 26`}
                fill="none"
                stroke="var(--border-strong)"
                strokeWidth="1"
              />
              <text
                x={(x1 + x2) / 2}
                y={16}
                textAnchor="middle"
                fill="var(--text-muted)"
                fontSize="9"
                fontFamily="JetBrains Mono, monospace"
                fontWeight="600"
              >
                {seg.label}
              </text>
            </g>
          );
        })}

        {/* 2. Two Aligned Proportional 32-Cell Ribbons */}
        <TokenRibbon totalTokens={TOTAL} blockSize={BS} xStart={xStart} xEnd={xEnd} y={32} height={14} states={statesA} rowLabel="Req A" />
        <TokenRibbon totalTokens={TOTAL} blockSize={BS} xStart={xStart} xEnd={xEnd} y={52} height={16} states={statesB} rowLabel="Req B" />

        {/* 3. Physical KV Block Brackets (y=80..122) */}
        <text x={xStart - 8} y={104} textAnchor="end" fill="var(--text-muted)" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="600">
          HBM
        </text>
        {[0, 1, 2, 3].map((b) => {
          const g1 = getTokenCellGeom(b * BS, TOTAL, BS, xStart, xEnd);
          const g2 = getTokenCellGeom((b + 1) * BS - 1, TOTAL, BS, xStart, xEnd);
          const x1 = g1.x;
          const x2 = g2.x + g2.w;
          const mid = (x1 + x2) / 2;

          const isHit = isDrift ? b === 0 : b < 3;
          const isBreak = isDrift && b === 1;
          const isWrite = !isDrift && b === 3;
          const stroke = isHit
            ? 'var(--color-hit)'
            : isBreak
              ? 'var(--color-drift)'
              : isWrite
                ? 'var(--color-write)'
                : 'var(--border-strong)';

          return (
            <g key={b}>
              <rect
                x={x1}
                y={82}
                width={x2 - x1}
                height={34}
                rx={5}
                fill={isHit ? 'var(--color-hit-soft)' : 'transparent'}
                stroke={stroke}
                strokeWidth={step === 1 || isBreak ? '1.8' : '1.2'}
                strokeDasharray={!isHit && !isBreak && !isWrite ? '4 3' : undefined}
              />
              <text
                x={mid}
                y={96}
                textAnchor="middle"
                fill={isHit ? 'var(--color-hit)' : isBreak ? 'var(--color-drift)' : 'var(--text-primary)'}
                fontSize="9.5"
                fontFamily="JetBrains Mono, monospace"
                fontWeight="700"
              >
                B{b} · H{b}
              </text>
              <text
                x={mid}
                y={109}
                textAnchor="middle"
                fill={isHit ? 'var(--color-hit)' : isBreak ? 'var(--color-drift)' : isWrite ? 'var(--color-write)' : 'var(--text-muted)'}
                fontSize="8.5"
                fontFamily="JetBrains Mono, monospace"
              >
                {isHit ? 'HIT' : isBreak ? '✕ DRIFT' : isWrite ? 'PREFILL' : 'MISS'}
              </text>
            </g>
          );
        })}

        {/* Drift callout or Offload Shelves (y=136..218) */}
        {isDrift ? (
          <g>
            <line x1={182} y1={116} x2={182} y2={146} stroke="var(--color-drift)" strokeWidth="1.4" strokeDasharray="3 2" />
            <rect x={xStart} y={148} width={xEnd - xStart} height={32} rx={6} fill="var(--color-drift-soft)" stroke="var(--color-drift)" strokeWidth="1.2" />
            <text x={(xStart + xEnd) / 2} y={168} textAnchor="middle" fill="var(--color-drift)" fontSize="10.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
              {isRu ? `сдвиг 1 ток. → ${speedupLabel}× штраф TTFT на 16K` : `1-tok drift → ${speedupLabel}× TTFT penalty at 16K`}
            </text>
          </g>
        ) : (
          <g style={{ opacity: isOffload ? 1 : 0.28, transition: 'opacity 280ms ease' }}>
            {/* Dashed offload connectors */}
            <line x1={114} y1={116} x2={114} y2={148} stroke="var(--color-evict)" strokeWidth="1.4" strokeDasharray="4 3" />
            <line x1={249} y1={116} x2={249} y2={148} stroke="var(--color-evict)" strokeWidth="1.4" strokeDasharray="4 3" />
            <line x1={384} y1={116} x2={384} y2={148} stroke="var(--color-evict)" strokeWidth="1.4" strokeDasharray="4 3" />

            <rect x={xStart} y={150} width={128} height={60} rx={6} fill="var(--bg-surface)" stroke="var(--color-evict)" strokeWidth="1.2" />
            <text x={xStart + 64} y={172} textAnchor="middle" fill="var(--color-evict)" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
              NVMe · MFlashKV
            </text>
            <text x={xStart + 64} y={192} textAnchor="middle" fill="var(--text-muted)" fontSize="8.5" fontFamily="JetBrains Mono, monospace">
              4 KiB SSD pages
            </text>

            <rect x={xStart + 137} y={150} width={128} height={60} rx={6} fill="var(--bg-surface)" stroke="var(--border-strong)" strokeWidth="1.2" />
            <text x={xStart + 201} y={172} textAnchor="middle" fill="var(--text-primary)" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
              DRAM · Mooncake
            </text>
            <text x={xStart + 201} y={192} textAnchor="middle" fill="var(--text-muted)" fontSize="8.5" fontFamily="JetBrains Mono, monospace">
              async DMA
            </text>

            <rect x={xStart + 274} y={150} width={128} height={60} rx={6} fill="var(--bg-surface)" stroke="var(--border-strong)" strokeWidth="1.2" />
            <text x={xStart + 338} y={172} textAnchor="middle" fill="var(--text-primary)" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
              RDMA · DualPath
            </text>
            <text x={xStart + 338} y={192} textAnchor="middle" fill="var(--text-muted)" fontSize="8.5" fontFamily="JetBrains Mono, monospace">
              PD cluster
            </text>
          </g>
        )}
      </svg>

      {/* Single Synced Narrative Sentence */}
      <p className="!mb-0 mt-2 text-center text-[13.5px] leading-snug text-[var(--text-primary)]">
        {steps[step].caption}
      </p>

      {/* Compact Scrub Controls */}
      <div className="mt-3">
        <ScrubControls
          value={step}
          min={0}
          max={3}
          onChange={(v) => {
            markUserInteracted();
            setIsPlaying(false);
            setStep(v as StepId);
          }}
          isPlaying={isPlaying}
          onTogglePlay={() => {
            markUserInteracted();
            setIsPlaying((p) => !p);
          }}
          onStepPrev={() => {
            markUserInteracted();
            setIsPlaying(false);
            setStep(Math.max(0, step - 1) as StepId);
          }}
          onStepNext={() => {
            markUserInteracted();
            setIsPlaying(false);
            setStep(Math.min(3, step + 1) as StepId);
          }}
          unitLabel={`${step + 1} / 4`}
          locale={locale}
        />
      </div>
    </div>
  );
}
