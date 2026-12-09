import { useState } from 'react';
import type { Locale } from '@/i18n';
import e6Data from '@/data/benchmarks/e6-fp8-hybrid.json';

interface Props {
  locale: Locale;
}

type TabMode = 'hybrid' | 'fp8';

export default function BenchmarkE6Chart({ locale }: Props) {
  const isRu = locale === 'ru';
  const numLocale = isRu ? 'ru-RU' : 'en-US';
  const [tab, setTab] = useState<TabMode>('hybrid');
  const [selectedHybridIdx, setSelectedHybridIdx] = useState<number>(1); // highlight 576-tok unlock by default

  const bf16 = e6Data.part_a_fp8.comparison.find((c) => c.kv_dtype === 'bf16')!;
  const fp8 = e6Data.part_a_fp8.comparison.find((c) => c.kv_dtype === 'fp8')!;
  const capGain = fp8.kv_cache_tokens / bf16.kv_cache_tokens;
  const vramGb = Math.round(e6Data.gpu_vram_mb / 1024);

  const sweep = e6Data.part_b_hybrid.sweep;
  const B = e6Data.part_b_hybrid.resolved_block_size;

  const W = 720;
  const H = 285;
  const padL = 56;
  const padR = 24;
  const padT = 26;
  const padB = 54;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const maxMs = 520;
  const yPos = (ms: number) => padT + plotH * (1 - Math.min(1, ms / maxMs));

  const fmtMs = (val: number, digits = 1) =>
    `${val.toLocaleString(numLocale, { minimumFractionDigits: digits, maximumFractionDigits: digits })} ${isRu ? 'мс' : 'ms'}`;

  return (
    <figure id="exp-e6" className="wide-breakout my-10">
      <div className="figure-canvas overflow-hidden rounded-xl border border-[var(--border-subtle)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3.5">
          <div>
            <div className="font-mono text-xs font-bold tracking-wider uppercase text-[var(--color-evict)]">
              {isRu ? 'Эксперимент E6 · Рисунок 1.1' : 'Experiment E6 · Figure 1.1'}
            </div>
            <div className="mt-0.5 font-editorial text-lg font-bold text-[var(--text-primary)]">
              {tab === 'hybrid'
                ? isRu
                  ? `Гибридный порог блока (${B} токенов) на Qwen3.5-4B`
                  : `Hybrid Block-Alignment Cliff (${B} Tokens) on Qwen3.5-4B`
                : isRu
                  ? 'Ёмкость и задержка KV-кэша: FP8 против BF16 на Qwen3-8B'
                  : 'KV Cache Capacity & Latency: FP8 vs BF16 on Qwen3-8B'}
            </div>
          </div>

          <div
            className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5 font-mono text-xs font-semibold"
            role="group"
            aria-label={isRu ? 'Вкладки эксперимента E6' : 'Experiment E6 tabs'}
          >
            <button
              type="button"
              aria-pressed={tab === 'hybrid'}
              onClick={() => setTab('hybrid')}
              className={`cursor-pointer rounded-md px-3 py-1 transition ${
                tab === 'hybrid'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              {isRu ? `Гибрид (${B} ток)` : `Hybrid (${B} tok)`}
            </button>
            <button
              type="button"
              aria-pressed={tab === 'fp8'}
              onClick={() => setTab('fp8')}
              className={`cursor-pointer rounded-md px-3 py-1 transition ${
                tab === 'fp8'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              FP8 vs BF16 KV
            </button>
          </div>
        </div>

        {tab === 'hybrid' ? (
          <div className="mt-3.5">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 font-mono text-xs">
              <div className="flex flex-wrap items-center gap-4">
                <span className="inline-flex items-center gap-1.5 text-[var(--text-primary)]">
                  <span className="h-2.5 w-2.5 rounded-xs bg-[var(--color-write)]"></span>
                  {isRu ? 'Холодный вызов (1 токен)' : 'Cold call (1 token)'}
                </span>
                <span className="inline-flex items-center gap-1.5 text-[var(--text-primary)]">
                  <span className="h-2.5 w-2.5 rounded-xs bg-[var(--color-hit)]"></span>
                  {isRu ? 'Тёплый (выровнен по 576)' : 'Warm (576-aligned)'}
                </span>
                <span className="inline-flex items-center gap-1.5 text-[var(--text-primary)]">
                  <span className="h-2.5 w-2.5 rounded-xs bg-[var(--color-drift)]"></span>
                  {isRu ? 'Невыровненный хвост (560 ток)' : 'Unaligned tail (560 tok)'}
                </span>
              </div>
              <span className="text-xs text-[var(--text-muted)]">
                cache_config.block_size = {B} · N={e6Data.cold_runs}/{e6Data.warm_runs}
              </span>
            </div>

            <svg
              viewBox={`0 0 ${W} ${H}`}
              className="w-full h-auto"
              role="img"
              aria-label={isRu ? 'Гибридный порог блока Qwen3.5-4B' : 'Qwen3.5-4B hybrid block cliff'}
            >
              {[0, 100, 200, 300, 400, 500].map((tick) => {
                const y = yPos(tick);
                return (
                  <g key={tick}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={W - padR}
                      y2={y}
                      stroke="var(--border-subtle)"
                      strokeWidth="1"
                      strokeDasharray={tick === 0 ? undefined : '3 3'}
                    />
                    <text
                      x={padL - 8}
                      y={y + 4}
                      textAnchor="end"
                      fill="var(--text-muted)"
                      fontSize="11"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {tick}
                      {isRu ? 'мс' : 'ms'}
                    </text>
                  </g>
                );
              })}

              {sweep.map((row, i) => {
                const slotW = plotW / sweep.length;
                const barW = Math.min(34, slotW * 0.28);
                const centerX = padL + i * slotW + slotW / 2;
                const xCold = centerX - barW - 3;
                const xWarm = centerX + 3;
                const yCold = yPos(row.cold_ttft_ms);
                const yWarm = yPos(row.warm_p50_ms);
                const isUnaligned = row.tail_tokens_lost > 0;
                const warmColor = isUnaligned ? 'var(--color-drift)' : 'var(--color-hit)';
                const isSel = selectedHybridIdx === i;

                return (
                  <g
                    key={row.label}
                    className="cursor-pointer"
                    onMouseEnter={() => setSelectedHybridIdx(i)}
                    onClick={() => setSelectedHybridIdx(i)}
                  >
                    {isSel && (
                      <rect
                        x={xCold - 6}
                        y={padT}
                        width={barW * 2 + 18}
                        height={plotH + 2}
                        rx="6"
                        fill="var(--bg-subtle)"
                        opacity="0.65"
                      />
                    )}
                    <rect x={xCold} y={yCold} width={barW} height={Math.max(2, H - padB - yCold)} rx="3" fill="var(--color-write)" opacity={isSel ? '1' : '0.82'} />
                    <rect x={xWarm} y={yWarm} width={barW} height={Math.max(2, H - padB - yWarm)} rx="3" fill={warmColor} opacity={isSel ? '1' : '0.86'} />
                    <text
                      x={xWarm + barW / 2}
                      y={yWarm - 6}
                      textAnchor="middle"
                      fill={warmColor}
                      fontSize="10.5"
                      fontWeight="700"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {row.warm_p50_ms.toFixed(0)}
                    </text>
                    <text
                      x={centerX}
                      y={H - 32}
                      textAnchor="middle"
                      fill="var(--text-primary)"
                      fontSize="11"
                      fontWeight="700"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {row.prefix_tokens.toLocaleString(numLocale)}
                    </text>
                    <text
                      x={centerX}
                      y={H - 16}
                      textAnchor="middle"
                      fill={isUnaligned ? 'var(--color-drift)' : 'var(--text-muted)'}
                      fontSize="10"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {row.full_blocks_cached === 0
                        ? isRu
                          ? '0 общ. бл.'
                          : '0 shared blk'
                        : isUnaligned
                          ? isRu
                            ? '4 бл. + 560'
                            : '4 blk + 560'
                          : isRu
                            ? `${row.full_blocks_cached} бл. (${row.speedup.toLocaleString(numLocale, { maximumFractionDigits: 1 })}×)`
                            : `${row.full_blocks_cached} blk (${row.speedup.toFixed(1)}×)`}
                    </text>
                  </g>
                );
              })}
            </svg>

            {/* Mobile-friendly tabular summary for all 5 hybrid points */}
            <div className="mt-3 overflow-x-auto">
              <table className="w-full border-collapse font-mono text-xs tabular-nums">
                <thead>
                  <tr className="border-y border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-left">
                    <th className="px-2.5 py-2">{isRu ? 'Общий префикс' : 'Shared prefix'}</th>
                    <th className="px-2.5 py-2">{isRu ? '⌊S / 576⌋ (расч.)' : '⌊S / 576⌋ (est.)'}</th>
                    <th className="px-2.5 py-2">{isRu ? 'Холодный' : 'Cold'}</th>
                    <th className="px-2.5 py-2">{isRu ? 'Тёплый p50 / p95' : 'Warm p50 / p95'}</th>
                  </tr>
                </thead>
                <tbody>
                  {sweep.map((row) => (
                    <tr key={row.label} className="border-b border-[var(--border-subtle)]">
                      <td className="px-2.5 py-2 font-bold">{row.prefix_tokens.toLocaleString(numLocale)}</td>
                      <td className="px-2.5 py-2">
                        {row.full_blocks_cached} {row.tail_tokens_lost > 0 ? `(+${row.tail_tokens_lost})` : ''}
                      </td>
                      <td className="px-2.5 py-2">{fmtMs(row.cold_ttft_ms)}</td>
                      <td
                        className="px-2.5 py-2 font-bold"
                        style={{ color: row.tail_tokens_lost > 0 ? 'var(--color-drift)' : 'var(--color-hit)' }}
                      >
                        {fmtMs(row.warm_p50_ms)} / {fmtMs(row.warm_p95_ms)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div className="space-y-3 font-mono text-xs tabular-nums">
              <div>
                <div className="mb-1 flex justify-between">
                  <span className="text-[var(--text-secondary)]">
                    BF16 KV (auto) · {bf16.num_gpu_blocks.toLocaleString(numLocale)} {isRu ? 'блоков' : 'blocks'}
                  </span>
                  <strong className="text-[var(--text-primary)]">
                    {bf16.kv_cache_tokens.toLocaleString(numLocale)} {isRu ? 'токенов' : 'tokens'}
                  </strong>
                </div>
                <div className="h-4 w-full overflow-hidden rounded bg-[var(--bg-subtle)]">
                  <div
                    className="h-full rounded bg-[var(--color-write)]"
                    style={{ width: `${Math.round((bf16.kv_cache_tokens / fp8.kv_cache_tokens) * 100)}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="mb-1 flex justify-between">
                  <span className="text-[var(--text-secondary)]">
                    FP8 KV (fp8_e4m3) · {fp8.num_gpu_blocks.toLocaleString(numLocale)} {isRu ? 'блоков' : 'blocks'}
                  </span>
                  <strong className="text-[var(--color-hit)]">
                    {fp8.kv_cache_tokens.toLocaleString(numLocale)} {isRu ? 'токенов' : 'tokens'} (+{((capGain - 1) * 100).toLocaleString(numLocale, { maximumFractionDigits: 1 })}% / {capGain.toLocaleString(numLocale, { maximumFractionDigits: 2 })}×)
                  </strong>
                </div>
                <div className="h-4 w-full overflow-hidden rounded bg-[var(--bg-subtle)]">
                  <div className="h-full w-full rounded bg-[var(--color-hit)]" />
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse font-mono text-xs tabular-nums">
                <thead>
                  <tr className="border-y border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-left">
                    <th className="px-2.5 py-2">{isRu ? 'Префикс' : 'Prefix'}</th>
                    <th className="px-2.5 py-2">{isRu ? 'BF16 холодный' : 'BF16 Cold'}</th>
                    <th className="px-2.5 py-2">{isRu ? 'BF16 тёплый p50/p95' : 'BF16 Warm p50/p95'}</th>
                    <th className="px-2.5 py-2">{isRu ? 'FP8 холодный' : 'FP8 Cold'}</th>
                    <th className="px-2.5 py-2">{isRu ? 'FP8 тёплый p50/p95' : 'FP8 Warm p50/p95'}</th>
                  </tr>
                </thead>
                <tbody>
                  {bf16.latencies.map((bRow, i) => {
                    const fRow = fp8.latencies[i];
                    return (
                      <tr key={bRow.prefix_tokens} className="border-b border-[var(--border-subtle)]">
                        <td className="px-2.5 py-2 font-bold">{bRow.prefix_tokens.toLocaleString(numLocale)}</td>
                        <td className="px-2.5 py-2">{fmtMs(bRow.cold_ttft_ms)}</td>
                        <td className="px-2.5 py-2">{fmtMs(bRow.warm_p50_ms)} / {fmtMs(bRow.warm_p95_ms)}</td>
                        <td className="px-2.5 py-2">{fmtMs(fRow.cold_ttft_ms)}</td>
                        <td className="px-2.5 py-2 font-bold text-[var(--color-hit)]">{fmtMs(fRow.warm_p50_ms)} / {fmtMs(fRow.warm_p95_ms)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      <figcaption className="mt-2.5 flex flex-wrap items-center justify-between gap-2 font-mono text-xs text-[var(--text-muted)]">
        <span>
          {isRu ? 'Рисунок 1.1' : 'Figure 1.1'} — {e6Data.gpu_name} ({vramGb} {isRu ? 'ГБ' : 'GB'}) · vLLM{' '}
          {e6Data.vllm_version} · {e6Data.part_a_fp8.model} &amp; {e6Data.part_b_hybrid.model} · LLM.generate(max_tokens=1)
        </span>
        <span>{e6Data.timestamp_utc.slice(0, 10)} · notebooks/e6_fp8_hybrid_kv.py</span>
      </figcaption>
    </figure>
  );
}
