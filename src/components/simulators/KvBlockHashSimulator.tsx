import { useMemo, useState } from 'react';
import type { Locale } from '@/i18n';

interface Props {
  locale: Locale;
}

type EngineMode = 'vllm' | 'sglang';
type BlockSize = 8 | 16 | 32;
type PresetId = 'clean' | 'ap1' | 'ap2' | 'ap3' | 'salt' | 'custom';

const BASE_TOKENS: { text: string; segment: 'system' | 'tools' | 'context' | 'user' }[] = [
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
  { text: '\n', segment: 'tools' },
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
      hashA: string;
      hashB: string;
      status: 'hit' | 'drift' | 'write';
      isFirstBreak: boolean;
    }[] = [];

    let prevA = `root:${saltA}`;
    let prevB = `root:${saltB}`;
    let broken = false;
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
          isFirstBreak = true;
        }
        status = !tenantB && mutatedTokenIdx !== null && mutatedTokenIdx >= 56 ? 'write' : 'drift';
      }

      blocks.push({ index: b, start, end, hashA, hashB, status, isFirstBreak });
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
      saltB,
    };
  }, [blockSize, engine, mutatedTokenIdx, preset, tenantB]);

  const presets: { id: PresetId; label: string }[] = [
    { id: 'clean', label: isRu ? 'Чистый append-only' : 'Clean Append-Only' },
    { id: 'ap1', label: isRu ? 'AP-1: Timestamp' : 'AP-1: Timestamp' },
    { id: 'ap2', label: isRu ? 'AP-2: Порядок tools' : 'AP-2: Tool Order' },
    { id: 'ap3', label: isRu ? 'AP-3: Пробел / BPE' : 'AP-3: Space / BPE' },
    { id: 'salt', label: isRu ? 'cache_salt (Тенант B)' : 'cache_salt (Tenant B)' },
  ];

  const pinPct = tenantB ? 0 : mutatedTokenIdx !== null ? (mutatedTokenIdx / 64) * 100 : 92;

  return (
    <figure id="sim-hash" className="wide-breakout my-10">
      <div className="figure-canvas overflow-hidden rounded-xl border border-[var(--border-subtle)] p-5">
        {/* Top Bar: Title + Engine Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3.5">
          <div>
            <div className="font-mono text-[10px] font-bold tracking-widest uppercase text-[var(--color-hit)]">
              {isRu ? 'Интерактивная лаборатория · Figure 2.1' : 'Interactive Lab · Figure 2.1'}
            </div>
            <div className="mt-0.5 font-editorial text-lg font-bold text-[var(--text-primary)]">
              {isRu
                ? 'Цепочка хэшей KV-блоков (vLLM APC) против Radix-дерева (SGLang)'
                : 'KV-Block Hash Chain (vLLM APC) vs Radix Tree (SGLang)'}
            </div>
          </div>

          <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5 font-mono text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => setEngine('vllm')}
              className={`cursor-pointer rounded-md px-2.5 py-1 transition ${
                engine === 'vllm'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              vLLM APC
            </button>
            <button
              type="button"
              onClick={() => setEngine('sglang')}
              className={`cursor-pointer rounded-md px-2.5 py-1 transition ${
                engine === 'sglang'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              SGLang Radix
            </button>
          </div>
        </div>

        {/* Presets & Block Size */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {presets.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p.id)}
                className={`cursor-pointer rounded-md border px-2.5 py-1 font-mono text-[11px] font-medium transition ${
                  preset === p.id
                    ? 'border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--bg-page)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 font-mono text-[11px]">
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
                    ? 'cursor-not-allowed border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-muted)] opacity-45'
                    : blockSize === bs
                      ? 'cursor-pointer border-[var(--color-hit)] bg-[var(--color-hit-soft)] text-[var(--color-hit)]'
                      : 'cursor-pointer border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                }`}
              >
                {bs}
              </button>
            ))}
            {engine === 'sglang' && (
              <span className="ml-1 text-[10px] text-[var(--text-muted)]">(--page-size 1)</span>
            )}
          </div>
        </div>

        {/* Prompt Segment Ribbon with Live Mutation Pin */}
        <div className="mt-4">
          <div className="relative mb-1.5 h-5 font-mono text-xs">
            <div
              className="absolute top-0 -translate-x-1/2 whitespace-nowrap font-bold text-[var(--color-drift)] transition-all duration-200"
              style={{ left: `${Math.min(94, Math.max(6, pinPct))}%` }}
            >
              ▼ {tenantB ? 'salt ≠' : `tok #${mutatedTokenIdx}`}
            </div>
          </div>
          <div className="flex w-full overflow-hidden rounded-md bg-[var(--bg-subtle)] font-mono text-xs font-semibold">
            <div className="flex w-[25%] items-center justify-center border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1.5 text-[var(--text-secondary)]">
              <span className="hidden sm:inline">SYSTEM (0–15)</span>
              <span className="sm:hidden">SYS</span>
            </div>
            <div className="flex w-[37.5%] items-center justify-center border-r border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 py-1.5 text-[var(--text-secondary)]">
              <span className="hidden sm:inline">TOOLS (16–39)</span>
              <span className="sm:hidden">TOOLS</span>
            </div>
            <div className="flex w-[25%] items-center justify-center border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1.5 text-[var(--text-secondary)]">
              <span className="hidden sm:inline">CONTEXT (40–55)</span>
              <span className="sm:hidden">CTX</span>
            </div>
            <div className="flex w-[12.5%] items-center justify-center bg-[var(--color-write-soft)] px-2 py-1.5 text-[var(--color-write)]">
              <span className="hidden sm:inline">USER</span>
              <span className="sm:hidden">USR</span>
            </div>
          </div>
        </div>

        {/* Compact Tabular Telemetry Strip */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-y border-[var(--border-subtle)] py-2.5 font-mono text-xs tabular-nums">
          <div>
            <span className="text-[var(--text-muted)]">{isRu ? 'Hit rate: ' : 'Hit rate: '}</span>
            <span
              className="text-sm font-bold"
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
            </span>
          </div>
          <div>
            <span className="text-[var(--text-muted)]">{isRu ? 'Кэш / Пересчёт: ' : 'Cached / Recomputed: '}</span>
            <span className="font-bold text-[var(--color-hit)]">{sim.activeCached}</span>
            <span className="text-[var(--text-muted)]"> / </span>
            <span className="font-bold text-[var(--color-drift)]">{sim.recomputed}</span>
            <span className="text-[var(--text-muted)]"> tok</span>
          </div>
          <div>
            <span className="text-[var(--text-muted)]">{isRu ? 'Потеря на хвосте блока: ' : 'Block tail loss: '}</span>
            <span className="font-bold text-[var(--color-evict)]">
              {engine === 'vllm' ? `${sim.unalignedTail} tok` : '0 tok'}
            </span>
          </div>
          <div className="text-[11px] text-[var(--text-muted)]">salt={sim.saltB}</div>
        </div>

        {/* Main View */}
        {engine === 'vllm' ? (
          <div className="mt-4">
            <div className="mb-2.5 text-[11px] text-[var(--text-secondary)]">
              {isRu
                ? 'Кликните по любому блоку, чтобы изменить 1 токен и проследить каскад стрелок Hᵢ → Hᵢ₊₁:'
                : 'Click any block to change 1 token and watch the chained hash arrows Hᵢ → Hᵢ₊₁ cascade-invalidate:'}
            </div>
            <div
              className={`grid gap-2.5 ${
                sim.blocks.length === 2 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-2 sm:grid-cols-4'
              }`}
            >
              {sim.blocks.map((blk) => {
                const isHit = blk.status === 'hit';
                const isWrite = blk.status === 'write';
                const color = isHit
                  ? 'var(--color-hit)'
                  : isWrite
                    ? 'var(--color-write)'
                    : 'var(--color-drift)';
                const bg = isHit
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
                      setPreset('custom');
                      setMutatedTokenIdx(blk.start + 1);
                    }}
                    className="w-full cursor-pointer rounded-md px-3 py-2.5 text-left transition hover:opacity-90"
                    style={{ backgroundColor: bg }}
                  >
                    <div className="flex items-center justify-between font-mono text-xs font-bold">
                      <span className="text-[var(--text-primary)]">
                        B{blk.index} [{blk.start}–{blk.end - 1}]
                      </span>
                      <span style={{ color }}>
                        {isHit ? 'HIT' : isWrite ? 'TAIL' : blk.isFirstBreak ? 'DRIFT!' : 'MISS'}
                      </span>
                    </div>
                    <div className="mt-1.5 font-mono text-xs leading-snug text-[var(--text-secondary)] tabular-nums">
                      <div>A: 0x{blk.hashA}</div>
                      <div style={{ color }}>B: 0x{blk.hashB}</div>
                    </div>
                    <div className="mt-1 font-mono text-xs text-[var(--text-muted)]">
                      {blk.index === 0 ? 'H₀(root, salt)' : `H${blk.index - 1} → H${blk.index}`}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="mt-4">
            <svg viewBox="0 0 680 170" className="w-full h-auto" role="img" aria-label="RadixAttention tree">
              <rect x="10" y="62" width="76" height="42" rx="6" fill="var(--bg-surface)" stroke="var(--border-subtle)" strokeWidth="1.4" />
              <text x="48" y="81" textAnchor="middle" fill="var(--text-primary)" fontSize="10.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                ROOT
              </text>
              <text x="48" y="96" textAnchor="middle" fill="var(--text-muted)" fontSize="9" fontFamily="JetBrains Mono, monospace">
                {sim.saltB}
              </text>

              <line x1="86" y1="83" x2="136" y2="83" stroke="var(--color-hit)" strokeWidth="2" />
              <rect
                x="136"
                y="54"
                width="218"
                height="58"
                rx="8"
                fill={sim.radixMatchedTokens > 0 ? 'var(--color-hit-soft)' : 'var(--color-drift-soft)'}
                stroke={sim.radixMatchedTokens > 0 ? 'var(--color-hit)' : 'var(--color-drift)'}
                strokeWidth="1.6"
              />
              <text x="245" y="77" textAnchor="middle" fill="var(--text-primary)" fontSize="11" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                {isRu ? 'Общий ствол Radix' : 'Shared Radix Trunk'}
              </text>
              <text
                x="245"
                y="97"
                textAnchor="middle"
                fill={sim.radixMatchedTokens > 0 ? 'var(--color-hit)' : 'var(--color-drift)'}
                fontSize="10.5"
                fontWeight="700"
                fontFamily="JetBrains Mono, monospace"
              >
                {sim.radixMatchedTokens} / {sim.totalTokens} tok ({sim.hitRatePct}%)
              </text>

              <path d="M 354 73 C 396 73, 396 34, 440 34" fill="none" stroke="var(--color-hit)" strokeWidth="1.8" />
              <rect x="440" y="12" width="228" height="44" rx="7" fill="var(--bg-surface)" stroke="var(--color-hit)" strokeWidth="1.4" />
              <text x="554" y="31" textAnchor="middle" fill="var(--text-primary)" fontSize="10.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                {isRu ? 'Запрос A (базовый)' : 'Request A (baseline)'}
              </text>
              <text x="554" y="46" textAnchor="middle" fill="var(--text-secondary)" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                {isRu ? 'токены' : 'tokens'} [{sim.radixMatchedTokens}..{sim.totalTokens - 1}]
              </text>

              <path d="M 354 93 C 396 93, 396 132, 440 132" fill="none" stroke="var(--color-drift)" strokeWidth="1.8" />
              <rect x="440" y="110" width="228" height="44" rx="7" fill="var(--color-drift-soft)" stroke="var(--color-drift)" strokeWidth="1.4" />
              <text x="554" y="129" textAnchor="middle" fill="var(--text-primary)" fontSize="10.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                {isRu ? 'Запрос B (пересчёт)' : 'Request B (recomputed)'}
              </text>
              <text x="554" y="144" textAnchor="middle" fill="var(--color-drift)" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                {sim.recomputed} {isRu ? `ток. холодный prefill (vLLM: +${sim.unalignedTail} хвост)` : `tok cold prefill (vLLM: +${sim.unalignedTail} tail)`}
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
