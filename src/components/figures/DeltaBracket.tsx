interface DeltaBracketProps {
  x: number;
  y1: number;
  y2: number;
  label: string;
  side?: 'left' | 'right';
  tone?: 'hit' | 'write' | 'drift' | 'evict';
}

/**
 * Direct on-chart SVG delta bracket callout (e.g. "recompute faster by 359 ms" or "59.8× speedup").
 */
export default function DeltaBracket({
  x,
  y1,
  y2,
  label,
  side = 'right',
  tone = 'hit',
}: DeltaBracketProps) {
  const top = Math.min(y1, y2);
  const bottom = Math.max(y1, y2);
  const midY = (top + bottom) / 2;
  const dir = side === 'right' ? 1 : -1;
  const tick = 6 * dir;
  const color =
    tone === 'hit'
      ? 'var(--color-hit)'
      : tone === 'write'
        ? 'var(--color-write)'
        : tone === 'drift'
          ? 'var(--color-drift)'
          : 'var(--color-evict)';

  return (
    <g>
      <path
        d={`M ${x} ${top} L ${x + tick} ${top} L ${x + tick} ${bottom} L ${x} ${bottom}`}
        fill="none"
        stroke={color}
        strokeWidth="1.5"
      />
      <text
        x={x + tick + 6 * dir}
        y={midY + 4}
        textAnchor={side === 'right' ? 'start' : 'end'}
        fill={color}
        fontSize="11"
        fontWeight="700"
        fontFamily="JetBrains Mono, monospace"
      >
        {label}
      </text>
    </g>
  );
}
