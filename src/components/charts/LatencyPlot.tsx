import type { PointerEvent } from 'react';
import { usePlotWidth } from '@/components/figures/FigureStage';
import type { Locale } from '@/i18n';

export interface Trace {
  name: string;
  values: number[];
  color: 'orange' | 'blue' | 'neutral' | 'purple';
  dashed?: boolean;
  overlay?: boolean;
}

interface Props {
  locale: Locale;
  description: string;
  steps: number[]; // K tokens
  current: number;
  onSelect: (index: number) => void;
  traces: Trace[];
  mode?: 'log' | 'linear';
  xTicks: number[];
  yTicks: number[]; // milliseconds
  crossover?: number; // K tokens
}

/** Equal X positions across series, with a nearest-sample cursor. No interpolation of measurements. */
export default function LatencyPlot({
  locale,
  description,
  steps,
  traces,
  current,
  onSelect,
  mode = 'linear',
  xTicks,
  yTicks,
  crossover,
}: Props) {
  const ru = locale === 'ru';
  const [ref, width] = usePlotWidth();
  const unit = ru ? 'мс' : 'ms';
  const log = mode === 'log';
  const left = 54;
  const right = width - 20;
  const top = 17;
  const bottom = width < 450 ? 189 : 220;
  const height = bottom + 36;
  const n = (v: number) => (log ? Math.log(v) : v);
  const x = (v: number) =>
    left + ((right - left) * (n(v) - n(steps[0]))) / (n(steps[steps.length - 1]) - n(steps[0]));
  const yMin = n(log ? Math.min(40, yTicks[0]) : yTicks[0]);
  const yMax = n(yTicks[yTicks.length - 1]);
  const y = (v: number) => bottom - ((bottom - top) * (n(v) - yMin)) / (yMax - yMin);
  const xValue = x(steps[current]);
  const ticks = xTicks.filter(
    (v, idx) => !idx || idx === xTicks.length - 1 || (x(v) - x(xTicks[idx - 1]) > 32 && right - x(v) > 38),
  );
  const seconds = !log && yTicks.at(-1)! > 7500;
  const fmt = (v: number) => (seconds ? v / 1000 : v).toLocaleString(locale, { maximumFractionDigits: 2 });
  const cross =
    crossover !== undefined && crossover > steps[0] && crossover < steps[steps.length - 1] ? x(crossover) : null;
  function point(e: PointerEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const at = ((e.clientX - rect.left) * width) / rect.width;
    const index = steps.reduce(
      (best, k, i) => (Math.abs(at - x(k)) < Math.abs(at - x(steps[best])) ? i : best),
      0,
    );
    if (current !== index) onSelect(index);
  }

  return (
    <div className="latency-plot" ref={ref}>
      <div className="plot-units">
        <span>
          {ru ? 'Время' : 'Time'}, {seconds ? (ru ? 'с' : 's') : unit}
        </span>
        <span>{ru ? 'Длина префикса' : 'Prefix length'} · 1K = 1 024</span>
      </div>
      <svg
        width="100%"
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={description}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          point(e);
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) point(e);
        }}
      >
        {yTicks.map((v) => (
          <g key={v}>
            <line x1={left} x2={right} y1={y(v)} y2={y(v)} stroke="var(--border-subtle)" />
            <text x={left - 10} y={y(v) + 4} textAnchor="end">
              {fmt(v)}
            </text>
          </g>
        ))}
        {ticks.map((k) => (
          <text key={k} x={x(k)} y={bottom + 23} textAnchor="middle">
            {k}K
          </text>
        ))}
        {cross !== null && (
          <g>
            <line x1={cross} x2={cross} y1={top} y2={bottom} stroke="var(--color-evict)" strokeDasharray="4 4" />
            <text
              x={cross}
              y={top + 14}
              dx={cross > right - 71 ? -6 : 6}
              textAnchor={cross > right - 71 ? 'end' : 'start'}
              className="plot-callout"
            >
              ≈{crossover?.toLocaleString(locale, { maximumFractionDigits: 1 })}K
            </text>
          </g>
        )}
        <line x1={xValue} x2={xValue} y1={top} y2={bottom} stroke="var(--text-muted)" strokeDasharray="2 3" />
        {traces.map((trace) => (
          <g key={trace.name} stroke={`var(--${trace.color})`} fill="none">
            <polyline
              points={trace.values.map((v, i) => `${x(steps[i])},${y(v)}`).join(' ')}
              strokeWidth={trace.overlay ? 1.6 : 2.5}
              strokeDasharray={trace.dashed ? '6 4' : undefined}
              strokeLinejoin="round"
            />
            {trace.values.map((v, i) => {
              if (i !== current && (steps.length > 12 || (width < 450 && !log && trace.overlay))) return null;
              const rad = (i === current ? 5 : 3.5) + (trace.overlay ? 2.5 : 0);
              return (
                <circle
                  key={i}
                  cx={x(steps[i])}
                  cy={y(v)}
                  r={rad}
                  fill={trace.overlay ? 'none' : 'var(--bg-surface)'}
                  strokeWidth={trace.overlay ? 1.3 : 2.2}
                />
              );
            })}
          </g>
        ))}
      </svg>
    </div>
  );
}
