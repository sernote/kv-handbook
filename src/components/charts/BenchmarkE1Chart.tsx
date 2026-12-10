import { useState } from 'react';
import type { Locale } from '@/i18n';
import e1Data from '@/data/benchmarks/e1-vllm-apc.json';
import FigureStage from '@/components/figures/FigureStage';

interface Props {
  locale: Locale;
}

type TabMode = 'sweep' | 'drift';
type ScaleMode = 'log' | 'linear';

const PREFIX_LABELS = ['1K', '2K', '4K', '8K', '16K'];

export default function BenchmarkE1Chart({ locale }: Props) {
  const isRu = locale === 'ru';
  const numLocale = isRu ? 'ru-RU' : 'en-US';
  const [tab, setTab] = useState<TabMode>('sweep');
  const [scale, setScale] = useState<ScaleMode>('log');
  const [showBs32, setShowBs32] = useState(true);
  const [selectedIdx, setSelectedIdx] = useState(4); // default 16K

  const bs16 = e1Data.block_sweep.filter((r) => r.block_size === 16);
  const bs32 = e1Data.block_sweep.filter((r) => r.block_size === 32);
  const activeRow16 = bs16[selectedIdx] ?? bs16[bs16.length - 1];
  const activeRow32 = bs32[selectedIdx] ?? bs32[bs32.length - 1];

  const tail16 = e1Data.unaligned_tail_probe.find((r) => r.block_size === 16 && r.prefix_tokens === 4127);
  const tail32 = e1Data.unaligned_tail_probe.find((r) => r.block_size === 32 && r.prefix_tokens === 4127);

  // SVG plot geometry for Tab 1
  const W = 720;
  const H = 300;
  const padL = 64;
  const padR = 32;
  const padT = 26;
  const padB = 42;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const minTokens = bs16[0].prefix_tokens;
  const maxTokens = bs16[bs16.length - 1].prefix_tokens;

  // Honest X axis: log2 in Log–Log mode, true linear in Linear mode (zero Lie Factor)
  const xPos = (i: number) => {
    if (scale === 'log') {
      return padL + (i / (bs16.length - 1)) * plotW;
    }
    const tokens = bs16[i].prefix_tokens;
    return padL + ((tokens - minTokens) / (maxTokens - minTokens)) * plotW;
  };

  const yMinLog = Math.log10(40);
  const yMaxLog = Math.log10(8000);
  const yMaxLin = 6500;
  const yPos = (ms: number) => {
    if (scale === 'log') {
      const norm = (Math.log10(Math.max(40, ms)) - yMinLog) / (yMaxLog - yMinLog);
      return padT + plotH * (1 - norm);
    }
    const norm = Math.min(1, ms / yMaxLin);
    return padT + plotH * (1 - norm);
  };

  const yTicks = scale === 'log' ? [50, 100, 250, 500, 1000, 2500, 6000] : [0, 1500, 3000, 4500, 6000];

  const toPolyline = (rows: typeof bs16, key: 'cold_ttft_ms' | 'warm_p50_ms') =>
    rows.map((r, i) => `${xPos(i).toFixed(1)},${yPos(r[key]).toFixed(1)}`).join(' ');

  const fmtMs = (val: number, digits = 1) =>
    `${val.toLocaleString(numLocale, { minimumFractionDigits: digits, maximumFractionDigits: digits })} ${isRu ? 'мс' : 'ms'}`;

  // SVG geometry for Tab 2 (1-Token Drift Stacked Bar Chart)
  const driftMax = 1400;
  const driftY = (ms: number) => padT + plotH * (1 - Math.min(1, ms / driftMax));
  const coldBase = e1Data.drift_probe_4k[0].cold_baseline_ms;
  const warmBase = e1Data.drift_probe_4k[0].warm_baseline_ms;
  const vramGb = Math.round(e1Data.gpu_vram_mb / 1024);

  const narrative =
    tab === 'sweep'
      ? isRu
        ? `На ${activeRow16.prefix_tokens.toLocaleString(numLocale)} токенах тёплый APC (${fmtMs(activeRow16.warm_p50_ms)}) быстрее холодного prefill (${fmtMs(activeRow16.cold_ttft_ms)}) в ${activeRow16.speedup.toLocaleString(numLocale, { maximumFractionDigits: 1 })}×.`
        : `At ${activeRow16.prefix_tokens.toLocaleString(numLocale)} tokens, warm APC (${fmtMs(activeRow16.warm_p50_ms)}) beats cold prefill (${fmtMs(activeRow16.cold_ttft_ms)}) by ${activeRow16.speedup.toFixed(1)}×.`
      : isRu
        ? 'Сдвиг 1 токена в начале 4K-префикса (0%) возвращает задержку к холодной базе; чем правее правка, тем больше префикса успевает попасть в кэш.'
        : 'Mutating 1 token at the start of a 4K prefix (0%) resets latency to the cold baseline; moving the edit right recovers more cached prefix.';

  return (
    <FigureStage
      id="exp-e1"
      title={
        tab === 'sweep'
          ? isRu
            ? 'Во сколько раз тёплый APC ускоряет prefill на 1K–16K токенах?'
            : 'How much faster is warm APC than cold prefill across 1K–16K tokens?'
          : isRu
            ? 'Как позиция сдвига 1 токена в 4K-префиксе меняет TTFT?'
            : 'How does 1-token drift position in a 4K prefix change TTFT?'
      }
      tabs={
        <>
          <button
            type="button"
            onClick={() => setTab('sweep')}
            className={`cursor-pointer border-b-2 pb-2 font-sans text-xs font-medium transition ${
              tab === 'sweep'
                ? 'border-[var(--color-hit)] font-semibold text-[var(--text-primary)]'
                : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            {isRu ? 'Холодный vs Тёплый (1K–16K)' : 'Cold vs Warm (1K–16K)'}
          </button>
          <button
            type="button"
            onClick={() => setTab('drift')}
            className={`cursor-pointer border-b-2 pb-2 font-sans text-xs font-medium transition ${
              tab === 'drift'
                ? 'border-[var(--color-hit)] font-semibold text-[var(--text-primary)]'
                : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            {isRu ? 'Дрейф 1 токена (4K)' : '1-Token Drift (4K)'}
          </button>
        </>
      }
      narrative={narrative}
      caption={
        <>
          {isRu ? 'Рисунок 2.2' : 'Figure 2.2'} — {e1Data.gpu_name} ({vramGb} {isRu ? 'ГБ' : 'GB'}) · vLLM{' '}
          {e1Data.vllm_version} · {e1Data.model} · CUDA Graphs ({e1Data.timestamp_utc.slice(0, 10)})
        </>
      }
    >

        {tab === 'sweep' ? (
          <div className="mt-3.5">
            {/* Controls & Legend */}
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
              <div className="flex flex-wrap items-center gap-4">
                <span className="inline-flex items-center gap-1.5 text-[var(--text-primary)]">
                  <span className="h-2.5 w-2.5 rounded-full bg-[var(--color-write)]"></span>
                  {isRu ? 'Холодный prefill (bs=16)' : 'Cold Prefill (bs=16)'}
                </span>
                <span className="inline-flex items-center gap-1.5 text-[var(--text-primary)]">
                  <span className="h-2.5 w-2.5 rounded-full bg-[var(--color-hit)]"></span>
                  {isRu ? 'Тёплый APC p50 (bs=16)' : 'Warm APC p50 (bs=16)'}
                </span>
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-[var(--text-secondary)]">
                  <input
                    type="checkbox"
                    checked={showBs32}
                    onChange={(e) => setShowBs32(e.target.checked)}
                    className="accent-[var(--color-evict)]"
                  />
                  {isRu ? 'Наложение bs=32 (≈ совпадает на кратных 32)' : 'bs=32 overlay (overlaps on 32-aligned)'}
                </label>
              </div>

              <div className="inline-flex rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5 text-[10px]">
                <button
                  type="button"
                  onClick={() => setScale('log')}
                  className={`cursor-pointer rounded px-2 py-0.5 font-semibold ${
                    scale === 'log' ? 'bg-[var(--text-primary)] text-[var(--bg-page)]' : 'text-[var(--text-secondary)]'
                  }`}
                >
                  {isRu ? 'Лог–Лог' : 'Log–Log'}
                </button>
                <button
                  type="button"
                  onClick={() => setScale('linear')}
                  className={`cursor-pointer rounded px-2 py-0.5 font-semibold ${
                    scale === 'linear' ? 'bg-[var(--text-primary)] text-[var(--bg-page)]' : 'text-[var(--text-secondary)]'
                  }`}
                >
                  {isRu ? 'Линейная' : 'Linear'}
                </button>
              </div>
            </div>

            {/* Scientific SVG Coordinate Plot */}
            <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label={isRu ? 'График TTFT холодный против тёплого' : 'Cold vs Warm TTFT plot'}>
              {/* Y Gridlines & Labels */}
              {yTicks.map((tick) => {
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
                      x={padL - 10}
                      y={y + 3.5}
                      textAnchor="end"
                      fill="var(--text-muted)"
                      fontSize="10"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {tick >= 1000
                        ? `${(tick / 1000).toLocaleString(numLocale, { maximumFractionDigits: 1 })}${isRu ? 'с' : 's'}`
                        : `${tick}${isRu ? 'мс' : 'ms'}`}
                    </text>
                  </g>
                );
              })}

              {/* X Axis Labels */}
              {bs16.map((row, i) => (
                <text
                  key={row.prefix_tokens}
                  x={xPos(i)}
                  y={H - 14}
                  textAnchor="middle"
                  fill={selectedIdx === i ? 'var(--text-primary)' : 'var(--text-muted)'}
                  fontSize="11"
                  fontWeight={selectedIdx === i ? '700' : '500'}
                  fontFamily="JetBrains Mono, monospace"
                >
                  {PREFIX_LABELS[i]}
                </text>
              ))}

              {/* Vertical Selected Crosshair */}
              <line
                x1={xPos(selectedIdx)}
                y1={padT}
                x2={xPos(selectedIdx)}
                y2={H - padB}
                stroke="var(--text-muted)"
                strokeWidth="1"
                strokeDasharray="2 2"
                opacity="0.6"
              />

              {/* Optional bs=32 dashed overlays + open markers */}
              {showBs32 && (
                <>
                  <polyline
                    fill="none"
                    stroke="var(--color-evict)"
                    strokeWidth="1.6"
                    strokeDasharray="5 4"
                    opacity="0.85"
                    points={toPolyline(bs32, 'cold_ttft_ms')}
                  />
                  <polyline
                    fill="none"
                    stroke="var(--color-evict)"
                    strokeWidth="1.6"
                    strokeDasharray="5 4"
                    opacity="0.85"
                    points={toPolyline(bs32, 'warm_p50_ms')}
                  />
                  {bs32.map((r, i) => (
                    <g key={`bs32-${r.prefix_tokens}`}>
                      <circle cx={xPos(i)} cy={yPos(r.cold_ttft_ms)} r={6.5} fill="none" stroke="var(--color-evict)" strokeWidth="1.4" opacity="0.8" />
                      <circle cx={xPos(i)} cy={yPos(r.warm_p50_ms)} r={6.5} fill="none" stroke="var(--color-evict)" strokeWidth="1.4" opacity="0.8" />
                    </g>
                  ))}
                </>
              )}

              {/* Primary bs=16 Curves */}
              <polyline
                fill="none"
                stroke="var(--color-write)"
                strokeWidth="2.5"
                points={toPolyline(bs16, 'cold_ttft_ms')}
              />
              <polyline
                fill="none"
                stroke="var(--color-hit)"
                strokeWidth="2.5"
                points={toPolyline(bs16, 'warm_p50_ms')}
              />

              {/* Direct Speedup Gap Annotation at 16K */}
              <line
                x1={xPos(4) - 18}
                y1={yPos(bs16[4].cold_ttft_ms) + 6}
                x2={xPos(4) - 18}
                y2={yPos(bs16[4].warm_p50_ms) - 6}
                stroke="var(--color-hit)"
                strokeWidth="1.3"
                strokeDasharray="2 2"
              />
              <rect
                x={xPos(4) - 96}
                y={(yPos(bs16[4].cold_ttft_ms) + yPos(bs16[4].warm_p50_ms)) / 2 - 12}
                width="74"
                height="22"
                rx="4"
                fill="var(--color-hit-soft)"
                stroke="var(--color-hit)"
                strokeWidth="1"
              />
              <text
                x={xPos(4) - 59}
                y={(yPos(bs16[4].cold_ttft_ms) + yPos(bs16[4].warm_p50_ms)) / 2 + 3}
                textAnchor="middle"
                fill="var(--color-hit)"
                fontSize="10.5"
                fontWeight="700"
                fontFamily="JetBrains Mono, monospace"
              >
                {bs16[4].speedup.toLocaleString(numLocale, { maximumFractionDigits: 1 })}×
              </text>

              {/* Accessible Interactive Data Points */}
              {bs16.map((row, i) => (
                <g
                  key={row.prefix_tokens}
                  role="button"
                  tabIndex={0}
                  aria-label={`${PREFIX_LABELS[i]}: cold ${row.cold_ttft_ms}ms, warm ${row.warm_p50_ms}ms`}
                  className="cursor-pointer focus:outline-none"
                  onMouseEnter={() => setSelectedIdx(i)}
                  onFocus={() => setSelectedIdx(i)}
                  onClick={() => setSelectedIdx(i)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedIdx(i);
                    }
                  }}
                >
                  <circle cx={xPos(i)} cy={yPos(row.cold_ttft_ms)} r={18} fill="transparent" />
                  <circle cx={xPos(i)} cy={yPos(row.warm_p50_ms)} r={18} fill="transparent" />
                  <circle
                    cx={xPos(i)}
                    cy={yPos(row.cold_ttft_ms)}
                    r={selectedIdx === i ? 6 : 4.2}
                    fill="var(--color-write)"
                    stroke="var(--bg-surface)"
                    strokeWidth="1.8"
                  />
                  <circle
                    cx={xPos(i)}
                    cy={yPos(row.warm_p50_ms)}
                    r={selectedIdx === i ? 6 : 4.2}
                    fill="var(--color-hit)"
                    stroke="var(--bg-surface)"
                    strokeWidth="1.8"
                  />
                </g>
              ))}
            </svg>

            {/* Tabular Point Inspection Readout */}
            <div className="mt-2 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3 font-mono text-xs tabular-nums">
              <span className="font-bold text-[var(--text-primary)]">
                {activeRow16.prefix_tokens.toLocaleString(numLocale)} {isRu ? 'токенов' : 'tokens'}
              </span>
              <span>
                <span className="text-[var(--text-muted)]">{isRu ? 'Холодный (bs=16): ' : 'Cold (bs=16): '}</span>
                <span className="font-bold text-[var(--color-write)]">{fmtMs(activeRow16.cold_ttft_ms)}</span>
              </span>
              <span>
                <span className="text-[var(--text-muted)]">{isRu ? 'Тёплый p50 / p95: ' : 'Warm p50 / p95: '}</span>
                <span className="font-bold text-[var(--color-hit)]">
                  {fmtMs(activeRow16.warm_p50_ms)} / {fmtMs(activeRow16.warm_p95_ms)}
                </span>
              </span>
              <span>
                <span className="text-[var(--text-muted)]">{isRu ? 'Ускорение: ' : 'Speedup: '}</span>
                <span className="font-bold text-[var(--color-hit)]">
                  {activeRow16.speedup.toLocaleString(numLocale, { maximumFractionDigits: 1 })}×
                </span>
                {showBs32 && (
                  <span className="ml-1.5 text-[var(--text-muted)]">
                    (bs=32: {activeRow32.speedup.toLocaleString(numLocale, { maximumFractionDigits: 1 })}×)
                  </span>
                )}
              </span>
            </div>

            {showBs32 && tail16 && tail32 && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[var(--bg-subtle)]/70 px-4 py-2.5 font-mono text-xs text-[var(--text-secondary)] tabular-nums">
                <span>
                  {isRu ? 'Зонд невыровненного хвоста (4 127 ток, не кратно 16/32): ' : 'Unaligned tail probe (4,127 tok, non-multiple of 16/32): '}
                  <strong>bs=16</strong> → {tail16.expected_tail_loss_tokens} {isRu ? 'ток потерь' : 'tok lost'} ({fmtMs(tail16.warm_p50_ms)}) ·{' '}
                  <strong>bs=32</strong> → {tail32.expected_tail_loss_tokens} {isRu ? 'ток потерь' : 'tok lost'} ({fmtMs(tail32.warm_p50_ms)})
                </span>
                <span className="text-xs text-[var(--text-muted)]">
                  CUDA Graphs · N={e1Data.cold_runs} cold / N={e1Data.warm_runs} warm · suffix={e1Data.suffix_tokens}
                </span>
              </div>
            )}
          </div>
        ) : (
          <div className="mt-3.5">
            <div className="mb-2 flex flex-wrap items-center gap-4 font-mono text-[11px] text-[var(--text-secondary)]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-[var(--color-hit)]"></span>
                {isRu ? 'Тёплая база (суффикс 32 ток)' : 'Warm baseline (32-tok suffix)'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-[var(--color-drift)]"></span>
                {isRu ? 'Штраф пересчёта от дрейфа' : 'Drift recompute penalty'}
              </span>
            </div>

            <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label={isRu ? 'Столбчатая диаграмма дрейфа 1 токена' : '1-token drift bar chart'}>
              {/* Cold & Warm Reference Lines */}
              <line
                x1={padL}
                y1={driftY(coldBase)}
                x2={W - padR}
                y2={driftY(coldBase)}
                stroke="var(--color-drift)"
                strokeWidth="1.3"
                strokeDasharray="4 3"
              />
              <text
                x={W - padR}
                y={driftY(coldBase) - 6}
                textAnchor="end"
                fill="var(--color-drift)"
                fontSize="10"
                fontFamily="JetBrains Mono, monospace"
                fontWeight="600"
              >
                {isRu ? 'Холодная база: ' : 'Cold baseline: '}
                {fmtMs(coldBase)}
              </text>

              <line
                x1={padL}
                y1={driftY(warmBase)}
                x2={W - padR}
                y2={driftY(warmBase)}
                stroke="var(--color-hit)"
                strokeWidth="1.3"
                strokeDasharray="4 3"
              />
              <text
                x={W - padR}
                y={driftY(warmBase) - 5}
                textAnchor="end"
                fill="var(--color-hit)"
                fontSize="10"
                fontFamily="JetBrains Mono, monospace"
                fontWeight="600"
              >
                {isRu ? 'Тёплая база: ' : 'Warm baseline: '}
                {fmtMs(warmBase)}
              </text>

              {/* Baseline X-axis */}
              <line x1={padL} y1={H - padB} x2={W - padR} y2={H - padB} stroke="var(--border-subtle)" strokeWidth="1.2" />

              {/* Stacked Vertical Bars: Warm Base (Hit) + Drift Penalty (Coral) */}
              {e1Data.drift_probe_4k.map((pt, i) => {
                const slotW = plotW / e1Data.drift_probe_4k.length;
                const barW = Math.min(72, slotW * 0.52);
                const x = padL + i * slotW + (slotW - barW) / 2;
                const yTotal = driftY(pt.ttft_ms);
                const yWarm = driftY(Math.min(pt.ttft_ms, warmBase));
                const baseH = Math.max(2, H - padB - yWarm);
                const penaltyH = Math.max(0, yWarm - yTotal);

                return (
                  <g key={pt.offset_pct}>
                    <rect x={x} y={yWarm} width={barW} height={baseH} fill="var(--color-hit)" opacity="0.85" />
                    {penaltyH > 0 && (
                      <rect x={x} y={yTotal} width={barW} height={penaltyH} rx="3" fill="var(--color-drift)" opacity="0.88" />
                    )}
                    <text
                      x={x + barW / 2}
                      y={yTotal - 7}
                      textAnchor="middle"
                      fill="var(--text-primary)"
                      fontSize="10.5"
                      fontWeight="700"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {fmtMs(pt.ttft_ms, 0)}
                    </text>
                    <text
                      x={x + barW / 2}
                      y={H - 22}
                      textAnchor="middle"
                      fill="var(--text-primary)"
                      fontSize="10.5"
                      fontWeight="600"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      @{pt.offset_pct}%
                    </text>
                    <text
                      x={x + barW / 2}
                      y={H - 8}
                      textAnchor="middle"
                      fill="var(--text-muted)"
                      fontSize="9"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {isRu ? 'ток ' : 'tok '}
                      {pt.mutated_token_idx}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        )}
    </FigureStage>
  );
}
