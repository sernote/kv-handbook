import { useState } from 'react';
import { t, type Locale } from '@/i18n';

export type RoleTrack = 'all' | 'cto' | 'product' | 'infra';

interface Props {
  locale: Locale;
}

const TRACK_PARTS: Record<RoleTrack, number[]> = {
  all: [0, 1, 2, 3, 4, 5, 6, 7],
  cto: [0, 5, 7],
  product: [0, 5, 6, 7],
  infra: [0, 1, 2, 3, 4, 5, 6, 7],
};

export default function ReadingPathPicker({ locale }: Props) {
  const [selected, setSelected] = useState<RoleTrack>('all');
  const dict = t(locale);
  const isRu = locale === 'ru';

  const tracks: { id: RoleTrack; label: string; focus: string }[] = [
    {
      id: 'all',
      label: isRu ? 'Вся книга (0–7)' : 'Full Book (0–7)',
      focus: isRu
        ? 'Сквозное чтение от карты 5 плоскостей и KV-движков до агентов и экономики'
        : 'Complete vertical read from the 5 cache planes and GPU engines to agents and unit economics',
    },
    {
      id: 'cto',
      label: 'CTO / CAIO',
      focus: dict.paths.ctoFocus,
    },
    {
      id: 'product',
      label: isRu ? 'AI Product и агенты' : 'AI Product & Agents',
      focus: dict.paths.productFocus,
    },
    {
      id: 'infra',
      label: isRu ? 'ML и инфра' : 'ML & Infra',
      focus: dict.paths.infraFocus,
    },
  ];

  const current = tracks.find((tr) => tr.id === selected) ?? tracks[0];
  const activeParts = TRACK_PARTS[selected];

  function handleSelect(id: RoleTrack) {
    setSelected(id);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('handbook:role-track', { detail: id }));
    }
  }

  return (
    <div className="flex flex-col gap-3 border-t border-[var(--border-subtle)] pt-5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          {isRu ? 'Маршрут:' : 'Track:'}
        </span>
        {tracks.map((track) => {
          const active = selected === track.id;
          return (
            <button
              key={track.id}
              type="button"
              onClick={() => handleSelect(track.id)}
              className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition ${
                active
                  ? 'border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--bg-page)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {track.label}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--text-secondary)]">
        <span className="hidden xl:inline">{current.focus}</span>
        <div className="flex items-center gap-1">
          {activeParts.map((num) => (
            <a
              key={num}
              href={`#part-${num}`}
              className="rounded border border-[var(--color-hit)]/30 bg-[var(--color-hit-soft)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--color-hit)] transition hover:opacity-80"
            >
              {String(num).padStart(2, '0')}
            </a>
          ))}
        </div>
      </div>
    </div>
  );
}
