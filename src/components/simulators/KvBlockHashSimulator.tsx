import { useMemo, useState } from 'react';
import type { Locale } from '@/i18n';

interface Props {
  locale: Locale;
}

type EngineMode = 'vllm' | 'sglang';
type BlockSize = 8 | 16 | 32;
type PresetId = 'clean' | 'ap1' | 'ap2' | 'ap3' | 'salt' | 'custom';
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

const SEGMENTS: { id: SegmentId; label: string; start: number; end: number; widthPct: number }[] = [
  { id: 'system', label: 'SYSTEM (0–15)', start: 0, end: 15, widthPct: 25 },
  { id: 'tools', label: 'TOOLS (16–39)', start: 16, end: 39, widthPct: 37.5 },
  { id: 'context', label: 'CONTEXT (40–55)', start: 40, end: 55, widthPct: 25 },
  { id: 'user', label: 'USER', start: 56, end: 63, widthPct: 12.5 },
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
  const [engine, setEngine] = useState<EngineMode>('vllm');
  const [blockSize, setBlockSize] = useState<BlockSize>(16);
  const [preset, setPreset] = useState<PresetId>('clean');
  const [tenantB, setTenantB] = useState(false);
  const [mutatedTokenIdx, setMutatedTokenIdx] = useState<number | null>(58);

  function applyPreset(id: PresetId) {
    setPreset(id);
    if (id === 'clean') {
      setTenantB(false);
      setMutatedTokenIdx(58);
    } else if (id === 'ap1') {
      setTenantB(false);
      setMutatedTokenIdx(3);
    } else if (id === 'ap2') {
      setTenantB(false);
      setMutatedTokenIdx(21);
    } else if (id === 'ap3') {
      setTenantB(false);
      setMutatedTokenIdx(29);
    } else if (id === 'salt') {
      setTenantB(true);
      setMutatedTokenIdx(null);
    }
  }

  const sim = useMemo(() => {
    const reqA = BASE_TOKENS.map((t) => t.text);
    const reqB = BASE_TOKENS.map((t, idx) => {
      if (idx === mutatedTokenIdx) {
        if (preset === 'ap1') return '2026-12-08T16:45Z';
        if (preset === 'ap2') return 'git_diff*';
        if (preset === 'ap3') return 'head)␣';
        return `${t.text}*`;
      }
      return t.text;
    });

    const saltA = 'tenant_a';
    const saltB = tenantB ? 'tenant_b' : 'tenant_a';

    let radixMatchedTokens = 0;
    if (saltA === saltB) {
      while (radixMatchedTokens < reqA.length && reqA[radixMatchedTokens] === reqB[radixMatchedTokens]) {
        radixMatchedTokens++;
      }
    }

    const numBlocks = Math.ceil(reqA.length / blockSize);
    const blocks: {
      index: number;
      start: number;
      end: number;
      segment: SegmentId;
      hashA: string;
      hashB: string;
      status: 'hit' | 'drift' | 'write';
      isFirstBreak: boolean;
      hasMutation: boolean;
      tokensA: string[];
      tokensB: string[];
    }[] = [];

    let prevA = `root:${saltA}`;
    let prevB = `root:${saltB}`;
    let broken = false;
    let vllmCachedTokens = 0;

    for (let b = 0; b < numBlocks; b++) {
      const start = b * blockSize;
      const end = Math.min(start + blockSize, reqA.length);
      const isFull = end - start === blockSize;
      const tokensA = reqA.slice(start, end);
      const tokensB = reqB.slice(start, end);

      const hashA = fnv1aHex(`${prevA}::${tokensA.join('|')}`);
      const hashB = fnv1aHex(`${prevB}::${tokensB.join('|')}`);
      prevA = hashA;
      prevB = hashB;

      let status: 'hit' | 'drift' | 'write' = 'hit';
      let isFirstBreak = false;

      if (!broken && isFull && hashA === hashB) {
        status = 'hit';
        vllmCachedTokens += blockSize;
      } else {
        if (!broken) {
          broken = true;
          isFirstBreak = true;
        }
        status = !tenantB && mutatedTokenIdx !== null && mutatedTokenIdx >= 56 ? 'write' : 'drift';
      }

      const hasMutation = mutatedTokenIdx !== null && mutatedTokenIdx >= start && mutatedTokenIdx < end;
      const segment = BASE_TOKENS[start]?.segment ?? 'user';

      blocks.push({
        index: b,
        start,
        end,
        segment,
        hashA,
        hashB,
        status,
        isFirstBreak,
        hasMutation,
        tokensA,
        tokensB,
      });
    }

    const totalTokens = reqA.length;
    const activeCached = engine === 'vllm' ? vllmCachedTokens : radixMatchedTokens;
    const recomputed = totalTokens - activeCached;
    const hitRatePct = Math.round((activeCached / totalTokens) * 100);
    const unalignedTail = Math.max(0, radixMatchedTokens - vllmCachedTokens);

    const mutatedOld = mutatedTokenIdx !== null ? reqA[mutatedTokenIdx] : null;
    const mutatedNew = mutatedTokenIdx !== null ? reqB[mutatedTokenIdx] : null;
    const mutatedBlockIdx = mutatedTokenIdx !== null ? Math.floor(mutatedTokenIdx / blockSize) : null;
    const mutatedSegment = mutatedTokenIdx !== null ? BASE_TOKENS[mutatedTokenIdx]?.segment : null;

    return {
      totalTokens,
      blocks,
      vllmCachedTokens,
      radixMatchedTokens,
      activeCached,
      recomputed,
      hitRatePct,
      unalignedTail,
      saltB,
      mutatedOld,
      mutatedNew,
      mutatedBlockIdx,
      mutatedSegment,
    };
  }, [blockSize, engine, mutatedTokenIdx, preset, tenantB]);

  const presets: { id: PresetId; label: string }[] = [
    { id: 'clean', label: isRu ? 'Чистый append-only' : 'Clean Append-Only' },
    { id: 'ap1', label: 'AP-1: Timestamp' },
    { id: 'ap2', label: isRu ? 'AP-2: Порядок tools' : 'AP-2: Tool Order' },
    { id: 'ap3', label: isRu ? 'AP-3: Пробел / BPE' : 'AP-3: Space / BPE' },
    { id: 'salt', label: isRu ? 'cache_salt (Тенант B)' : 'cache_salt (Tenant B)' },
  ];

  const isCleanTail = !tenantB && mutatedTokenIdx !== null && mutatedTokenIdx >= 56;
  const segLabelShort = (s: SegmentId) => (s === 'system' ? 'SYS' : s === 'tools' ? 'TOOLS' : s === 'context' ? 'CTX' : 'USER');

  return (
    <figure id="sim-hash" className="wide-breakout my-10">
      <div className="figure-canvas overflow-hidden rounded-xl border border-[var(--border-subtle)] p-4 sm:p-5">
        {/* Top Bar: Title + Engine Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3.5">
          <div>
            <div className="font-mono text-[11px] font-bold tracking-widest uppercase text-[var(--color-hit)]">
              {isRu ? 'Интерактивная лаборатория · Рисунок 2.1' : 'Interactive Lab · Figure 2.1'}
            </div>
            <div className="mt-0.5 font-editorial text-lg font-bold text-[var(--text-primary)]">
              {isRu
                ? 'Цепочка хэшей KV-блоков (vLLM APC) против Radix-дерева (SGLang)'
                : 'KV-Block Hash Chain (vLLM APC) vs Radix Tree (SGLang)'}
            </div>
          </div>

          <div className="inline-flex rounded-lg border border-[var(--border-strong)] bg-[var(--bg-subtle)] p-0.5 font-mono text-xs font-semibold">
            <button
              type="button"
              onClick={() => setEngine('vllm')}
              className={`cursor-pointer rounded-md px-3 py-1 transition ${
                engine === 'vllm'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              vLLM APC
            </button>
            <button
              type="button"
              onClick={() => setEngine('sglang')}
              className={`cursor-pointer rounded-md px-3 py-1 transition ${
                engine === 'sglang'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              SGLang Radix
            </button>
          </div>
        </div>

        {/* Presets & Block Size */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label={isRu ? 'Сценарии дрейфа' : 'Drift scenarios'}>
            {presets.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={preset === p.id}
                onClick={() => applyPreset(p.id)}
                className={`cursor-pointer rounded-full border px-3 py-1 font-mono text-xs font-medium transition ${
                  preset === p.id
                    ? 'border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--bg-page)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 font-mono text-xs">
            <span className="text-[var(--text-muted)]">
              {engine === 'vllm' ? 'block_size:' : 'page_size:'}
            </span>
            {([8, 16, 32] as BlockSize[]).map((bs) => (
              <button
                key={bs}
                type="button"
                disabled={engine === 'sglang'}
                onClick={() => setBlockSize(bs)}
                className={`rounded border px-2 py-0.5 font-semibold transition ${
                  engine === 'sglang'
                    ? 'cursor-not-allowed border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-muted)] opacity-50'
                    : blockSize === bs
                      ? 'cursor-pointer border-[var(--color-hit)] bg-[var(--color-hit-soft)] text-[var(--color-hit)]'
                      : 'cursor-pointer border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {bs}
              </button>
            ))}
            {engine === 'sglang' && (
              <span className="ml-1 text-[11px] text-[var(--text-muted)]">(--page-size 1)</span>
            )}
          </div>
        </div>

        {/* Plain-Language "What Changed (Request A -> Request B)" Diff Banner */}
        <div
          className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 font-mono text-xs"
          style={{
            borderColor: isCleanTail ? 'var(--color-hit)' : 'var(--color-drift)',
            backgroundColor: isCleanTail ? 'var(--color-hit-soft)' : 'var(--color-drift-soft)',
          }}
        >
          <div className="flex flex-wrap items-center gap-2 text-[var(--text-primary)]">
            <span
              className="rounded px-1.5 py-0.5 text-[11px] font-bold uppercase"
              style={{
                backgroundColor: 'var(--bg-surface)',
                color: isCleanTail ? 'var(--color-hit)' : 'var(--color-drift)',
              }}
            >
              {tenantB
                ? 'SALT ≠'
                : isCleanTail
                  ? isRu
                    ? '✓ ТОЛЬКО ХВОСТ'
                    : '✓ TAIL ONLY'
                  : isRu
                    ? `✕ ДРЕЙФ @ ТОК #${mutatedTokenIdx}`
                    : `✕ DRIFT @ TOK #${mutatedTokenIdx}`}
            </span>
            {tenantB ? (
              <span>
                {isRu
                  ? 'Токены 0–63 идентичны, но cache_salt сменился (tenant_a → tenant_b) → корневой хэш H₀ расходится.'
                  : 'Tokens 0–63 are identical, but cache_salt changed (tenant_a → tenant_b) → root hash H₀ diverges.'}
              </span>
            ) : (
              <span>
                {isRu ? 'Запрос A → B: ' : 'Req A → B: '}
                <code className="rounded bg-[var(--bg-surface)] px-1.5 py-0.5 text-[var(--text-secondary)]">
                  {sim.mutatedOld}
                </code>
                <span className="mx-1 font-bold text-[var(--text-muted)]">→</span>
                <code
                  className="rounded bg-[var(--bg-surface)] px-1.5 py-0.5 font-bold"
                  style={{ color: isCleanTail ? 'var(--color-write)' : 'var(--color-drift)' }}
                >
                  {sim.mutatedNew}
                </code>
                <span className="ml-2 text-[var(--text-secondary)]">
                  ({sim.mutatedSegment?.toUpperCase()} · B{sim.mutatedBlockIdx})
                </span>
              </span>
            )}
          </div>
          <span
            className="font-bold tabular-nums"
            style={{ color: sim.hitRatePct >= 70 ? 'var(--color-hit)' : 'var(--color-drift)' }}
          >
            {sim.hitRatePct}% {isRu ? 'из кэша' : 'cached'} ({sim.activeCached}/{sim.totalTokens} tok)
          </span>
        </div>

        {/* Live-Colored 4-Segment Prompt Map */}
        <div className="mt-3 flex w-full overflow-hidden rounded-lg border border-[var(--border-subtle)] font-mono text-[11px] font-semibold">
          {SEGMENTS.map((seg) => {
            const hasMut = !tenantB && mutatedTokenIdx !== null && mutatedTokenIdx >= seg.start && mutatedTokenIdx <= seg.end;
            const isCachedSeg = !tenantB && seg.end < sim.activeCached;
            const isUserTail = seg.id === 'user' && isCleanTail;
            const bg = isCachedSeg
              ? 'var(--color-hit-soft)'
              : isUserTail
                ? 'var(--color-write-soft)'
                : 'var(--color-drift-soft)';
            const fg = isCachedSeg
              ? 'var(--color-hit)'
              : isUserTail
                ? 'var(--color-write)'
                : 'var(--color-drift)';

            return (
              <div
                key={seg.id}
                style={{ width: `${seg.widthPct}%`, backgroundColor: bg, color: fg }}
                className="flex items-center justify-center gap-1 border-r border-[var(--border-subtle)] px-1.5 py-1.5 last:border-r-0"
              >
                <span className="truncate">{seg.label}</span>
                {hasMut && (
                  <span className="rounded bg-[var(--bg-surface)] px-1 text-[10px] font-bold">
                    #{mutatedTokenIdx}
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {/* Main Engine View */}
        {engine === 'vllm' ? (
          <div className="mt-4">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
              <span>
                {isRu
                  ? 'Кликните по любому блоку, чтобы сдвинуть изменение 1 токена и увидеть каскад Hᵢ → Hᵢ₊₁:'
                  : 'Click any block to move the 1-token edit and watch the Hᵢ → Hᵢ₊₁ hash chain snap:'}
              </span>
              <span className="font-mono text-[11px] text-[var(--text-muted)]">
                salt={sim.saltB} · {isRu ? `потеря на хвосте: ${sim.unalignedTail} ток` : `tail loss: ${sim.unalignedTail} tok`}
              </span>
            </div>

            <div
              className={`grid gap-3 ${
                sim.blocks.length === 2
                  ? 'grid-cols-1 sm:grid-cols-2'
                  : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
              }`}
            >
              {sim.blocks.map((blk) => {
                const isHit = blk.status === 'hit';
                const isWrite = blk.status === 'write';
                const accentColor = isHit
                  ? 'var(--color-hit)'
                  : isWrite
                    ? 'var(--color-write)'
                    : 'var(--color-drift)';
                const badgeBg = isHit
                  ? 'var(--color-hit-soft)'
                  : isWrite
                    ? 'var(--color-write-soft)'
                    : 'var(--color-drift-soft)';
                const statusLabel = isHit
                  ? '✓ HIT'
                  : isWrite
                    ? isRu
                      ? '✎ ХВОСТ'
                      : '✎ TAIL'
                    : blk.isFirstBreak
                      ? isRu
                        ? '✕ СДВИГ!'
                        : '✕ DRIFT!'
                      : isRu
                        ? '✕ КАСКАД'
                        : '✕ CASCADE';

                const localMutIdx = blk.hasMutation && mutatedTokenIdx !== null ? mutatedTokenIdx - blk.start : -1;
                const previewStart = localMutIdx >= 0 ? Math.max(0, localMutIdx - 1) : 0;
                const previewEnd = Math.min(blk.tokensA.length, previewStart + 5);

                return (
                  <button
                    key={blk.index}
                    type="button"
                    onClick={() => {
                      setTenantB(false);
                      setPreset('custom');
                      setMutatedTokenIdx(blk.start + 1);
                    }}
                    className="group relative flex w-full cursor-pointer flex-col justify-between rounded-lg border bg-[var(--bg-surface)] p-3 text-left transition hover:brightness-105"
                    style={{
                      borderColor: blk.isFirstBreak ? accentColor : 'var(--border-strong)',
                      borderLeftWidth: '4px',
                      borderLeftColor: accentColor,
                    }}
                  >
                    {/* Card Header */}
                    <div>
                      <div className="flex items-center justify-between gap-1.5 font-mono text-xs">
                        <span className="font-bold text-[var(--text-primary)]">
                          B{blk.index}{' '}
                          <span className="font-normal text-[var(--text-muted)]">
                            [{blk.start}–{blk.end - 1}]
                          </span>
                        </span>
                        <span
                          className="rounded px-1.5 py-0.5 text-[10px] font-bold tracking-wide"
                          style={{ backgroundColor: badgeBg, color: accentColor }}
                        >
                          {statusLabel}
                        </span>
                      </div>

                      {/* Actual Readable Token Preview inside the Block */}
                      <div className="mt-2 flex flex-wrap items-center gap-1 rounded bg-[var(--bg-subtle)] px-2 py-1.5 font-mono text-[11px] leading-snug">
                        <span className="mr-0.5 text-[10px] font-bold text-[var(--text-muted)]">
                          {segLabelShort(blk.segment)}:
                        </span>
                        {blk.tokensA.slice(previewStart, previewEnd).map((tokA, offset) => {
                          const tokIdx = previewStart + offset;
                          const tokB = blk.tokensB[tokIdx];
                          const changed = tokA !== tokB;
                          if (changed) {
                            return (
                              <span
                                key={tokIdx}
                                className="inline-flex items-center gap-1 rounded px-1 py-0.5 font-bold"
                                style={{ backgroundColor: badgeBg, color: accentColor }}
                              >
                                <span className="line-through opacity-75">{tokA}</span>
                                <span>→</span>
                                <span>{tokB}</span>
                              </span>
                            );
                          }
                          return (
                            <span key={tokIdx} className="text-[var(--text-secondary)]">
                              {tokA}
                            </span>
                          );
                        })}
                        {previewEnd < blk.tokensA.length && (
                          <span className="text-[var(--text-muted)]">…</span>
                        )}
                      </div>
                    </div>

                    {/* Crisp Hash Comparison Footer */}
                    <div className="mt-2.5 border-t border-[var(--border-subtle)] pt-2 font-mono text-[11px] leading-relaxed tabular-nums">
                      <div className="flex items-center justify-between text-[var(--text-secondary)]">
                        <span>A: 0x{blk.hashA}</span>
                        <span className="text-[10px] text-[var(--text-muted)]">
                          {blk.index === 0 ? 'H₀(root, salt)' : `H${blk.index - 1} → H${blk.index}`}
                        </span>
                      </div>
                      <div className="font-bold" style={{ color: accentColor }}>
                        B: 0x{blk.hashB} {isHit ? '=' : '≠'}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="mt-4">
            <svg viewBox="0 0 680 180" className="w-full h-auto" role="img" aria-label="RadixAttention tree">
              <rect
                x="10"
                y="66"
                width="80"
                height="46"
                rx="7"
                fill="var(--bg-surface)"
                stroke="var(--border-strong)"
                strokeWidth="1.5"
              />
              <text x="50" y="86" textAnchor="middle" fill="var(--text-primary)" fontSize="11" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                ROOT
              </text>
              <text x="50" y="102" textAnchor="middle" fill="var(--text-muted)" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                {sim.saltB}
              </text>

              <line x1="90" y1="89" x2="136" y2="89" stroke="var(--color-hit)" strokeWidth="2.2" />
              <rect
                x="136"
                y="56"
                width="224"
                height="66"
                rx="8"
                fill="var(--bg-surface)"
                stroke={sim.radixMatchedTokens > 0 ? 'var(--color-hit)' : 'var(--color-drift)'}
                strokeWidth="2"
              />
              <text x="248" y="81" textAnchor="middle" fill="var(--text-primary)" fontSize="11.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                {isRu ? 'Общий ствол Radix' : 'Shared Radix Trunk'}
              </text>
              <text
                x="248"
                y="104"
                textAnchor="middle"
                fill={sim.radixMatchedTokens > 0 ? 'var(--color-hit)' : 'var(--color-drift)'}
                fontSize="11"
                fontWeight="700"
                fontFamily="JetBrains Mono, monospace"
              >
                {sim.radixMatchedTokens} / {sim.totalTokens} tok ({sim.hitRatePct}%)
              </text>

              <path d="M 360 76 C 400 76, 400 36, 442 36" fill="none" stroke="var(--color-hit)" strokeWidth="2" />
              <rect x="442" y="12" width="228" height="48" rx="7" fill="var(--bg-surface)" stroke="var(--color-hit)" strokeWidth="1.6" />
              <text x="556" y="32" textAnchor="middle" fill="var(--text-primary)" fontSize="11" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                {isRu ? 'Запрос A (базовый)' : 'Request A (baseline)'}
              </text>
              <text x="556" y="49" textAnchor="middle" fill="var(--text-secondary)" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                {isRu ? 'токены' : 'tokens'} [{sim.radixMatchedTokens}..{sim.totalTokens - 1}]
              </text>

              <path d="M 360 102 C 400 102, 400 142, 442 142" fill="none" stroke="var(--color-drift)" strokeWidth="2" />
              <rect x="442" y="118" width="228" height="48" rx="7" fill="var(--bg-surface)" stroke="var(--color-drift)" strokeWidth="1.6" />
              <text x="556" y="138" textAnchor="middle" fill="var(--text-primary)" fontSize="11" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                {isRu ? 'Запрос B (пересчёт)' : 'Request B (recomputed)'}
              </text>
              <text x="556" y="155" textAnchor="middle" fill="var(--color-drift)" fontSize="9.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                {sim.recomputed}{' '}
                {isRu ? `ток. cold (vLLM: +${sim.unalignedTail} хвост)` : `tok cold (vLLM: +${sim.unalignedTail} tail)`}
              </text>
            </svg>
          </div>
        )}
      </div>

      <figcaption className="mt-2.5 font-mono text-xs leading-relaxed text-[var(--text-muted)]">
        {isRu
          ? 'Рисунок 2.1 — Детерминированная симуляция цепочки хэшей vLLM V1 (H₀ = Hash(root, T₀, cache_salt), далее Hᵢ = Hash(Hᵢ₋₁, Tᵢ)) и токенного совпадения в SGLang RadixAttention при --page-size 1 (в проде с --page-size 16/64 под FA3/FP8/HiCache SGLang также выравнивается по page_size).'
          : 'Figure 2.1 — Deterministic simulation of vLLM V1 chained block hashes (H₀ = Hash(root, T₀, cache_salt), then Hᵢ = Hash(Hᵢ₋₁, Tᵢ)) vs token-level matching in SGLang RadixAttention at --page-size 1 (in production with --page-size 16/64 for FA3/FP8/HiCache, SGLang also aligns to page_size).'}
      </figcaption>
    </figure>
  );
}
