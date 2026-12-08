import { useState } from 'react';
import type { Locale } from '@/i18n';
import e1Data from '@/data/benchmarks/e1-vllm-apc.json';

interface Props {
  locale: Locale;
}

type TabMode = 'sweep' | 'drift';
type ScaleMode = 'log' | 'linear';

const PREFIX_LABELS = ['1K', '2K', '4K', '8K', '16K'];

export default function BenchmarkE1Chart({ locale }: Props) {
  const isRu = locale === 'ru';
  const [tab, setTab] = useState<TabMode>('sweep');
  const [scale, setScale] = useState<ScaleMode>('log');
  const [showBs32, setShowBs32] = useState(true);
  const [selectedIdx, setSelectedIdx] = useState(4); // default 16K

  const bs16 = e1Data.block_sweep.filter((r) => r.block_size === 16);
  const bs32 = e1Data.block_sweep.filter((r) => r.block_size === 32);
  const activeRow16 = bs16[selectedIdx] ?? bs16[bs16.length - 1];
  const activeRow32 = bs32[selectedIdx] ?? bs32[bs32.length - 1];

  // SVG plot geometry for Tab 1
  const W = 720;
  const H = 300;
  const padL = 64;
  const padR = 32;
  const padT = 26;
  const padB = 42;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const xPos = (i: number) => padL + (i / (bs16.length - 1)) * plotW;

  const yMinLog = Math.log10(40);
  const yMaxLog = Math.log10(8000);
  const yPos = (ms: number) => {
    if (scale === 'log') {
      const norm = (Math.log10(Math.max(40, ms)) - yMinLog) / (yMaxLog - yMinLog);
      return padT + plotH * (1 - norm);
    }
    const norm = Math.min(1, ms / 6200);
    return padT + plotH * (1 - norm);
  };

  const yTicks = scale === 'log' ? [50, 100, 250, 500, 1000, 2500, 6000] : [0, 1500, 3000, 4500, 6000];

  const toPolyline = (rows: typeof bs16, key: 'cold_ttft_ms' | 'warm_p50_ms') =>
    rows.map((r, i) => `${xPos(i).toFixed(1)},${yPos(r[key]).toFixed(1)}`).join(' ');

  // SVG geometry for Tab 2 (1-Token Drift Bar Chart)
  const driftMax = 1350;
  const driftY = (ms: number) => padT + plotH * (1 - Math.min(1, ms / driftMax));
  const coldBase = e1Data.drift_probe_4k[0].cold_baseline_ms;
  const warmBase = e1Data.drift_probe_4k[0].warm_baseline_ms;

  return (
    <figure className="wide-breakout my-10">
      <div className="figure-canvas overflow-hidden rounded-xl border border-[var(--border-subtle)] p-5">
        {/* Header & Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3.5">
          <div>
            <div className="font-mono text-[10px] font-bold tracking-widest uppercase text-[var(--color-evict)]">
              {isRu ? 'Эксперимент E1 · Figure 2.2' : 'Experiment E1 · Figure 2.2'}
            </div>
            <div className="mt-0.5 font-editorial text-lg font-bold text-[var(--text-primary)]">
              {tab === 'sweep'
                ? isRu
                  ? 'Масштабирование TTFT: холодный prefill против тёплого APC (1K–16K)'
                  : 'TTFT Scaling: Cold Prefill vs Warm APC (1K–16K Tokens)'
                : isRu
                  ? 'Дрейф 1 токена в прогретом 4K-префиксе (block_size = 16)'
                  : '1-Token Mid-Prefix Drift Penalty at 4K Tokens (block_size = 16)'}
            </div>
          </div>

          <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5 font-mono text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => setTab('sweep')}
              className={`cursor-pointer rounded-md px-2.5 py-1 transition ${
                tab === 'sweep'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              {isRu ? 'Холодный vs Тёплый' : 'Cold vs Warm'}
            </button>
            <button
              type="button"
              onClick={() => setTab('drift')}
              className={`cursor-pointer rounded-md px-2.5 py-1 transition ${
                tab === 'drift'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              {isRu ? 'Дрейф 1 токена (4K)' : '1-Token Drift (4K)'}
            </button>
          </div>
        </div>

        {tab === 'sweep' ? (
          <div className="mt-3.5">
            {/* Controls & Legend */}
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
              <div className="flex flex-wrap items-center gap-4">
                <span className="inline-flex items-center gap-1.5 text-[var(--text-primary)]">
                  <span className="h-2.5 w-2.5 rounded-full bg-[var(--color-write)]"></span>
                  Cold Prefill (bs=16)
                </span>
                <span className="inline-flex items-center gap-1.5 text-[var(--text-primary)]">
                  <span className="h-2.5 w-2.5 rounded-full bg-[var(--color-hit)]"></span>
                  Warm APC p50 (bs=16)
                </span>
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-[var(--text-secondary)]">
                  <input
                    type="checkbox"
                    checked={showBs32}
                    onChange={(e) => setShowBs32(e.target.checked)}
                    className="accent-[var(--color-evict)]"
                  />
                  bs=32 overlay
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
                  Log Y
                </button>
                <button
                  type="button"
                  onClick={() => setScale('linear')}
                  className={`cursor-pointer rounded px-2 py-0.5 font-semibold ${
                    scale === 'linear' ? 'bg-[var(--text-primary)] text-[var(--bg-page)]' : 'text-[var(--text-secondary)]'
                  }`}
                >
                  Linear Y
                </button>
              </div>
            </div>

            {/* Scientific SVG Coordinate Plot */}
            <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Cold vs Warm TTFT plot">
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
                      {tick >= 1000 ? `${(tick / 1000).toFixed(tick % 1000 === 0 ? 0 : 1)}s` : `${tick}ms`}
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

              {/* Optional bs=32 dashed overlays */}
              {showBs32 && (
                <>
                  <polyline
                    fill="none"
                    stroke="var(--color-write)"
                    strokeWidth="1.4"
                    strokeDasharray="4 4"
                    opacity="0.6"
                    points={toPolyline(bs32, 'cold_ttft_ms')}
                  />
                  <polyline
                    fill="none"
                    stroke="var(--color-hit)"
                    strokeWidth="1.4"
                    strokeDasharray="4 4"
                    opacity="0.6"
                    points={toPolyline(bs32, 'warm_p50_ms')}
                  />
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
                {bs16[4].speedup}×
              </text>

              {/* Interactive Data Points */}
              {bs16.map((row, i) => (
                <g
                  key={row.prefix_tokens}
                  className="cursor-pointer"
                  onMouseEnter={() => setSelectedIdx(i)}
                  onClick={() => setSelectedIdx(i)}
                >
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
                {activeRow16.prefix_tokens.toLocaleString('en-US')} tokens
              </span>
              <span>
                <span className="text-[var(--text-muted)]">Cold (bs=16): </span>
                <span className="font-bold text-[var(--color-write)]">{activeRow16.cold_ttft_ms.toFixed(1)} ms</span>
              </span>
              <span>
                <span className="text-[var(--text-muted)]">Warm p50: </span>
                <span className="font-bold text-[var(--color-hit)]">{activeRow16.warm_p50_ms.toFixed(1)} ms</span>
              </span>
              <span>
                <span className="text-[var(--text-muted)]">Speedup: </span>
                <span className="font-bold text-[var(--color-hit)]">{activeRow16.speedup}×</span>
                {showBs32 && (
                  <span className="ml-1.5 text-[var(--text-muted)]">(bs=32: {activeRow32.speedup}×)</span>
                )}
              </span>
            </div>
          </div>
        ) : (
          <div className="mt-3.5">
            <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="1-token drift bar chart">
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
                Cold baseline: {coldBase.toFixed(1)} ms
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
                Warm baseline: {warmBase.toFixed(1)} ms
              </text>

              {/* Baseline X-axis */}
              <line x1={padL} y1={H - padB} x2={W - padR} y2={H - padB} stroke="var(--border-subtle)" strokeWidth="1.2" />

              {/* Vertical Bars */}
              {e1Data.drift_probe_4k.map((pt, i) => {
                const slotW = plotW / e1Data.drift_probe_4k.length;
                const barW = Math.min(72, slotW * 0.52);
                const x = padL + i * slotW + (slotW - barW) / 2;
                const y = driftY(pt.ttft_ms);
                const barH = Math.max(4, H - padB - y);
                const fill =
                  pt.offset_pct <= 25
                    ? 'var(--color-drift)'
                    : pt.offset_pct <= 75
                      ? 'var(--color-write)'
                      : 'var(--color-hit)';

                return (
                  <g key={pt.offset_pct}>
                    <rect x={x} y={y} width={barW} height={barH} rx="4" fill={fill} opacity="0.88" />
                    <text
                      x={x + barW / 2}
                      y={y - 7}
                      textAnchor="middle"
                      fill="var(--text-primary)"
                      fontSize="10.5"
                      fontWeight="700"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {pt.ttft_ms.toFixed(0)} ms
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
                      tok {pt.mutated_token_idx}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        )}
      </div>

      <figcaption className="mt-2.5 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-[var(--text-muted)]">
        <span>
          {isRu ? 'Рисунок 2.2' : 'Figure 2.2'} — {e1Data.gpu_name} ({Math.round(e1Data.gpu_vram_mb / 1024)} GB) · vLLM{' '}
          {e1Data.vllm_version} · {e1Data.model}
        </span>
        <span>{e1Data.timestamp_utc.slice(0, 10)} · notebooks/e1_vllm_apc_block_sweep.py</span>
      </figcaption>
    </figure>
  );
}
