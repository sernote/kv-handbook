import { useMemo, useState } from 'react';
import type { Locale } from '@/i18n';
import providersData from '@/data/providers.json';
import manifest from '@/data/synced/manifest.json';

interface Props {
  locale: Locale;
}

type PlaneFilter = 'all' | 'provider_prompt' | 'wrapper' | 'engine_kv';
type ModeFilter = 'all' | 'implicit' | 'explicit' | 'both';

export default function ProviderMatrixWidget({ locale }: Props) {
  const isRu = locale === 'ru';
  const [query, setQuery] = useState('');
  const [plane, setPlane] = useState<PlaneFilter>('all');
  const [mode, setMode] = useState<ModeFilter>('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return providersData.providers.filter((p) => {
      if (plane !== 'all' && p.plane !== plane) return false;
      if (mode !== 'all' && p.mode !== mode) return false;
      if (!q) return true;
      const notes = isRu ? p.notes_ru : p.notes_en;
      return (
        p.name.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q) ||
        notes.toLowerCase().includes(q)
      );
    });
  }, [query, plane, mode, isRu]);

  const modeLabel = (m: string) => {
    if (!isRu) return m;
    if (m === 'implicit') return 'авто';
    if (m === 'explicit') return 'явный';
    return 'оба';
  };

  const planeLabel = (pl: string) => {
    if (pl === 'provider_prompt') return isRu ? 'провайдер' : 'provider';
    if (pl === 'wrapper') return isRu ? 'обёртка / шлюз' : 'wrapper / gateway';
    return isRu ? 'движок KV' : 'engine KV';
  };

  return (
    <figure className="wide-breakout my-10">
      <div className="figure-canvas overflow-hidden rounded-xl border border-[var(--border-subtle)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3.5">
          <div>
            <div className="font-mono text-xs font-bold tracking-wider uppercase text-[var(--color-evict)]">
              {isRu ? 'Виджет № 4 · Рисунок 5.1' : 'Widget #4 · Figure 5.1'}
            </div>
            <div className="mt-0.5 font-editorial text-lg font-bold text-[var(--text-primary)]">
              {isRu
                ? `Живая матрица провайдеров, шлюзов и движков (${providersData.providers.length})`
                : `Live Provider, Wrapper & Engine Matrix (${providersData.providers.length})`}
            </div>
          </div>
          <span className="font-mono text-xs text-[var(--text-muted)]">
            {isRu ? `Синхронизировано: ${manifest.synced_at.slice(0, 10)}` : `Synced: ${manifest.synced_at.slice(0, 10)}`}
          </span>
        </div>

        {/* Filters */}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={isRu ? 'Поиск провайдера, поля или режима…' : 'Filter provider, field, or mode…'}
            aria-label={isRu ? 'Поиск по матрице провайдеров' : 'Search provider matrix'}
            className="min-w-[200px] flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 font-mono text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
          />

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={isRu ? 'Фильтр по слою' : 'Filter by plane'}>
            {(['all', 'provider_prompt', 'wrapper', 'engine_kv'] as PlaneFilter[]).map((pl) => (
              <button
                key={pl}
                type="button"
                aria-pressed={plane === pl}
                onClick={() => setPlane(pl)}
                className={`cursor-pointer rounded-full border px-3 py-1.5 font-mono text-xs font-medium transition ${
                  plane === pl
                    ? 'border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--bg-page)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {pl === 'all' ? (isRu ? 'Все слои' : 'All planes') : planeLabel(pl)}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={isRu ? 'Фильтр по режиму' : 'Filter by mode'}>
            {(['all', 'implicit', 'explicit', 'both'] as ModeFilter[]).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={mode === m}
                onClick={() => setMode(m)}
                className={`cursor-pointer rounded border px-2.5 py-1 font-mono text-xs font-medium transition ${
                  mode === m
                    ? 'border-[var(--color-hit)] bg-[var(--color-hit-soft)] text-[var(--color-hit)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                }`}
              >
                {m === 'all' ? (isRu ? 'Любой режим' : 'Any mode') : modeLabel(m)}
              </button>
            ))}
          </div>
        </div>

        {/* Scrollable Matrix Table */}
        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-y border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-left font-mono">
                <th className="px-3 py-2.5">{isRu ? 'Провайдер / движок' : 'Provider / Engine'}</th>
                <th className="px-3 py-2.5">{isRu ? 'Слой' : 'Plane'}</th>
                <th className="px-3 py-2.5">{isRu ? 'Режим' : 'Mode'}</th>
                <th className="px-3 py-2.5">{isRu ? 'Проверено' : 'Reviewed'}</th>
                <th className="px-3 py-2.5">{isRu ? 'Ключевые особенности' : 'Key Semantics'}</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((p) => (
                <tr key={p.id} className="border-b border-[var(--border-subtle)] align-top">
                  <td className="px-3 py-2.5 font-semibold text-[var(--text-primary)] whitespace-nowrap">
                    <a
                      href={p.official_doc_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline decoration-[var(--border-subtle)] underline-offset-2 hover:text-[var(--color-hit)]"
                    >
                      {p.name} ↗
                    </a>
                  </td>
                  <td className="px-3 py-2.5 font-mono text-[var(--text-secondary)] whitespace-nowrap">
                    {planeLabel(p.plane)}
                  </td>
                  <td className="px-3 py-2.5 font-mono whitespace-nowrap">
                    <span className="rounded bg-[var(--bg-subtle)] px-2 py-0.5 text-[var(--text-primary)]">
                      {modeLabel(p.mode)}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 font-mono text-[var(--text-muted)] whitespace-nowrap tabular-nums">
                    {p.last_reviewed}
                  </td>
                  <td className="px-3 py-2.5 leading-relaxed text-[var(--text-secondary)] min-w-[260px]">
                    {isRu ? p.notes_ru : p.notes_en}
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-3 py-6 text-center font-mono text-[var(--text-muted)]">
                    {isRu ? 'Ничего не найдено по текущему фильтру.' : 'No providers match the current filter.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <figcaption className="mt-2.5 font-mono text-xs leading-relaxed text-[var(--text-muted)]">
        {isRu
          ? `Рисунок 5.1 — Матрица из ${providersData.providers.length} провайдеров, обёрток и движков с проверкой SHA-256 по справочникам sernote/audit-prompt-caching.`
          : `Figure 5.1 — Live matrix of ${providersData.providers.length} providers, wrappers, and engines with SHA-256 provenance verified against sernote/audit-prompt-caching.`}
      </figcaption>
    </figure>
  );
}
