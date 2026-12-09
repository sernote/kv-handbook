import { useRef } from 'react';

export type CellState = 'baseline' | 'hit' | 'write' | 'tail' | 'mutation' | 'ghost';

export interface RibbonSegment {
  label: string;
  start: number;
  end: number; // inclusive
}

interface TokenRibbonProps {
  totalTokens: number;
  blockSize: number;
  xStart: number;
  xEnd: number;
  y: number;
  height: number;
  states: CellState[];
  rowLabel?: string;
  interactive?: boolean;
  onSelectToken?: (idx: number) => void;
}

/**
 * Computes exact X geometry for token index `idx` within `[xStart, xEnd]` with small inter-block gaps.
 */
export function getTokenCellGeom(
  idx: number,
  totalTokens: number,
  blockSize: number,
  xStart: number,
  xEnd: number,
) {
  const numGaps = Math.max(0, Math.ceil(totalTokens / blockSize) - 1);
  const blockGap = blockSize >= 16 ? 5 : 3;
  const totalWidth = xEnd - xStart;
  const usableW = totalWidth - numGaps * blockGap;
  const step = usableW / totalTokens;
  const blockIndex = Math.floor(idx / blockSize);
  const x = xStart + idx * step + blockIndex * blockGap;
  const w = Math.max(2.5, step - 1.4);
  return { x, w, cx: x + w / 2, step };
}

export function xToTokenIndex(
  svgX: number,
  totalTokens: number,
  xStart: number,
  xEnd: number,
): number {
  const norm = (svgX - xStart) / Math.max(1, xEnd - xStart);
  return Math.max(0, Math.min(totalTokens - 1, Math.floor(norm * totalTokens)));
}

/**
 * Reusable SVG token barcode row with pointer-capture scrubbing & grayscale-readable cell encoding:
 * - hit: filled emerald
 * - write: amber outline + soft fill
 * - tail: matched but unaligned (dashed emerald outline + subtle tint)
 * - mutation: solid rose (the ONLY red element on canvas)
 * - ghost: hollow outline (stroke: var(--border-strong), no fill) — cascade-missed tokens
 */
export default function TokenRibbon({
  totalTokens,
  blockSize,
  xStart,
  xEnd,
  y,
  height,
  states,
  rowLabel,
  interactive = false,
  onSelectToken,
}: TokenRibbonProps) {
  const overlayRef = useRef<SVGRectElement | null>(null);

  function handlePointer(e: React.PointerEvent<SVGRectElement>) {
    if (!interactive || !onSelectToken || !overlayRef.current) return;
    const svg = overlayRef.current.ownerSVGElement;
    if (!svg) return;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return;
    const svgPt = pt.matrixTransform(ctm.inverse());
    onSelectToken(xToTokenIndex(svgPt.x, totalTokens, xStart, xEnd));
  }

  return (
    <g>
      {rowLabel && (
        <text
          x={xStart - 10}
          y={y + height / 2 + 4}
          textAnchor="end"
          fill="var(--text-muted)"
          fontSize="11"
          fontFamily="JetBrains Mono, monospace"
          fontWeight="600"
        >
          {rowLabel}
        </text>
      )}

      {states.map((st, idx) => {
        const { x, w } = getTokenCellGeom(idx, totalTokens, blockSize, xStart, xEnd);

        let fill = 'var(--bg-subtle)';
        let stroke = 'var(--border-strong)';
        let strokeWidth = 1;
        let strokeDasharray: string | undefined;

        if (st === 'baseline') {
          fill = 'var(--border-subtle)';
          stroke = 'none';
          strokeWidth = 0;
        } else if (st === 'hit') {
          fill = 'var(--color-hit)';
          stroke = 'none';
          strokeWidth = 0;
        } else if (st === 'write') {
          fill = 'var(--color-write-soft)';
          stroke = 'var(--color-write)';
          strokeWidth = 1.2;
        } else if (st === 'tail') {
          fill = 'var(--color-hit-soft)';
          stroke = 'var(--color-hit)';
          strokeWidth = 1;
          strokeDasharray = '2 1.5';
        } else if (st === 'mutation') {
          fill = 'var(--color-drift)';
          stroke = 'var(--color-drift)';
          strokeWidth = 1.4;
        } else if (st === 'ghost') {
          fill = 'transparent';
          stroke = 'var(--border-strong)';
          strokeWidth = 1.1;
        }

        return (
          <rect
            key={idx}
            x={x}
            y={y}
            width={w}
            height={height}
            rx={1.5}
            fill={fill}
            stroke={stroke}
            strokeWidth={strokeWidth}
            strokeDasharray={strokeDasharray}
          />
        );
      })}

      {/* Full-width pointer-capture scrub overlay (touch-friendly >= 44px vertical band) */}
      {interactive && onSelectToken && (
        <rect
          ref={overlayRef}
          x={xStart - 4}
          y={y - 12}
          width={xEnd - xStart + 8}
          height={height + 24}
          fill="transparent"
          className="cursor-ew-resize"
          style={{ touchAction: 'none' }}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            handlePointer(e);
          }}
          onPointerMove={(e) => {
            if (e.buttons > 0 || e.pointerType === 'touch') {
              handlePointer(e);
            }
          }}
        />
      )}
    </g>
  );
}
