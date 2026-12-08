import { useState } from 'react';
import { t, type Locale } from '@/i18n';

export type RoleTrack = 'cto' | 'product' | 'infra';

interface Props {
  locale: Locale;
}

const TRACK_PARTS: Record<RoleTrack, number[]> = {
  cto: [0, 5, 7],
  product: [0, 5, 6, 7],
  infra: [0, 1, 2, 3, 4, 5, 6, 7],
};

export default function ReadingPathPicker({ locale }: Props) {
  const [selected, setSelected] = useState<RoleTrack>('infra');
  const dict = t(locale);

  const tracks: { id: RoleTrack; title: string; desc: string; focus: string; accent: string }[] = [
    {
      id: 'cto',
      title: dict.paths.ctoTitle,
      desc: dict.paths.ctoDesc,
      focus: dict.paths.ctoFocus,
      accent: 'var(--color-write)',
    },
    {
      id: 'product',
      title: dict.paths.productTitle,
      desc: dict.paths.productDesc,
      focus: dict.paths.productFocus,
      accent: 'var(--color-hit)',
    },
    {
      id: 'infra',
      title: dict.paths.infraTitle,
      desc: dict.paths.infraDesc,
      focus: dict.paths.infraFocus,
      accent: 'var(--color-evict)',
    },
  ];

  const activeParts = TRACK_PARTS[selected];

  function handleSelect(id: RoleTrack) {
    setSelected(id);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('handbook:role-track', { detail: id }));
    }
  }

  return (
    <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-xs">
      <div className="mb-4">
        <h2 className="text-xl font-bold tracking-tight text-[var(--text-primary)]">
          {dict.paths.heading}
        </h2>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">{dict.paths.subheading}</p>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        {tracks.map((track) => {
          const isActive = selected === track.id;
          return (
            <button
              key={track.id}
              type="button"
              onClick={() => handleSelect(track.id)}
              className={`cursor-pointer rounded-xl border p-4 text-left transition ${
                isActive
                  ? 'border-[var(--text-primary)] bg-[var(--bg-subtle)] shadow-xs'
                  : 'border-[var(--border-subtle)] bg-transparent hover:bg-[var(--bg-subtle)]/60'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-[var(--text-primary)]">{track.title}</span>
                <span
                  className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: track.accent }}
                />
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                {track.desc}
              </p>
              <p className="mt-3 text-xs font-medium text-[var(--text-primary)]">{track.focus}</p>
            </button>
          );
        })}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] pt-4 text-xs text-[var(--text-secondary)]">
        <span className="font-semibold text-[var(--text-primary)]">
          {dict.paths.recommendedBadge}:
        </span>
        {activeParts.map((num) => (
          <span
            key={num}
            className="rounded-full bg-[var(--color-hit-soft)] px-2.5 py-0.5 font-mono font-semibold text-[var(--color-hit)]"
          >
            {dict.ui.partPrefix} {num}
          </span>
        ))}
      </div>
    </section>
  );
}
