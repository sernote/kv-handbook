import { useEffect, useMemo, useRef, useState } from 'react';
import type { Locale } from '@/i18n';
import FigureStage from '@/components/figures/FigureStage';
import ScrubControls, { type ScrubBookmark } from '@/components/figures/ScrubControls';
import TokenRibbon, { getTokenCellGeom, type CellState } from '@/components/figures/TokenRibbon';
import { useAutoPlayOnView } from '@/components/figures/useAutoPlayOnView';

interface Props {
  locale: Locale;
}

type BlockSize = 8 | 16 | 32;
type SglangPageSize = 1 | 16;
type PresetId = 'cliff' | 'ap1' | 'ap2' | 'ap3' | 'clean' | 'salt' | 'custom';
type SegmentId = 'system' | 'tools' | 'context' | 'user';

const BASE_TOKENS: { text: string; segment: SegmentId }[] = [
  { text: '<|sys|>', segment: 'system' },
  { text: 'You', segment: 'system' },
  { text: 'are', segment: 'system' },
  { text: 'a', segment: 'system' },
  { text: 'senior', segment: 'system' },
  { text: 'code', segment: 'system' },
  { text: 'audit', segment: 'system' },
  { text: 'agent.', segment: 'system' },
  { text: 'Follow', segment: 'system' },
  { text: 'strict', segment: 'system' },
  { text: 'JSON', segment: 'system' },
  { text: 'rules', segment: 'system' },
  { text: 'and', segment: 'system' },
  { text: 'cite', segment: 'system' },
  { text: 'line', segment: 'system' },
  { text: 'numbers.', segment: 'system' },
  { text: '<|tools|>', segment: 'tools' },
  { text: 'read_file', segment: 'tools' },
  { text: '(path,', segment: 'tools' },
  { text: 'start,', segment: 'tools' },
  { text: 'end)', segment: 'tools' },
  { text: 'grep_code', segment: 'tools' },
  { text: '(query,', segment: 'tools' },
  { text: 'glob)', segment: 'tools' },
  { text: 'run_test', segment: 'tools' },
  { text: '(suite,', segment: 'tools' },
  { text: 'timeout)', segment: 'tools' },
  { text: 'git_diff', segment: 'tools' },
  { text: '(base,', segment: 'tools' },
  { text: 'head)', segment: 'tools' },
  { text: 'lint_json', segment: 'tools' },
  { text: '(schema)', segment: 'tools' },
  { text: 'check_kv', segment: 'tools' },
  { text: '(trace,', segment: 'tools' },
  { text: 'plane)', segment: 'tools' },
  { text: 'emit_fix', segment: 'tools' },
  { text: '(patch,', segment: 'tools' },
  { text: 'verify)', segment: 'tools' },
  { text: '<|/tools|>', segment: 'tools' },
  { text: '↵', segment: 'tools' },
  { text: '<|ctx|>', segment: 'context' },
  { text: 'Repo:', segment: 'context' },
  { text: 'kv-cache', segment: 'context' },
  { text: 'engine', segment: 'context' },
  { text: 'v1.4', segment: 'context' },
  { text: 'module:', segment: 'context' },
  { text: 'scheduler', segment: 'context' },
  { text: 'block', segment: 'context' },
  { text: 'manager', segment: 'context' },
  { text: 'with', segment: 'context' },
  { text: 'LRU', segment: 'context' },
  { text: 'free', segment: 'context' },
  { text: 'queue', segment: 'context' },
  { text: 'enabled.', segment: 'context' },
  { text: '<|/ctx|>', segment: 'context' },
  { text: '↵', segment: 'context' },
  { text: '<|user|>', segment: 'user' },
  { text: 'Audit', segment: 'user' },
  { text: 'prefix', segment: 'user' },
  { text: 'drift', segment: 'user' },
  { text: 'in', segment: 'user' },
  { text: 'turn', segment: 'user' },
  { text: '#14', segment: 'user' },
  { text: 'now.', segment: 'user' },
];

const SEGMENTS: { id: SegmentId; label: string; start: number; end: number }[] = [
  { id: 'system', label: 'SYSTEM 0–15', start: 0, end: 15 },
  { id: 'tools', label: 'TOOLS 16–39', start: 16, end: 39 },
  { id: 'context', label: 'CONTEXT 40–55', start: 40, end: 55 },
  { id: 'user', label: 'USER', start: 56, end: 63 },
];

function fnv1aHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0').slice(0, 6);
}

export default function KvBlockHashSimulator({ locale }: Props) {
  const isRu = locale === 'ru';
  const [blockSize, setBlockSize] = useState<BlockSize>(16);
  const [sglangPageSize, setSglangPageSize] = useState<SglangPageSize>(1);
  const [preset, setPreset] = useState<PresetId>('cliff');
  const [tenantB, setTenantB] = useState(false);
  const [mutatedTokenIdx, setMutatedTokenIdx] = useState<number>(15);
  const [selectedBlockIdx, setSelectedBlockIdx] = useState<number>(0);
  const [showGridSettings, setShowGridSettings] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const stageRef = useRef<HTMLElement | null>(null);

  const { markUserInteracted } = useAutoPlayOnView(stageRef, {
    onAutoState: (shouldPlay) => setIsPlaying(shouldPlay),
  });

  const totalTokens = BASE_TOKENS.length; // 64

  function applyPreset(id: PresetId) {
    markUserInteracted();
    setIsPlaying(false);
    setPreset(id);
    if (id === 'cliff') {
      setTenantB(false);
      setMutatedTokenIdx(15);
      setSelectedBlockIdx(0);
    } else if (id === 'ap1') {
      setTenantB(false);
      setMutatedTokenIdx(3);
      setSelectedBlockIdx(0);
    } else if (id === 'ap2') {
      setTenantB(false);
      setMutatedTokenIdx(21);
      setSelectedBlockIdx(Math.floor(21 / blockSize));
    } else if (id === 'ap3') {
      setTenantB(false);
      setMutatedTokenIdx(29);
      setSelectedBlockIdx(Math.floor(29 / blockSize));
    } else if (id === 'clean') {
      setTenantB(false);
      setMutatedTokenIdx(58);
      setSelectedBlockIdx(Math.floor(58 / blockSize));
    } else if (id === 'salt') {
      setTenantB(true);
      setSelectedBlockIdx(0);
    }
  }

  function scrubTo(idx: number) {
    markUserInteracted();
    setIsPlaying(false);
    const clamped = Math.max(0, Math.min(totalTokens - 1, idx));
    setTenantB(false);
    setPreset(clamped === 15 ? 'cliff' : clamped === 3 ? 'ap1' : clamped === 21 ? 'ap2' : clamped === 29 ? 'ap3' : clamped === 58 ? 'clean' : 'custom');
    setMutatedTokenIdx(clamped);
    setSelectedBlockIdx(Math.floor(clamped / blockSize));
  }

  // Curated autoplay walkthrough across key boundary tokens (pauses 1.3s on each dramatic step)
  const AUTO_STOPS = [3, 15, 16, 21, 32, 48, 58];
  useEffect(() => {
    if (!isPlaying) return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setIsPlaying(false);
      return;
    }
    const timer = window.setInterval(() => {
      setTenantB(false);
      setMutatedTokenIdx((prev) => {
        const nextStop = AUTO_STOPS.find((s) => s > prev) ?? AUTO_STOPS[0];
        setPreset(
          nextStop === 15 ? 'cliff' : nextStop === 3 ? 'ap1' : nextStop === 21 ? 'ap2' : nextStop === 58 ? 'clean' : 'custom',
        );
        setSelectedBlockIdx(Math.floor(nextStop / blockSize));
        return nextStop;
      });
    }, 1350);
    return () => window.clearInterval(timer);
  }, [isPlaying, blockSize]);

  const sim = useMemo(() => {
    const reqA = BASE_TOKENS.map((t) => t.text);
    const reqB = BASE_TOKENS.map((t, idx) => {
      if (!tenantB && idx === mutatedTokenIdx) {
        if (preset === 'ap1' || idx === 3) return '2026-12-08T16:45Z';
        if (preset === 'ap2' || idx === 21) return 'git_diff*';
        if (preset === 'ap3' || idx === 29) return 'head)␣';
        return `${t.text}*`;
      }
      return t.text;
    });

    const saltA = 'tenant_a';
    const saltB = tenantB ? 'tenant_b' : 'tenant_a';

    let exactMatchedTokens = 0;
    if (saltA === saltB) {
      while (exactMatchedTokens < reqA.length && reqA[exactMatchedTokens] === reqB[exactMatchedTokens]) {
        exactMatchedTokens++;
      }
    }

    const sglangCachedTokens =
      sglangPageSize === 1
        ? exactMatchedTokens
        : Math.floor(exactMatchedTokens / sglangPageSize) * sglangPageSize;

    const numBlocks = Math.ceil(reqA.length / blockSize);
    const blocks: {
      index: number;
      start: number;
      end: number;
      hashA: string;
      hashB: string;
      status: 'hit' | 'break' | 'cascade' | 'tail';
    }[] = [];

    let prevA = `root:${saltA}`;
    let prevB = `root:${saltB}`;
    let broken = false;
    let vllmCachedTokens = 0;

    for (let b = 0; b < numBlocks; b++) {
      const start = b * blockSize;
      const end = Math.min(start + blockSize, reqA.length);
      const isFull = end - start === blockSize;
      const hashA = fnv1aHex(`${prevA}::${reqA.slice(start, end).join('|')}`);
      const hashB = fnv1aHex(`${prevB}::${reqB.slice(start, end).join('|')}`);
      prevA = hashA;
      prevB = hashB;

      let status: 'hit' | 'break' | 'cascade' | 'tail' = 'hit';
      if (!broken && isFull && hashA === hashB) {
        status = 'hit';
        vllmCachedTokens += blockSize;
      } else if (!broken) {
        broken = true;
        status = !tenantB && mutatedTokenIdx >= 56 ? 'tail' : 'break';
      } else {
        status = 'cascade';
      }

      blocks.push({ index: b, start, end, hashA, hashB, status });
    }

    const isCleanTail = !tenantB && mutatedTokenIdx >= 56;
    const statesA: CellState[] = reqA.map(() => 'baseline');
    const statesB: CellState[] = reqB.map((_, idx) => {
      if (tenantB) return 'ghost';
      if (idx < vllmCachedTokens) return 'hit';
      if (idx === mutatedTokenIdx) return isCleanTail ? 'write' : 'mutation';
      if (idx < exactMatchedTokens) return 'tail';
      if (isCleanTail && idx > mutatedTokenIdx) return 'write';
      return 'ghost';
    });

    const vllmHitPct = Math.round((vllmCachedTokens / totalTokens) * 100);
    const sglangHitPct = Math.round((sglangCachedTokens / totalTokens) * 100);
    const tailDelta = Math.max(0, sglangCachedTokens - vllmCachedTokens);

    const mutatedOld = reqA[mutatedTokenIdx];
    const mutatedNew = reqB[mutatedTokenIdx];
    const activeBlock = blocks[Math.min(selectedBlockIdx, blocks.length - 1)] ?? blocks[0];

    return {
      blocks,
      statesA,
      statesB,
      vllmCachedTokens,
      sglangCachedTokens,
      exactMatchedTokens,
      vllmHitPct,
      sglangHitPct,
      tailDelta,
      saltB,
      isCleanTail,
      mutatedOld,
      mutatedNew,
      activeBlock,
    };
  }, [blockSize, sglangPageSize, mutatedTokenIdx, preset, tenantB, selectedBlockIdx, totalTokens]);

  // SVG Layout Constants (strict unified X axis across all tracks)
  const W = 760;
  const H = 284;
  const xStart = 92;
  const xEnd = 748;

  const mutGeom = getTokenCellGeom(mutatedTokenIdx, totalTokens, blockSize, xStart, xEnd);
  const magLabel = tenantB
    ? `salt: tenant_a ≠ tenant_b`
    : `#${mutatedTokenIdx}: ${sim.mutatedOld} → ${sim.mutatedNew}`;
  const magWidth = Math.min(248, Math.max(126, magLabel.length * 6.8 + 20));
  const magX = tenantB
    ? xStart
    : Math.max(xStart, Math.min(xEnd - magWidth, mutGeom.cx - magWidth / 2));

  const tabs: { id: PresetId; label: string }[] = [
    { id: 'cliff', label: isRu ? 'Граница #15→#16' : 'Boundary #15→#16' },
    { id: 'ap1', label: 'AP-1: Timestamp (#3)' },
    { id: 'ap2', label: isRu ? 'AP-2: Tools (#21)' : 'AP-2: Tools (#21)' },
    { id: 'ap3', label: isRu ? 'AP-3: BPE (#29)' : 'AP-3: BPE (#29)' },
    { id: 'clean', label: isRu ? 'Чистый хвост (#58)' : 'Clean Tail (#58)' },
    { id: 'salt', label: 'cache_salt' },
  ];

  const bookmarks: ScrubBookmark[] = [
    { value: 3, label: 'AP-1', tone: 'drift' },
    { value: 16, label: '#16', tone: 'hit' },
    { value: 32, label: '#32', tone: 'hit' },
    { value: 48, label: '#48', tone: 'hit' },
    { value: 58, label: isRu ? 'хвост' : 'tail', tone: 'hit' },
  ];

  // Dynamic single-sentence narrative
  const narrative = (() => {
    if (tenantB) {
      return isRu
        ? 'Все 64 токена совпадают байт в байт, но смена cache_salt (tenant_a → tenant_b) ломает корневой хэш H₀ — 0% общего кэша между тенантами.'
        : 'All 64 tokens match byte-for-byte, yet changing cache_salt (tenant_a → tenant_b) breaks root hash H₀ — 0% cross-tenant cache sharing.';
    }
    if (mutatedTokenIdx === 15 && blockSize === 16) {
      return isRu
        ? 'Правка на токене #15 ломает Блок 0: vLLM кэширует 0/64 токенов (SGLang ps=1 спасает 15). Нажмите › (+1 до #16), чтобы разблокировать Блок 0.'
        : 'Edit at token #15 breaks Block 0: vLLM caches 0/64 tokens (SGLang ps=1 saves 15). Step › (+1 to #16) to watch Block 0 flip green.';
    }
    if (mutatedTokenIdx === 16 && blockSize === 16) {
      return isRu
        ? 'Переход 15 → 16 пройден: один шаг вправо вернул весь Блок 0 (16/64 токенов, 25%) в кэш vLLM.'
        : 'Crossed 15 → 16! Moving the edit by one token immediately unlocks all of Block 0 (16/64 tokens, 25% cached in vLLM).';
    }
    if (sim.isCleanTail) {
      return isRu
        ? `Правка попала в новый пользовательский хвост (#${mutatedTokenIdx}): vLLM переиспользует ${sim.vllmCachedTokens}/64 токенов (${sim.vllmHitPct}%), пересчитывается только хвост.`
        : `Edit stays inside the new user tail (#${mutatedTokenIdx}): vLLM reuses ${sim.vllmCachedTokens}/64 tokens (${sim.vllmHitPct}%), computing only the suffix.`;
    }
    return isRu
      ? `Правка на токене #${mutatedTokenIdx} ломает блок B${Math.floor(mutatedTokenIdx / blockSize)} и каскадно обнуляет всё правее: vLLM берёт ${sim.vllmCachedTokens}/64 ток. (${sim.vllmHitPct}%), SGLang (ps=${sglangPageSize}) — ${sim.sglangCachedTokens}/64.`
      : `Edit at token #${mutatedTokenIdx} breaks block B${Math.floor(mutatedTokenIdx / blockSize)} and invalidates everything to its right: vLLM caches ${sim.vllmCachedTokens}/64 tok (${sim.vllmHitPct}%), SGLang (ps=${sglangPageSize}) caches ${sim.sglangCachedTokens}/64.`;
  })();

  const sglangRightX =
    sim.sglangCachedTokens > 0
      ? (() => {
          const g = getTokenCellGeom(sim.sglangCachedTokens - 1, totalTokens, blockSize, xStart, xEnd);
          return g.x + g.w;
        })()
      : xStart;

  return (
    <FigureStage
      id="sim-hash"
      stageRef={stageRef}
      title={
        isRu
          ? 'До какого токена сохраняется попадание при правке 1 токена?'
          : 'How far does a 1-token edit stay cached?'
      }
      tabs={
        <>
          {tabs.map((t) => {
            const active = preset === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => applyPreset(t.id)}
                className={`cursor-pointer border-b-2 pb-2 font-sans text-xs font-medium transition ${
                  active
                    ? 'border-[var(--color-hit)] font-semibold text-[var(--text-primary)]'
                    : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </>
      }
      settingsToggle={
        <button
          type="button"
          onClick={() => setShowGridSettings((s) => !s)}
          className="cursor-pointer rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono text-[11px] text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
        >
          ⚙ vLLM bs={blockSize} · SGLang ps={sglangPageSize} {showGridSettings ? '▴' : '▾'}
        </button>
      }
      settingsDrawer={
        showGridSettings ? (
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 px-3 py-2 font-mono text-xs">
            <div className="flex items-center gap-1.5">
              <span className="text-[var(--text-muted)]">vLLM block_size:</span>
              {([8, 16, 32] as BlockSize[]).map((bs) => (
                <button
                  key={bs}
                  type="button"
                  onClick={() => {
                    setBlockSize(bs);
                    setSelectedBlockIdx(Math.floor(mutatedTokenIdx / bs));
                  }}
                  className={`cursor-pointer rounded px-2 py-0.5 font-semibold transition ${
                    blockSize === bs
                      ? 'bg-[var(--text-primary)] text-[var(--bg-page)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {bs}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-[var(--text-muted)]">SGLang --page-size:</span>
              {([1, 16] as SglangPageSize[]).map((ps) => (
                <button
                  key={ps}
                  type="button"
                  onClick={() => setSglangPageSize(ps)}
                  className={`cursor-pointer rounded px-2 py-0.5 font-semibold transition ${
                    sglangPageSize === ps
                      ? 'bg-[var(--text-primary)] text-[var(--bg-page)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {ps}
                </button>
              ))}
            </div>
          </div>
        ) : undefined
      }
      narrative={narrative}
      inspector={
        <>
          <span>
            <strong className="text-[var(--text-primary)]">
              B{sim.activeBlock.index} [{sim.activeBlock.start}–{sim.activeBlock.end - 1}]
            </strong>{' '}
            ·{' '}
            {sim.activeBlock.index === 0
              ? `H₀ = Hash(root, T₀, ${sim.saltB})`
              : `H${sim.activeBlock.index} = Hash(H${sim.activeBlock.index - 1}, T${sim.activeBlock.index})`}
          </span>
          <span>
            A: <code className="text-[var(--text-primary)]">0x{sim.activeBlock.hashA}</code>{' '}
            <span
              className="mx-1 font-bold"
              style={{
                color:
                  sim.activeBlock.status === 'hit'
                    ? 'var(--color-hit)'
                    : sim.activeBlock.status === 'tail'
                      ? 'var(--color-write)'
                      : 'var(--color-drift)',
              }}
            >
              {sim.activeBlock.status === 'hit' ? '=' : '≠'}
            </span>{' '}
            B:{' '}
            <code
              style={{
                color:
                  sim.activeBlock.status === 'hit'
                    ? 'var(--color-hit)'
                    : sim.activeBlock.status === 'tail'
                      ? 'var(--color-write)'
                      : 'var(--text-primary)',
              }}
            >
              0x{sim.activeBlock.hashB}
            </code>
          </span>
        </>
      }
      controls={
        <ScrubControls
          value={mutatedTokenIdx}
          min={0}
          max={totalTokens - 1}
          onChange={scrubTo}
          isPlaying={isPlaying}
          onTogglePlay={() => {
            markUserInteracted();
            setIsPlaying((p) => !p);
          }}
          onStepPrev={() => scrubTo(mutatedTokenIdx - 1)}
          onStepNext={() => scrubTo(mutatedTokenIdx + 1)}
          unitLabel={tenantB ? 'salt ≠' : `tok #${mutatedTokenIdx} / 63`}
          bookmarks={bookmarks}
          locale={locale}
        />
      }
      caption={
        isRu
          ? 'Рисунок 2.1 — Перетаскивайте маркер по ленте токенов или жмите ‹ / ›: переход 15 → 16 открывает Блок 0 в vLLM V1, а нижняя дорожка показывает SGLang RadixAttention на той же оси (page_size 1 против 16).'
          : 'Figure 2.1 — Drag across the token ribbon or step ‹ / ›: crossing 15 → 16 unlocks Block 0 in vLLM V1, while the bottom track compares SGLang RadixAttention on the exact same token axis (page_size 1 vs 16).'
      }
    >
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-auto select-none"
        role="img"
        aria-label={isRu ? 'Интерактивная лента хэшей KV-блоков' : 'Interactive KV-block hash chain token ribbon'}
      >
        {/* 1. Proportional Semantic Segment Brackets (y=10..28) */}
        {SEGMENTS.map((seg) => {
          const gStart = getTokenCellGeom(seg.start, totalTokens, blockSize, xStart, xEnd);
          const gEnd = getTokenCellGeom(seg.end, totalTokens, blockSize, xStart, xEnd);
          const x1 = gStart.x;
          const x2 = gEnd.x + gEnd.w;
          const mid = (x1 + x2) / 2;
          return (
            <g key={seg.id}>
              <path
                d={`M ${x1} 26 L ${x1} 22 L ${x2} 22 L ${x2} 26`}
                fill="none"
                stroke="var(--border-strong)"
                strokeWidth="1"
              />
              <text
                x={mid}
                y={16}
                textAnchor="middle"
                fill="var(--text-muted)"
                fontSize="10"
                fontFamily="JetBrains Mono, monospace"
                fontWeight="600"
              >
                {seg.label}
              </text>
            </g>
          );
        })}

        {/* 2. Magnetic Magnifier Pill above Active Mutation (y=34..56) */}
        <g>
          <line
            x1={tenantB ? xStart + 4 : mutGeom.cx}
            y1={56}
            x2={tenantB ? xStart + 4 : mutGeom.cx}
            y2={112}
            stroke={sim.isCleanTail ? 'var(--color-write)' : 'var(--color-drift)'}
            strokeWidth="1.4"
            strokeDasharray="2 2"
          />
          <rect
            x={magX}
            y={34}
            width={magWidth}
            height={22}
            rx={11}
            fill="var(--bg-surface)"
            stroke={sim.isCleanTail ? 'var(--color-write)' : 'var(--color-drift)'}
            strokeWidth="1.4"
          />
          <text
            x={magX + magWidth / 2}
            y={48.5}
            textAnchor="middle"
            fill="var(--text-primary)"
            fontSize="10.5"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="700"
          >
            {magLabel}
          </text>
        </g>

        {/* 3. Aligned 64-Token Ribbons: Request A (baseline) & Request B (interactive drag) */}
        <TokenRibbon
          totalTokens={totalTokens}
          blockSize={blockSize}
          xStart={xStart}
          xEnd={xEnd}
          y={64}
          height={16}
          states={sim.statesA}
          rowLabel="Req A"
        />
        <TokenRibbon
          totalTokens={totalTokens}
          blockSize={blockSize}
          xStart={xStart}
          xEnd={xEnd}
          y={88}
          height={18}
          states={sim.statesB}
          rowLabel="Req B"
          interactive
          onSelectToken={scrubTo}
        />

        {/* 4. Track: vLLM APC Chained Blocks (y=130..184) */}
        <text
          x={xStart - 10}
          y={155}
          textAnchor="end"
          fill="var(--text-primary)"
          fontSize="11"
          fontFamily="IBM Plex Sans, sans-serif"
          fontWeight="600"
        >
          vLLM APC
        </text>
        <text
          x={xStart - 10}
          y={169}
          textAnchor="end"
          fill="var(--text-muted)"
          fontSize="10"
          fontFamily="JetBrains Mono, monospace"
        >
          bs={blockSize} · {sim.vllmHitPct}%
        </text>

        {sim.blocks.map((blk, i) => {
          const gStart = getTokenCellGeom(blk.start, totalTokens, blockSize, xStart, xEnd);
          const gEnd = getTokenCellGeom(blk.end - 1, totalTokens, blockSize, xStart, xEnd);
          const x1 = gStart.x;
          const x2 = gEnd.x + gEnd.w;
          const mid = (x1 + x2) / 2;
          const isHit = blk.status === 'hit';
          const isBreak = blk.status === 'break';
          const isTail = blk.status === 'tail';
          const isSel = sim.activeBlock.index === blk.index;

          const strokeColor = isHit
            ? 'var(--color-hit)'
            : isBreak
              ? 'var(--color-drift)'
              : isTail
                ? 'var(--color-write)'
                : 'var(--border-strong)';

          // Horizontal chain link to next block
          const nextBlk = sim.blocks[i + 1];
          const nextStartX = nextBlk
            ? getTokenCellGeom(nextBlk.start, totalTokens, blockSize, xStart, xEnd).x
            : null;

          return (
            <g
              key={blk.index}
              className="cursor-pointer"
              onClick={() => setSelectedBlockIdx(blk.index)}
            >
              {/* Block bracket */}
              <rect
                x={x1}
                y={136}
                width={x2 - x1}
                height={38}
                rx={5}
                fill={isHit ? 'var(--color-hit-soft)' : 'transparent'}
                stroke={strokeColor}
                strokeWidth={isSel ? '2' : isBreak ? '1.8' : '1.2'}
                strokeDasharray={blk.status === 'cascade' ? '4 3' : undefined}
              />
              <text
                x={mid}
                y={153}
                textAnchor="middle"
                fill={isHit ? 'var(--color-hit)' : isBreak ? 'var(--color-drift)' : 'var(--text-primary)'}
                fontSize="10.5"
                fontFamily="JetBrains Mono, monospace"
                fontWeight="700"
              >
                {blockSize >= 16 ? `B${blk.index} · H${blk.index}` : `B${blk.index}`}
              </text>
              <text
                x={mid}
                y={167}
                textAnchor="middle"
                fill={isHit ? 'var(--color-hit)' : isBreak ? 'var(--color-drift)' : 'var(--text-muted)'}
                fontSize="9.5"
                fontFamily="JetBrains Mono, monospace"
              >
                {isHit
                  ? 'HIT'
                  : isBreak
                    ? '✕ DRIFT'
                    : isTail
                      ? 'TAIL'
                      : 'MISS'}
              </text>

              {/* Chain link indicator between blocks */}
              {nextStartX !== null && (
                <line
                  x1={x2}
                  y1={155}
                  x2={nextStartX}
                  y2={155}
                  stroke={isHit && nextBlk?.status === 'hit' ? 'var(--color-hit)' : 'var(--border-strong)'}
                  strokeWidth="1.6"
                  strokeDasharray={isHit && nextBlk?.status === 'hit' ? undefined : '2 2'}
                />
              )}
            </g>
          );
        })}

        {/* 5. Track: SGLang RadixAttention on the EXACT SAME X-axis (y=204..264) */}
        <text
          x={xStart - 10}
          y={224}
          textAnchor="end"
          fill="var(--text-primary)"
          fontSize="11"
          fontFamily="IBM Plex Sans, sans-serif"
          fontWeight="600"
        >
          SGLang
        </text>
        <text
          x={xStart - 10}
          y={238}
          textAnchor="end"
          fill="var(--text-muted)"
          fontSize="10"
          fontFamily="JetBrains Mono, monospace"
        >
          ps={sglangPageSize} · {sim.sglangHitPct}%
        </text>

        {/* Full hollow track */}
        <rect
          x={xStart}
          y={212}
          width={xEnd - xStart}
          height={28}
          rx={5}
          fill="transparent"
          stroke="var(--border-strong)"
          strokeWidth="1.2"
          strokeDasharray="4 3"
        />

        {/* Filled matched Radix prefix */}
        {sim.sglangCachedTokens > 0 && (
          <rect
            x={xStart}
            y={212}
            width={Math.max(6, sglangRightX - xStart)}
            height={28}
            rx={5}
            fill="var(--color-hit)"
            opacity="0.88"
            style={{ transition: 'width 360ms cubic-bezier(0.22, 1, 0.36, 1)' }}
          />
        )}

        {/* Inline comparison readout right on the Radix bar */}
        <text
          x={xStart + 10}
          y={230}
          fill={sim.sglangCachedTokens >= 14 ? 'var(--bg-page)' : 'var(--text-secondary)'}
          fontSize="10.5"
          fontFamily="JetBrains Mono, monospace"
          fontWeight="700"
        >
          {sim.sglangCachedTokens > 0
            ? `${sim.sglangCachedTokens}/64 tok`
            : isRu
              ? '0/64 (корень разошёлся)'
              : '0/64 (root diverged)'}
        </text>

        {sim.tailDelta > 0 && (
          <text
            x={xEnd - 8}
            y={230}
            textAnchor="end"
            fill="var(--color-hit)"
            fontSize="10.5"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="700"
          >
            {isRu ? `+${sim.tailDelta} ток. хвоста спасено` : `+${sim.tailDelta} tail tok saved`}
          </text>
        )}

        {/* Minimal Grayscale-Safe Legend at bottom of SVG (y=266) */}
        <g fontSize="10" fontFamily="IBM Plex Sans, sans-serif" fill="var(--text-muted)">
          <rect x={xStart} y={258} width={10} height={10} rx={1.5} fill="var(--color-hit)" />
          <text x={xStart + 15} y={267}>{isRu ? 'Кэш (HIT)' : 'Cached (HIT)'}</text>

          <rect x={xStart + 105} y={258} width={10} height={10} rx={1.5} fill="var(--color-drift)" />
          <text x={xStart + 120} y={267}>{isRu ? 'Точка правки' : 'Edit point'}</text>

          <rect x={xStart + 215} y={258} width={10} height={10} rx={1.5} fill="var(--color-hit-soft)" stroke="var(--color-hit)" strokeWidth="1" strokeDasharray="2 1.5" />
          <text x={xStart + 230} y={267}>{isRu ? 'Потеря на хвосте блока' : 'Unaligned tail loss'}</text>

          <rect x={xStart + 380} y={258} width={10} height={10} rx={1.5} fill="transparent" stroke="var(--border-strong)" strokeWidth="1.2" />
          <text x={xStart + 395} y={267}>{isRu ? 'Каскадный пересчёт (MISS)' : 'Cascade recompute (MISS)'}</text>
        </g>
      </svg>
    </FigureStage>
  );
}
