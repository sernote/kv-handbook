import { useMemo, useState } from 'react';
import type { Locale } from '@/i18n';

interface Props {
  locale: Locale;
}

type EngineMode = 'vllm' | 'sglang';
type BlockSize = 8 | 16 | 32;
type PresetId = 'clean' | 'ap1' | 'ap2' | 'ap3' | 'salt';

const BASE_TOKENS: { text: string; segment: 'system' | 'tools' | 'context' | 'user' }[] = [
  // System (0..15)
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
  // Tools (16..39)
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
  { text: '\n', segment: 'tools' },
  // Context (40..55)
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
  { text: '\n', segment: 'context' },
  // User tail (56..63)
  { text: '<|user|>', segment: 'user' },
  { text: 'Audit', segment: 'user' },
  { text: 'prefix', segment: 'user' },
  { text: 'drift', segment: 'user' },
  { text: 'in', segment: 'user' },
  { text: 'turn', segment: 'user' },
  { text: '#14', segment: 'user' },
  { text: 'now.', segment: 'user' },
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
      setMutatedTokenIdx(58); // only user tail differs
    } else if (id === 'ap1') {
      setTenantB(false);
      setMutatedTokenIdx(3); // timestamp in system prompt
    } else if (id === 'ap2') {
      setTenantB(false);
      setMutatedTokenIdx(21); // unsorted tool schema
    } else if (id === 'ap3') {
      setTenantB(false);
      setMutatedTokenIdx(44); // trailing space / BPE boundary drift
    } else if (id === 'salt') {
      setTenantB(true);
      setMutatedTokenIdx(58);
    }
  }

  const sim = useMemo(() => {
    const reqA = BASE_TOKENS.map((t) => t.text);
    const reqB = BASE_TOKENS.map((t, idx) => {
      if (idx === mutatedTokenIdx) {
        if (preset === 'ap1') return '2026-12-08T16:45Z';
        if (preset === 'ap2') return 'git_diff*';
        if (preset === 'ap3') return 'v1.4␣';
        return `${t.text}*`;
      }
      return t.text;
    });

    const saltA = 'tenant_a';
    const saltB = tenantB ? 'tenant_b' : 'tenant_a';

    // Exact token-level first divergence (RadixAttention)
    let radixMatchedTokens = 0;
    if (saltA === saltB) {
      while (radixMatchedTokens < reqA.length && reqA[radixMatchedTokens] === reqB[radixMatchedTokens]) {
        radixMatchedTokens++;
      }
    }

    // Block-level hash chain (vLLM APC)
    const numBlocks = Math.ceil(reqA.length / blockSize);
    const blocks: {
      index: number;
      start: number;
      end: number;
      hashA: string;
      hashB: string;
      status: 'hit' | 'drift' | 'write';
      isFirstBreak: boolean;
      isFull: boolean;
    }[] = [];

    let prevA = `root:${saltA}`;
    let prevB = `root:${saltB}`;
    let broken = false;
    let firstBreakIdx: number | null = null;
    let vllmCachedTokens = 0;

    for (let b = 0; b < numBlocks; b++) {
      const start = b * blockSize;
      const end = Math.min(start + blockSize, reqA.length);
      const isFull = end - start === blockSize;
      const sliceA = reqA.slice(start, end).join('|');
      const sliceB = reqB.slice(start, end).join('|');

      const hashA = fnv1aHex(`${prevA}::${sliceA}`);
      const hashB = fnv1aHex(`${prevB}::${sliceB}`);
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
          firstBreakIdx = b;
          isFirstBreak = true;
        }
        status = start >= 56 && !tenantB && (mutatedTokenIdx === null || mutatedTokenIdx >= 56) ? 'write' : 'drift';
      }

      blocks.push({ index: b, start, end, hashA, hashB, status, isFirstBreak, isFull });
    }

    const totalTokens = reqA.length;
    const activeCached = engine === 'vllm' ? vllmCachedTokens : radixMatchedTokens;
    const recomputed = totalTokens - activeCached;
    const hitRatePct = Math.round((activeCached / totalTokens) * 100);
    const unalignedTail = Math.max(0, radixMatchedTokens - vllmCachedTokens);

    return {
      totalTokens,
      blocks,
      vllmCachedTokens,
      radixMatchedTokens,
      activeCached,
      recomputed,
      hitRatePct,
      unalignedTail,
      firstBreakIdx,
      saltA,
      saltB,
    };
  }, [blockSize, engine, mutatedTokenIdx, preset, tenantB]);

  const presets: { id: PresetId; label: string }[] = [
    { id: 'clean', label: isRu ? 'Чистый append-only' : 'Clean Append-Only' },
    { id: 'ap1', label: isRu ? 'AP-1: Timestamp в начале' : 'AP-1: Timestamp Early' },
    { id: 'ap2', label: isRu ? 'AP-2: Сбой порядка tools' : 'AP-2: Unsorted Tools' },
    { id: 'ap3', label: isRu ? 'AP-3: Лишний пробел / BPE' : 'AP-3: Whitespace / BPE' },
    { id: 'salt', label: isRu ? 'Другой cache_salt (Tenant B)' : 'Different cache_salt' },
  ];

  return (
    <div className="wide-breakout rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs">
      {/* Header & Engine Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <div className="text-xs font-bold tracking-wider uppercase text-[var(--color-hit)]">
            {isRu ? 'Интерактивный симулятор № 1' : 'Interactive Simulator #1'}
          </div>
          <h3 className="mt-0.5 text-base font-bold text-[var(--text-primary)]">
            {isRu
              ? 'Цепочка хэшей KV-блоков (vLLM APC) против Radix-дерева (SGLang)'
              : 'KV-Block Hash Chain (vLLM APC) vs Radix Tree (SGLang)'}
          </h3>
        </div>

        <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setEngine('vllm')}
            className={`cursor-pointer rounded-md px-3 py-1.5 transition ${
              engine === 'vllm'
                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            vLLM APC (Paged Blocks)
          </button>
          <button
            type="button"
            onClick={() => setEngine('sglang')}
            className={`cursor-pointer rounded-md px-3 py-1.5 transition ${
              engine === 'sglang'
                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            SGLang (RadixAttention)
          </button>
        </div>
      </div>

      {/* Presets & Controls */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {presets.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => applyPreset(p.id)}
              className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                preset === p.id
                  ? 'border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--bg-page)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="font-mono text-[var(--text-muted)]">block_size:</span>
          {([8, 16, 32] as BlockSize[]).map((bs) => (
            <button
              key={bs}
              type="button"
              onClick={() => setBlockSize(bs)}
              className={`cursor-pointer rounded-md border px-2 py-0.5 font-mono font-semibold transition ${
                blockSize === bs
                  ? 'border-[var(--color-hit)] bg-[var(--color-hit-soft)] text-[var(--color-hit)]'
                  : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              {bs}
            </button>
          ))}
        </div>
      </div>

      {/* Live Telemetry Bar */}
      <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-xl bg-[var(--bg-subtle)] p-3">
          <div className="text-[11px] text-[var(--text-muted)]">
            {isRu ? 'Hit rate префикса' : 'Prefix Hit Rate'}
          </div>
          <div
            className="mt-0.5 font-mono text-xl font-bold"
            style={{
              color:
                sim.hitRatePct >= 70
                  ? 'var(--color-hit)'
                  : sim.hitRatePct > 0
                    ? 'var(--color-write)'
                    : 'var(--color-drift)',
            }}
          >
            {sim.hitRatePct}%
          </div>
        </div>
        <div className="rounded-xl bg-[var(--bg-subtle)] p-3">
          <div className="text-[11px] text-[var(--text-muted)]">
            {isRu ? 'Из кэша / Пересчёт' : 'Cached / Recomputed'}
          </div>
          <div className="mt-0.5 font-mono text-base font-bold text-[var(--text-primary)]">
            <span className="text-[var(--color-hit)]">{sim.activeCached}</span>
            {' / '}
            <span className="text-[var(--color-drift)]">{sim.recomputed}</span>
            <span className="ml-1 text-xs font-normal text-[var(--text-muted)]">tok</span>
          </div>
        </div>
        <div className="rounded-xl bg-[var(--bg-subtle)] p-3">
          <div className="text-[11px] text-[var(--text-muted)]">
            {isRu ? 'Потеря на границе блока' : 'Block-Rounding Tail Loss'}
          </div>
          <div className="mt-0.5 font-mono text-base font-bold text-[var(--color-evict)]">
            {engine === 'vllm' ? `${sim.unalignedTail} tok` : '0 tok'}
          </div>
        </div>
        <div className="rounded-xl bg-[var(--bg-subtle)] p-3">
          <div className="text-[11px] text-[var(--text-muted)]">
            {isRu ? 'Точка разрыва' : 'First Divergence'}
          </div>
          <div className="mt-0.5 font-mono text-sm font-bold text-[var(--text-primary)]">
            {tenantB
              ? 'cache_salt (H₀)'
              : mutatedTokenIdx !== null
                ? `tok #${mutatedTokenIdx} (B${Math.floor(mutatedTokenIdx / blockSize)})`
                : '—'}
          </div>
        </div>
      </div>

      {/* Main Visualization */}
      {engine === 'vllm' ? (
        <div className="mt-5">
          <div className="mb-2 flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>
              {isRu
                ? 'Нажмите на любой блок, чтобы внести мутацию в 1 токен и увидеть каскадный сброс хэшей:'
                : 'Click any block to inject a 1-token mutation and watch the hash chain cascade-invalidate:'}
            </span>
            <span className="font-mono text-[11px] text-[var(--text-muted)]">
              salt: {sim.saltB}
            </span>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {sim.blocks.map((blk) => {
              const isHit = blk.status === 'hit';
              const isWrite = blk.status === 'write';
              const borderColor = isHit
                ? 'var(--color-hit)'
                : isWrite
                  ? 'var(--color-write)'
                  : 'var(--color-drift)';
              const bgColor = isHit
                ? 'var(--color-hit-soft)'
                : isWrite
                  ? 'var(--color-write-soft)'
                  : 'var(--color-drift-soft)';

              return (
                <button
                  key={blk.index}
                  type="button"
                  onClick={() => {
                    setTenantB(false);
                    setPreset('clean');
                    setMutatedTokenIdx(blk.start + 1);
                  }}
                  className="cursor-pointer rounded-xl border p-3 text-left transition hover:scale-[1.01]"
                  style={{ borderColor, backgroundColor: bgColor }}
                >
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="font-mono text-[var(--text-primary)]">
                      Block {blk.index} ({blk.start}–{blk.end - 1})
                    </span>
                    <span
                      className="rounded px-1.5 py-0.5 font-mono text-[10px] uppercase"
                      style={{ color: borderColor }}
                    >
                      {isHit ? 'HIT' : isWrite ? 'TAIL' : blk.isFirstBreak ? 'DRIFT!' : 'MISS'}
                    </span>
                  </div>
                  <div className="mt-2 space-y-0.5 font-mono text-[11px] text-[var(--text-secondary)]">
                    <div>
                      A: <span className="text-[var(--text-primary)]">0x{blk.hashA}</span>
                    </div>
                    <div>
                      B: <span style={{ color: borderColor }}>0x{blk.hashB}</span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="mt-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 p-4">
          <div className="mb-3 text-xs text-[var(--text-secondary)]">
            {isRu
              ? 'RadixAttention хранит общий префикс как дерево и сопоставляет его с точностью до токена (без потери хвоста на границе блока).'
              : 'RadixAttention indexes prefixes in a radix tree, matching up to the exact diverging token without fixed block-size rounding loss.'}
          </div>
          <svg viewBox="0 0 680 175" className="w-full h-auto" role="img" aria-label="RadixAttention tree comparison">
            {/* Root */}
            <rect x="12" y="64" width="76" height="42" rx="8" fill="var(--bg-surface)" stroke="var(--border-subtle)" strokeWidth="1.5" />
            <text x="50" y="83" textAnchor="middle" fill="var(--text-primary)" fontSize="11" fontWeight="700" fontFamily="monospace">
              ROOT
            </text>
            <text x="50" y="98" textAnchor="middle" fill="var(--text-muted)" fontSize="9.5" fontFamily="monospace">
              {sim.saltB}
            </text>

            {/* Shared Trunk */}
            <line x1="88" y1="85" x2="140" y2="85" stroke="var(--color-hit)" strokeWidth="2.5" />
            <rect
              x="140"
              y="56"
              width="210"
              height="58"
              rx="10"
              fill={sim.radixMatchedTokens > 0 ? 'var(--color-hit-soft)' : 'var(--color-drift-soft)'}
              stroke={sim.radixMatchedTokens > 0 ? 'var(--color-hit)' : 'var(--color-drift)'}
              strokeWidth="1.8"
            />
            <text x="245" y="79" textAnchor="middle" fill="var(--text-primary)" fontSize="12" fontWeight="700" fontFamily="monospace">
              {isRu ? 'Общий ствол префикса' : 'Shared Prefix Trunk'}
            </text>
            <text
              x="245"
              y="99"
              textAnchor="middle"
              fill={sim.radixMatchedTokens > 0 ? 'var(--color-hit)' : 'var(--color-drift)'}
              fontSize="11"
              fontWeight="700"
              fontFamily="monospace"
            >
              {sim.radixMatchedTokens} / {sim.totalTokens} tokens ({sim.hitRatePct}%)
            </text>

            {/* Branch A */}
            <path d="M 350 75 C 395 75, 395 36, 440 36" fill="none" stroke="var(--color-hit)" strokeWidth="2" />
            <rect x="440" y="14" width="224" height="44" rx="9" fill="var(--bg-surface)" stroke="var(--color-hit)" strokeWidth="1.5" />
            <text x="552" y="33" textAnchor="middle" fill="var(--text-primary)" fontSize="11" fontWeight="700" fontFamily="monospace">
              Request A (warm baseline)
            </text>
            <text x="552" y="48" textAnchor="middle" fill="var(--text-secondary)" fontSize="10" fontFamily="monospace">
              tokens [{sim.radixMatchedTokens}..{sim.totalTokens - 1}]
            </text>

            {/* Branch B */}
            <path d="M 350 95 C 395 95, 395 134, 440 134" fill="none" stroke="var(--color-drift)" strokeWidth="2" />
            <rect x="440" y="112" width="224" height="44" rx="9" fill="var(--color-drift-soft)" stroke="var(--color-drift)" strokeWidth="1.5" />
            <text x="552" y="131" textAnchor="middle" fill="var(--text-primary)" fontSize="11" fontWeight="700" fontFamily="monospace">
              Request B ({isRu ? 'пересчёт' : 'recomputed'})
            </text>
            <text x="552" y="146" textAnchor="middle" fill="var(--color-drift)" fontSize="10" fontFamily="monospace">
              {sim.recomputed} tokens cold prefill
            </text>
          </svg>
        </div>
      )}
    </div>
  );
}
