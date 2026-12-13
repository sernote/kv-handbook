import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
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
  unitLabel: string;
  bookmarks?: ScrubBookmark[];
  locale: Locale;
}

export function usePlayback(advance: () => void, delay = 2100) {
  const stageRef = useRef<HTMLElement>(null);
  const [playing, setPlaying] = useState(false);
  const step = useRef(advance);
  useEffect(() => {
    step.current = advance;
  });
  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => step.current(), delay);
    const pause = () => {
      if (document.hidden) setPlaying(false);
    };
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) setPlaying(false);
    });
    if (stageRef.current) observer.observe(stageRef.current);
    document.addEventListener('visibilitychange', pause);
    return () => {
      document.removeEventListener('visibilitychange', pause);
      window.clearInterval(timer);
      observer.disconnect();
    };
  }, [playing, delay]);
  return { stageRef, playing, pause: () => setPlaying(false), toggle: () => setPlaying((p) => !p) };
}

export default function ScrubControls({
  value,
  min,
  max,
  onChange,
  isPlaying,
  onTogglePlay,
  unitLabel,
  bookmarks = [],
  locale,
}: ScrubControlsProps) {
  const ru = locale === 'ru';
  const progress = (100 * (value - min)) / Math.max(1, max - min);
  return (
    <div className="scrubber">
      <div className="scrub-track">
        <div className="scrub-buttons">
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? (ru ? 'Пауза' : 'Pause') : ru ? 'Воспроизвести' : 'Play'}
          >
            {isPlaying ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />}
          </button>
          <button
            type="button"
            onClick={() => onChange(value - 1)}
            disabled={value <= min}
            aria-label={ru ? 'Шаг назад' : 'Previous step'}
          >
            <ChevronLeft size={18} />
          </button>
          <button
            type="button"
            onClick={() => onChange(value + 1)}
            disabled={value >= max}
            aria-label={ru ? 'Шаг вперёд' : 'Next step'}
          >
            <ChevronRight size={18} />
          </button>
        </div>
        <input
          type="range"
          min={min}
          max={max}
          value={value}
          step={1}
          style={{ backgroundSize: Number(progress.toFixed(2)) + '% 100%' }}
          aria-label={unitLabel}
          aria-valuetext={unitLabel}
          onChange={(e) => onChange(Number(e.target.value))}
        />
        <output aria-live={isPlaying ? 'off' : 'polite'}>{unitLabel}</output>
      </div>
      {bookmarks.length > 0 && (
        <div className="scrub-marks">
          {bookmarks.map(({ value: pos, label, tone }) => (
            <button
              key={label}
              type="button"
              data-tone={tone}
              aria-pressed={value === pos}
              onClick={() => onChange(pos)}
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
