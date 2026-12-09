import type { Locale } from '@/i18n';

export interface ScrubBookmark {
  value: number;
  label: string;
  tone?: 'neutral' | 'drift' | 'hit';
}

interface ScrubControlsProps {
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onStepPrev: () => void;
  onStepNext: () => void;
  unitLabel: string;
  bookmarks?: ScrubBookmark[];
  locale: Locale;
}

/**
 * MoE-Handbook-style Play / Step / Scrub timeline bar with keyboard navigation and drama bookmarks.
 */
export default function ScrubControls({
  value,
  min,
  max,
  onChange,
  isPlaying,
  onTogglePlay,
  onStepPrev,
  onStepNext,
  unitLabel,
  bookmarks = [],
  locale,
}: ScrubControlsProps) {
  const isRu = locale === 'ru';
  const span = Math.max(1, max - min);

  return (
    <div
      tabIndex={0}
      className="flex flex-col gap-2 focus-visible:outline-none"
      onKeyDown={(e) => {
        const isRangeInput = e.target instanceof HTMLInputElement && e.target.type === 'range';
        if (e.key === 'ArrowLeft') {
          if (isRangeInput) return;
          e.preventDefault();
          onStepPrev();
        } else if (e.key === 'ArrowRight') {
          if (isRangeInput) return;
          e.preventDefault();
          onStepNext();
        } else if (e.key === ' ') {
          e.preventDefault();
          onTogglePlay();
        }
      }}
    >
      <div className="flex items-center gap-2 sm:gap-3">
        {/* Circular Play/Pause + Prev/Next Buttons (>= 36px visual, 44px touch-friendly) */}
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? (isRu ? 'Пауза' : 'Pause') : isRu ? 'Воспроизвести' : 'Play'}
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] text-xs text-[var(--text-primary)] transition hover:border-[var(--color-hit)] hover:text-[var(--color-hit)] focus-visible:outline-2 focus-visible:outline-[var(--color-hit)]"
          >
            {isPlaying ? '❚❚' : '▶'}
          </button>
          <button
            type="button"
            onClick={onStepPrev}
            disabled={value <= min}
            aria-label={isRu ? 'Шаг назад' : 'Previous step'}
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm font-semibold text-[var(--text-primary)] transition hover:border-[var(--border-strong)] disabled:cursor-not-allowed disabled:opacity-35"
          >
            ‹
          </button>
          <button
            type="button"
            onClick={onStepNext}
            disabled={value >= max}
            aria-label={isRu ? 'Шаг вперёд' : 'Next step'}
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm font-semibold text-[var(--text-primary)] transition hover:border-[var(--border-strong)] disabled:cursor-not-allowed disabled:opacity-35"
          >
            ›
          </button>
        </div>

        {/* Scrubber Track + Bookmark Ticks */}
        <div className="relative flex flex-1 flex-col justify-center pt-1">
          <input
            type="range"
            min={min}
            max={max}
            step={1}
            value={value}
            onChange={(e) => onChange(Number(e.target.value))}
            aria-label={unitLabel}
            className="h-2 w-full cursor-pointer accent-[var(--color-hit)]"
          />
          {bookmarks.length > 0 && (
            <div className="relative mt-1 h-4 w-full select-none">
              {bookmarks.map((bm) => {
                const pct = ((bm.value - min) / span) * 100;
                const active = value === bm.value;
                const dotColor =
                  bm.tone === 'drift'
                    ? 'var(--color-drift)'
                    : bm.tone === 'hit'
                      ? 'var(--color-hit)'
                      : 'var(--text-muted)';
                return (
                  <button
                    key={bm.value}
                    type="button"
                    onClick={() => onChange(bm.value)}
                    style={{ left: `${pct}%` }}
                    className="group absolute top-0 -translate-x-1/2 cursor-pointer px-1 text-center font-mono text-[10px] leading-none transition"
                    title={bm.label}
                  >
                    <span
                      className="mx-auto mb-0.5 block h-1.5 w-1.5 rounded-full"
                      style={{
                        backgroundColor: active ? 'var(--text-primary)' : dotColor,
                        opacity: active ? 1 : 0.7,
                      }}
                    />
                    <span
                      className={`hidden sm:inline ${
                        active ? 'font-bold text-[var(--text-primary)]' : 'text-[var(--text-muted)] group-hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {bm.label}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Tabular Unit Readout */}
        <span className="shrink-0 font-mono text-xs font-semibold text-[var(--text-secondary)] tabular-nums">
          {unitLabel}
        </span>
      </div>
    </div>
  );
}
