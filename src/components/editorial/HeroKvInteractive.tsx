import { useEffect, useRef, useState } from 'react';
import type { Locale } from '@/i18n';
import e1Data from '@/data/benchmarks/e1-vllm-apc.json';
import ScrubControls from '@/components/figures/ScrubControls';
import TokenRibbon, { getTokenCellGeom, type CellState } from '@/components/figures/TokenRibbon';
import { useAutoPlayOnView } from '@/components/figures/useAutoPlayOnView';

interface Props {
  locale: Locale;
}

type PhaseId = 0 | 1 | 2 | 3;

// 32 cells -> 4 physical KV blocks of 8 cells, intentionally misaligned with semantic brackets!
const TOTAL = 32;
const BS = 8;
const LOOP_MS = 14000; // smooth 14-second full continuous loop at 60fps
const PHASE_KEYFRAMES: [number, number, number, number] = [20, 42, 70, 92];

const SEM_SEGMENTS = [
  { label: 'SYS', start: 0, end: 9 },
  { label: 'TOOLS / MCP', start: 10, end: 21 },
  { label: 'HIST', start: 22, end: 28 },
  { label: 'NEW', start: 29, end: 31 },
];

function phaseFromProgress(p: number): PhaseId {
  if (p < 28) return 0;
  if (p < 54) return 1;
  if (p < 80) return 2;
  return 3;
}

export default function HeroKvInteractive({ locale }: Props) {
  const isRu = locale === 'ru';
  const [progress, setProgress] = useState<number>(20); // 0..100 continuous
  const [isPlaying, setIsPlaying] = useState(false);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const lastTsRef = useRef<number | null>(null);

  const { markUserInteracted } = useAutoPlayOnView(stageRef, {
    onAutoState: (shouldPlay) => setIsPlaying(shouldPlay),
  });

  // Silky 60fps requestAnimationFrame continuous scrubber loop
  useEffect(() => {
    if (!isPlaying) {
      lastTsRef.current = null;
      return;
    }
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setIsPlaying(false);
      return;
    }

    let rafId = 0;
    let accumMs = 0;
    const FRAME_MS = 42; // ~24fps commit cadence cuts mobile CPU/battery by >2.5x while staying smooth
    const tick = (ts: number) => {
      if (lastTsRef.current === null) {
        lastTsRef.current = ts;
      }
      const dt = Math.min(80, ts - lastTsRef.current);
      lastTsRef.current = ts;
      accumMs += dt;
      if (accumMs >= FRAME_MS) {
        const deltaProgress = (accumMs / LOOP_MS) * 100;
        accumMs = 0;
        setProgress((prev) => (prev + deltaProgress) % 100);
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      lastTsRef.current = null;
    };
  }, [isPlaying]);

  const phase = phaseFromProgress(progress);

  const speedup16k =
    e1Data.block_sweep.find((r) => r.block_size === 16 && r.prefix_tokens === 16384)?.speedup ?? 59.8;
  const speedupLabel = speedup16k.toLocaleString(isRu ? 'ru-RU' : 'en-US', { maximumFractionDigits: 1 });

  const phases: { id: PhaseId; label: string; caption: string }[] = [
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
        ? `1 изменённый токен в TOOLS ломает H₁ и каскадно обнуляет B1–B3 — штраф ${speedupLabel}× по TTFT.`
        : `1 mutated token in TOOLS breaks H₁ and cascades across B1–B3 — ${speedupLabel}× TTFT penalty.`,
    },
    {
      id: 3,
      label: isRu ? '4. Выгрузка' : '4. Offload Tier',
      caption: isRu
        ? 'Когда HBM полон, блоки уходят на дальние полки: DRAM (Mooncake), NVMe 4 KiB (MFlashKV) или RDMA.'
        : 'When HBM fills, blocks spill to slower shelves: DRAM (Mooncake), 4 KiB NVMe (MFlashKV), or RDMA.',
    },
  ];

  // Continuous wave cursors derived from progress (0..100)
  const warmWaveCount = phase === 0 ? Math.min(32, Math.floor((progress / 24) * 32)) : 32;
  const driftWaveEnd = phase === 2 ? Math.min(32, 11 + Math.floor(((progress - 54) / 18) * 22)) : 11;
  const isDrift = phase === 2;
  const isOffload = phase === 3;
  const offloadOpacity = isOffload ? Math.min(1, 0.25 + ((progress - 80) / 10) * 0.75) : isDrift ? 0.14 : 0.24;
  const driftBannerOpacity = isDrift ? Math.min(1, (progress - 56) / 6) : 0;

  const statesA: CellState[] = Array.from({ length: TOTAL }, () => 'baseline');
  const statesB: CellState[] = Array.from({ length: TOTAL }, (_, idx) => {
    if (isDrift) {
      if (idx < 8) return 'hit';
      if (idx < 11) return 'tail';
      if (idx === 11) return 'mutation';
      if (idx <= driftWaveEnd) return 'ghost';
      return idx < 24 ? 'hit' : idx < 29 ? 'tail' : 'write';
    }
    if (idx > warmWaveCount) return 'ghost';
    if (idx < 24) return 'hit';
    if (idx < 29) return 'tail';
    return 'write';
  });

  const W = 460;
  const H = 236;
  const xStart = 48;
  const xEnd = 450;

  return (
    <div ref={stageRef} className="border-y border-[var(--border-subtle)] py-4">
      {/* Minimal Underline Chapter Tabs */}
      <div className="flex items-center gap-x-3.5 overflow-x-auto border-b border-[var(--border-subtle)] text-xs whitespace-nowrap">
        {phases.map((s) => {
          const active = phase === s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                markUserInteracted();
                setIsPlaying(false);
                setProgress(PHASE_KEYFRAMES[s.id]);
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

      {/* Smooth Continuous Proportional Token Ribbon SVG (zero layout jump) */}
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
                stroke={phase === 1 ? 'var(--text-secondary)' : 'var(--border-strong)'}
                strokeWidth={phase === 1 ? '1.3' : '1'}
              />
              <text
                x={(x1 + x2) / 2}
                y={16}
                textAnchor="middle"
                fill={phase === 1 ? 'var(--text-primary)' : 'var(--text-muted)'}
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

        {/* 3. Physical KV Block Brackets (y=80..118) */}
        <text x={xStart - 8} y={103} textAnchor="end" fill="var(--text-muted)" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="600">
          HBM
        </text>
        {[0, 1, 2, 3].map((b) => {
          const g1 = getTokenCellGeom(b * BS, TOTAL, BS, xStart, xEnd);
          const g2 = getTokenCellGeom((b + 1) * BS - 1, TOTAL, BS, xStart, xEnd);
          const x1 = g1.x;
          const x2 = g2.x + g2.w;
          const mid = (x1 + x2) / 2;

          const blockReached = warmWaveCount >= (b + 1) * BS - 1;
          const driftReached = isDrift && driftWaveEnd >= b * BS;

          const isHit = isDrift ? b === 0 || !driftReached : b < 3 && blockReached;
          const isBreak = isDrift && b === 1;
          const isWrite = !isDrift && b === 3 && blockReached;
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
                strokeWidth={phase === 1 || isBreak ? '1.8' : '1.2'}
                strokeDasharray={!isHit && !isBreak && !isWrite ? '4 3' : undefined}
                style={{ transition: 'stroke 240ms ease, fill 240ms ease' }}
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

        {/* 4. Dedicated Inline Status Lane (y=124..148) — smooth opacity fade, NEVER shifts layout */}
        <g style={{ opacity: driftBannerOpacity, transition: 'opacity 240ms ease' }}>
          <rect x={xStart} y={124} width={xEnd - xStart} height={22} rx={5} fill="var(--color-drift-soft)" stroke="var(--color-drift)" strokeWidth="1" />
          <text x={(xStart + xEnd) / 2} y={138.5} textAnchor="middle" fill="var(--color-drift)" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
            {isRu ? `сдвиг 1 ток. → ${speedupLabel}× штраф TTFT на 16K` : `1-tok drift → ${speedupLabel}× TTFT penalty at 16K`}
          </text>
        </g>

        {/* 5. External Offload Shelves (always mounted at y=158..226, smooth opacity glide) */}
        <g style={{ opacity: offloadOpacity }}>
          <line
            x1={114}
            y1={116}
            x2={114}
            y2={156}
            stroke="var(--color-evict)"
            strokeWidth="1.4"
            strokeDasharray="4 3"
            className={isOffload ? 'kv-flow-animated' : undefined}
          />
          <line
            x1={249}
            y1={116}
            x2={249}
            y2={156}
            stroke="var(--color-evict)"
            strokeWidth="1.4"
            strokeDasharray="4 3"
            className={isOffload ? 'kv-flow-animated' : undefined}
          />
          <line
            x1={384}
            y1={116}
            x2={384}
            y2={156}
            stroke="var(--color-evict)"
            strokeWidth="1.4"
            strokeDasharray="4 3"
            className={isOffload ? 'kv-flow-animated' : undefined}
          />

          <rect x={xStart} y={158} width={128} height={60} rx={6} fill="var(--bg-surface)" stroke="var(--color-evict)" strokeWidth="1.2" />
          <text x={xStart + 64} y={180} textAnchor="middle" fill="var(--color-evict)" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
            NVMe · MFlashKV
          </text>
          <text x={xStart + 64} y={200} textAnchor="middle" fill="var(--text-muted)" fontSize="8.5" fontFamily="JetBrains Mono, monospace">
            4 KiB SSD pages
          </text>

          <rect x={xStart + 137} y={158} width={128} height={60} rx={6} fill="var(--bg-surface)" stroke="var(--border-strong)" strokeWidth="1.2" />
          <text x={xStart + 201} y={180} textAnchor="middle" fill="var(--text-primary)" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
            DRAM · Mooncake
          </text>
          <text x={xStart + 201} y={200} textAnchor="middle" fill="var(--text-muted)" fontSize="8.5" fontFamily="JetBrains Mono, monospace">
            async DMA
          </text>

          <rect x={xStart + 274} y={158} width={128} height={60} rx={6} fill="var(--bg-surface)" stroke="var(--border-strong)" strokeWidth="1.2" />
          <text x={xStart + 338} y={180} textAnchor="middle" fill="var(--text-primary)" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
            RDMA · DualPath
          </text>
          <text x={xStart + 338} y={200} textAnchor="middle" fill="var(--text-muted)" fontSize="8.5" fontFamily="JetBrains Mono, monospace">
            PD cluster
          </text>
        </g>
      </svg>

      {/* Single Synced Narrative Sentence */}
      <p className="!mb-0 mt-2 text-center text-[13.5px] leading-snug text-[var(--text-primary)]">
        {phases[phase].caption}
      </p>

      {/* Continuous 0..100 Scrubber */}
      <div className="mt-3">
        <ScrubControls
          value={Math.round(progress)}
          min={0}
          max={100}
          onChange={(v) => {
            markUserInteracted();
            setIsPlaying(false);
            setProgress(v);
          }}
          isPlaying={isPlaying}
          onTogglePlay={() => {
            markUserInteracted();
            setIsPlaying((p) => !p);
          }}
          onStepPrev={() => {
            markUserInteracted();
            setIsPlaying(false);
            setProgress(PHASE_KEYFRAMES[Math.max(0, phase - 1)]);
          }}
          onStepNext={() => {
            markUserInteracted();
            setIsPlaying(false);
            setProgress(PHASE_KEYFRAMES[Math.min(3, phase + 1)]);
          }}
          unitLabel={`${phase + 1} / 4`}
          locale={locale}
        />
      </div>
    </div>
  );
}
