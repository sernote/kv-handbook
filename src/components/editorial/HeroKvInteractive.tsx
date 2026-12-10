import { useEffect, useRef, useState } from 'react';
import type { Locale } from '@/i18n';
import e1Data from '@/data/benchmarks/e1-vllm-apc.json';
import ScrubControls from '@/components/figures/ScrubControls';
import TokenRibbon, { getTokenCellGeom, type CellState } from '@/components/figures/TokenRibbon';
import { useAutoPlayOnView } from '@/components/figures/useAutoPlayOnView';

interface Props {
  locale: Locale;
}

type BeatId = 0 | 1 | 2 | 3 | 4;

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
  const [beat, setBeat] = useState<BeatId>(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const beatRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const userPinnedRef = useRef(false);

  const { markUserInteracted } = useAutoPlayOnView(stageRef, {
    onAutoState: (shouldPlay) => {
      if (!userPinnedRef.current) setIsPlaying(shouldPlay);
    },
  });

  // Discrete autoplay across the 5 beats (zero per-frame React re-renders!)
  useEffect(() => {
    if (!isPlaying) return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setIsPlaying(false);
      return;
    }
    const timer = window.setInterval(() => {
      setBeat((prev) => (((prev + 1) % 5) as BeatId));
    }, 3200);
    return () => window.clearInterval(timer);
  }, [isPlaying]);

  // Scrollytelling: advance active beat naturally as left-column cards cross viewport center on desktop
  useEffect(() => {
    if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') return;
    const mq = window.matchMedia('(min-width: 1024px)');
    if (!mq.matches) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const idx = Number((entry.target as HTMLElement).dataset.beatIdx);
            if (!Number.isNaN(idx)) {
              setBeat(idx as BeatId);
            }
          }
        }
      },
      { rootMargin: '-38% 0px -38% 0px', threshold: 0.1 },
    );

    beatRefs.current.forEach((el) => {
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, []);

  const selectBeat = (next: BeatId) => {
    userPinnedRef.current = true;
    markUserInteracted();
    setIsPlaying(false);
    setBeat(next);
  };

  const speedup16k =
    e1Data.block_sweep.find((r) => r.block_size === 16 && r.prefix_tokens === 16384)?.speedup ?? 59.8;
  const speedupLabel = speedup16k.toLocaleString(isRu ? 'ru-RU' : 'en-US', { maximumFractionDigits: 1 });

  const beats: { id: BeatId; code: string; title: string; body: string }[] = [
    {
      id: 0,
      code: '01',
      title: isRu ? 'Поток токенов и тёплый hit' : 'Token Stream & Warm Hit',
      body: isRu
        ? 'Ход N берёт 3 готовых блока из HBM (B0–B2) и запускает prefill только на новом хвосте.'
        : 'Turn N reuses 3 warm HBM blocks (B0–B2) and runs prefill only on the new suffix.',
    },
    {
      id: 1,
      code: '02',
      title: isRu ? 'Физическая сетка блоков' : 'Physical KV Block Grid',
      body: isRu
        ? 'Страничные блоки (8/16/32 токена) режут поперёк секций System/Tools — невыровненный хвост пересчитывается.'
        : 'Paged KV blocks (8/16/32 tokens) slice across System/Tools sections — unaligned tails recompute.',
    },
    {
      id: 2,
      code: '03',
      title: isRu ? 'Цепочка хэшей H₀ → H₃' : 'Chained Block Hashes H₀ → H₃',
      body: isRu
        ? `Каждый блок хэшируется вместе с предком и cache_salt — совпадение даёт ${speedupLabel}× ускорение TTFT на 16K.`
        : `Each block hashes its parent hash plus cache_salt — a full match yields ${speedupLabel}× TTFT speedup at 16K.`,
    },
    {
      id: 3,
      code: '04',
      title: isRu ? 'Каскадный сбой от 1 токена (AP-1)' : '1-Token Drift Cascade (AP-1)',
      body: isRu
        ? `Один timestamp на токене #11 меняет H₁ и каскадно обнуляет B1–B3 — штраф ${speedupLabel}× по TTFT.`
        : `One timestamp at token #11 mutates H₁ and cascades across B1–B3 — ${speedupLabel}× TTFT penalty.`,
    },
    {
      id: 4,
      code: '05',
      title: isRu ? 'Выгрузка HBM → DRAM / NVMe / RDMA' : 'HBM → DRAM / NVMe / RDMA Offload',
      body: isRu
        ? 'Когда HBM полон, холодные блоки уходят в DRAM (Mooncake), 4 KiB NVMe (MFlashKV) или RDMA (DualPath).'
        : 'When HBM fills, evicted blocks spill to DRAM (Mooncake), 4 KiB NVMe (MFlashKV), or RDMA (DualPath).',
    },
  ];

  const isGrid = beat === 1;
  const isHash = beat === 2;
  const isDrift = beat === 3;
  const isOffload = beat === 4;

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

  const W = 640;
  const H = 286;
  const xStart = 64;
  const xEnd = 624;

  return (
    <div ref={stageRef}>
      {/* Mobile-only compact tabs (< lg) */}
      <div
        role="tablist"
        className="mb-3 flex items-center gap-x-3.5 overflow-x-auto border-b border-[var(--border-subtle)] text-xs whitespace-nowrap lg:hidden"
      >
        {beats.map((b) => {
          const active = beat === b.id;
          return (
            <button
              key={b.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => selectBeat(b.id)}
              className={`cursor-pointer border-b-2 pb-2 font-sans text-xs transition ${
                active
                  ? b.id === 3
                    ? 'border-[var(--color-drift)] font-semibold text-[var(--color-drift)]'
                    : 'border-[var(--color-hit)] font-semibold text-[var(--text-primary)]'
                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <span className="mr-1 font-mono text-[10px] opacity-75">{b.code}</span>
              {b.title}
            </button>
          );
        })}
      </div>

      <div className="lg:grid lg:grid-cols-[0.38fr_0.62fr] lg:items-start lg:gap-10">
        {/* Left Column (Desktop): 5 Scrollytelling Narrative Beats */}
        <div className="hidden space-y-3 lg:block">
          {beats.map((b, idx) => {
            const active = beat === b.id;
            const isDanger = b.id === 3;
            return (
              <button
                key={b.id}
                ref={(el) => {
                  beatRefs.current[idx] = el;
                }}
                data-beat-idx={b.id}
                type="button"
                onClick={() => selectBeat(b.id)}
                className={`block w-full cursor-pointer border-l-2 py-2.5 pl-4 text-left transition-all duration-200 ${
                  active
                    ? isDanger
                      ? 'border-[var(--color-drift)] opacity-100'
                      : 'border-[var(--color-hit)] opacity-100'
                    : 'border-[var(--border-subtle)] opacity-75 hover:opacity-100'
                }`}
              >
                <div className="flex items-center gap-2 font-mono text-[11px] font-semibold">
                  <span className={active ? (isDanger ? 'text-[var(--color-drift)]' : 'text-[var(--color-hit)]') : 'text-[var(--text-muted)]'}>
                    {b.code}
                  </span>
                  <span className="text-[var(--text-primary)]">{b.title}</span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">{b.body}</p>
              </button>
            );
          })}
        </div>

        {/* Right Column (Sticky on Desktop): Spacious 640×304 Full-Width SVG Centerpiece */}
        <div className="lg:sticky lg:top-20">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="w-full h-auto select-none"
            role="img"
            aria-label={isRu ? 'Интерактивная схема жизненного цикла KV-кэша' : 'Interactive KV cache lifecycle diagram'}
          >
            {/* 1. Misaligned Semantic Brackets above (y=8..28) */}
            {SEM_SEGMENTS.map((seg) => {
              const g1 = getTokenCellGeom(seg.start, TOTAL, BS, xStart, xEnd);
              const g2 = getTokenCellGeom(seg.end, TOTAL, BS, xStart, xEnd);
              const x1 = g1.x;
              const x2 = g2.x + g2.w;
              return (
                <g key={seg.label}>
                  <path
                    d={`M ${x1} 28 L ${x1} 23 L ${x2} 23 L ${x2} 28`}
                    fill="none"
                    stroke={isGrid ? 'var(--text-primary)' : 'var(--border-strong)'}
                    strokeWidth={isGrid ? '1.5' : '1'}
                  />
                  <text
                    x={(x1 + x2) / 2}
                    y={16}
                    textAnchor="middle"
                    fill={isGrid ? 'var(--text-primary)' : 'var(--text-muted)'}
                    fontSize="10"
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight="600"
                  >
                    {seg.label}
                  </text>
                </g>
              );
            })}

            {/* 2. Two Aligned 32-Cell Proportional Ribbons */}
            <text x={8} y={51} fill="var(--text-muted)" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="600">
              Turn N-1
            </text>
            <TokenRibbon
              totalTokens={TOTAL}
              blockSize={BS}
              xStart={xStart}
              xEnd={xEnd}
              y={36}
              height={22}
              states={statesA}
            />
            <text x={8} y={87} fill="var(--text-primary)" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
              Turn N
            </text>
            <TokenRibbon
              totalTokens={TOTAL}
              blockSize={BS}
              xStart={xStart}
              xEnd={xEnd}
              y={70}
              height={26}
              states={statesB}
            />

            {/* Grid misalignment callout on Beat 02 */}
            {isGrid && (
              <g>
                {(() => {
                  const g = getTokenCellGeom(24, TOTAL, BS, xStart, xEnd);
                  return (
                    <>
                      <line x1={g.x - 2} y1={28} x2={g.x - 2} y2={106} stroke="var(--color-write)" strokeWidth="1.6" strokeDasharray="3 2" />
                      <text x={g.x + 2} y={114} fill="var(--color-write)" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="600">
                        {isRu ? 'хвост блока B3 пересчитывается' : 'unaligned B3 tail recomputes'}
                      </text>
                    </>
                  );
                })()}
              </g>
            )}

            {/* 3. Chained Hash Boxes (B0..B3) */}
            {[0, 1, 2, 3].map((b) => {
              const gStart = getTokenCellGeom(b * BS, TOTAL, BS, xStart, xEnd);
              const gEnd = getTokenCellGeom((b + 1) * BS - 1, TOTAL, BS, xStart, xEnd);
              const bx = gStart.x;
              const bw = gEnd.x + gEnd.w - gStart.x;
              const isBroken = isDrift && b >= 1;
              const isHot = !isDrift && b < 3;
              const stroke = isBroken
                ? 'var(--color-drift)'
                : isHot
                  ? 'var(--color-hit)'
                  : 'var(--color-write)';
              const fill = isBroken
                ? 'var(--color-drift-soft)'
                : isHot && (isHash || beat === 0)
                  ? 'var(--color-hit-soft)'
                  : 'var(--bg-surface)';

              return (
                <g key={b} style={{ transition: 'opacity 250ms ease' }}>
                  <rect
                    x={bx}
                    y={124}
                    width={bw}
                    height={46}
                    rx={6}
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={isHash || isDrift ? '1.7' : '1.2'}
                  />
                  <text
                    x={bx + bw / 2}
                    y={144}
                    textAnchor="middle"
                    fill="var(--text-primary)"
                    fontSize="11"
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight="700"
                  >
                    {beat >= 2 ? `B${b} · H${b}` : `B${b}`}
                  </text>
                  <text
                    x={bx + bw / 2}
                    y={161}
                    textAnchor="middle"
                    fill={stroke}
                    fontSize="9.5"
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight="600"
                  >
                    {isBroken ? (b === 1 ? 'DRIFT!' : 'MISS') : isHot ? 'HBM HIT' : 'PREFILL'}
                  </text>
                  {b < 3 && (
                    <line
                      x1={bx + bw + 1}
                      y1={147}
                      x2={bx + bw + 6}
                      y2={147}
                      stroke={isDrift && b >= 1 ? 'var(--color-drift)' : 'var(--border-strong)'}
                      strokeWidth="1.6"
                    />
                  )}
                </g>
              );
            })}

            {/* GPU animateMotion hash-chain pulse dot on Beat 03 (zero React re-renders) */}
            {isHash && isPlaying && (
              <circle r={4.5} fill="var(--color-hit)" stroke="var(--bg-page)" strokeWidth="1.2">
                <animateMotion
                  dur="1.8s"
                  repeatCount="indefinite"
                  calcMode="spline"
                  keyTimes="0;1"
                  keySplines="0.4 0 0.2 1"
                  path={`M ${xStart + 20} 147 L ${xEnd - 20} 147`}
                />
                <animate attributeName="opacity" values="0;1;1;0" keyTimes="0;0.1;0.9;1" dur="1.8s" repeatCount="indefinite" />
              </circle>
            )}

            {/* 4. Drift Cascade Banner (Beat 04) */}
            <g style={{ opacity: isDrift ? 1 : 0, transition: 'opacity 280ms ease' }}>
              <rect
                x={xStart}
                y={180}
                width={xEnd - xStart}
                height={28}
                rx={6}
                fill="var(--color-drift-soft)"
                stroke="var(--color-drift)"
                strokeWidth="1.2"
              />
              <text
                x={(xStart + xEnd) / 2}
                y={198}
                textAnchor="middle"
                fill="var(--color-drift)"
                fontSize="10.5"
                fontFamily="JetBrains Mono, monospace"
                fontWeight="700"
              >
                {isRu
                  ? `1 токен (#11) → каскадный промах B1–B3 → штраф ${speedupLabel}× по TTFT (16K)`
                  : `1 token (#11) → cascade miss B1–B3 → ${speedupLabel}× TTFT penalty (16K)`}
              </text>
            </g>

            {/* 5. Offload Memory Hierarchy Shelves (rendered cleanly on Beat 05 only) */}
            {isOffload && (
              <g style={{ transition: 'opacity 250ms ease' }}>
                <line
                  x1={xStart + 65}
                  y1={170}
                  x2={xStart + 65}
                  y2={214}
                  stroke="var(--color-evict)"
                  strokeWidth="1.5"
                  strokeDasharray="3 3"
                />
                {isPlaying && (
                  <circle r={4} fill="var(--color-evict)">
                    <animateMotion dur="1.4s" repeatCount="indefinite" path={`M ${xStart + 65} 172 L ${xStart + 65} 214`} />
                    <animate attributeName="opacity" values="0;1;1;0" keyTimes="0;0.15;0.85;1" dur="1.4s" repeatCount="indefinite" />
                  </circle>
                )}
                {[
                  { x: xStart, w: 176, title: 'DRAM · Mooncake', sub: 'PCIe Gen5 · async DMA' },
                  { x: xStart + 192, w: 176, title: 'NVMe · MFlashKV', sub: '4 KiB SSD pages · FP8' },
                  { x: xStart + 384, w: 176, title: 'RDMA · DualPath', sub: 'PE + DE NICs · 50/50' },
                ].map((shelf) => (
                  <g key={shelf.title}>
                    <rect
                      x={shelf.x}
                      y={216}
                      width={shelf.w}
                      height={56}
                      rx={7}
                      fill="var(--bg-surface)"
                      stroke="var(--color-evict)"
                      strokeWidth="1.6"
                    />
                    <text
                      x={shelf.x + shelf.w / 2}
                      y={240}
                      textAnchor="middle"
                      fill="var(--text-primary)"
                      fontSize="11"
                      fontFamily="JetBrains Mono, monospace"
                      fontWeight="700"
                    >
                    {shelf.title}
                  </text>
                    <text
                      x={shelf.x + shelf.w / 2}
                      y={258}
                      textAnchor="middle"
                      fill="var(--text-muted)"
                      fontSize="9.5"
                      fontFamily="IBM Plex Sans, sans-serif"
                    >
                      {shelf.sub}
                    </text>
                  </g>
                ))}
              </g>
            )}
          </svg>

          {/* Mobile-only synced single-sentence caption */}
          <p className="mt-2 text-center text-sm leading-snug text-[var(--text-primary)] lg:hidden">
            {beats[beat].body}
          </p>

          {/* Unified ScrubControls Bar */}
          <div className="mt-3">
            <ScrubControls
              value={beat}
              min={0}
              max={4}
              onChange={(v) => selectBeat(v as BeatId)}
              isPlaying={isPlaying}
              onTogglePlay={() => {
                userPinnedRef.current = true;
                markUserInteracted();
                setIsPlaying((p) => !p);
              }}
              onStepPrev={() => selectBeat(Math.max(0, beat - 1) as BeatId)}
              onStepNext={() => selectBeat(Math.min(4, beat + 1) as BeatId)}
              unitLabel={`0${beat + 1} / 05`}
              locale={locale}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
