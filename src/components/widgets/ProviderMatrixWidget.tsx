import { useMemo, useState } from 'react';
import type { Locale } from '@/i18n';
import providersData from '@/data/providers.json';
import manifest from '@/data/synced/manifest.json';

interface Props {
  locale: Locale;
}

type PlaneFilter = 'all' | 'provider_prompt' | 'wrapper' | 'engine_kv';
type ModeFilter = 'all' | 'implicit' | 'explicit' | 'both';

const CORE_IDS = new Set(['openai', 'anthropic', 'gemini', 'deepseek', 'vllm', 'sglang']);

export default function ProviderMatrixWidget({ locale }: Props) {
  const isRu = locale === 'ru';
  const [query, setQuery] = useState('');
  const [plane, setPlane] = useState<PlaneFilter>('all');
  const [mode, setMode] = useState<ModeFilter>('all');
  const [expanded, setExpanded] = useState(false);

  const modeLabel = (m: string) => {
    if (m === 'engine') return isRu ? 'движок' : 'engine';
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

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return providersData.providers.filter((p) => {
      if (plane !== 'all' && p.plane !== plane) return false;
      if (mode === 'implicit' && p.mode !== 'implicit' && p.mode !== 'both') return false;
      if (mode === 'explicit' && p.mode !== 'explicit' && p.mode !== 'both') return false;
      if (mode === 'both' && p.mode !== 'both') return false;
      if (!q) return true;
      const notes = isRu ? p.notes_ru : p.notes_en;
      return (
        p.name.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q) ||
        p.mode.toLowerCase().includes(q) ||
        p.plane.toLowerCase().includes(q) ||
        modeLabel(p.mode).toLowerCase().includes(q) ||
        planeLabel(p.plane).toLowerCase().includes(q) ||
        notes.toLowerCase().includes(q)
      );
    });
  }, [query, plane, mode, isRu]);

  const hasActiveFilter = query.trim() !== '' || plane !== 'all' || mode !== 'all';
  const isCollapsed = !expanded && !hasActiveFilter;
  const visibleRows = isCollapsed ? filtered.filter((p) => CORE_IDS.has(p.id)) : filtered;

  return (
    <figure id="sim-providers" className="wide-breakout my-10">
      <div className="figure-canvas overflow-hidden rounded-xl border border-[var(--border-subtle)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3.5">
          <div>
            <div className="font-mono text-xs font-bold tracking-wider uppercase text-[var(--color-evict)]">
              {isRu ? 'Виджет № 4 · Рисунок 5.1' : 'Widget #4 · Figure 5.1'}
            </div>
            <div className="mt-0.5 font-editorial text-lg font-bold text-[var(--text-primary)]">
              {isRu
                ? `Версионированная матрица провайдеров, шлюзов и движков (${providersData.providers.length})`
                : `Versioned Provider, Wrapper & Engine Matrix (${providersData.providers.length})`}
            </div>
          </div>
          <span className="font-mono text-xs text-[var(--text-muted)]">
            {isRu ? `Снимок от: ${manifest.synced_at.slice(0, 10)}` : `Snapshot: ${manifest.synced_at.slice(0, 10)}`}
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
                className={`cursor-pointer rounded-full border px-3 py-1.5 font-mono text-xs font-medium transition ${
                  mode === m
                    ? 'border-[var(--color-evict)] bg-[var(--color-evict-soft)] text-[var(--color-evict)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {m === 'all' ? (isRu ? 'Все режимы' : 'All modes') : modeLabel(m)}
              </button>
            ))}
          </div>
        </div>

        {/* Table */}
        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border-strong)] font-mono text-[var(--text-muted)]">
                <th className="py-2 pr-3 font-semibold">{isRu ? 'Провайдер / инструмент' : 'Provider / Surface'}</th>
                <th className="hidden py-2 px-2 font-semibold md:table-cell">{isRu ? 'Слой' : 'Plane'}</th>
                <th className="hidden py-2 px-2 font-semibold md:table-cell">{isRu ? 'Режим' : 'Mode'}</th>
                <th className="py-2 px-2 font-semibold">{isRu ? 'Ключевые контракты и ограничения' : 'Key Contracts & Caveats'}</th>
                <th className="py-2 pl-2 font-semibold whitespace-nowrap">{isRu ? 'Проверено' : 'Reviewed'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {visibleRows.map((p) => (
                <tr key={p.id} className="align-top hover:bg-[var(--bg-subtle)]/50">
                  <td className="py-2.5 pr-3">
                    <a
                      href={p.official_doc_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-[var(--text-primary)] underline decoration-[var(--border-strong)] underline-offset-2 hover:text-[var(--color-evict)]"
                    >
                      {p.name}
                    </a>
                    <div className="mt-1 flex flex-wrap gap-1 md:hidden">
                      <span className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-xs text-[var(--text-secondary)]">
                        {planeLabel(p.plane)}
                      </span>
                      <span
                        className="rounded px-1.5 py-0.5 font-mono text-xs font-medium"
                        style={{
                          backgroundColor:
                            p.mode === 'explicit'
                              ? 'var(--color-write-soft)'
                              : p.mode === 'implicit'
                                ? 'var(--color-hit-soft)'
                                : 'var(--color-evict-soft)',
                          color:
                            p.mode === 'explicit'
                              ? 'var(--color-write)'
                              : p.mode === 'implicit'
                                ? 'var(--color-hit)'
                                : 'var(--color-evict)',
                        }}
                      >
                        {modeLabel(p.mode)}
                      </span>
                    </div>
                  </td>
                  <td className="hidden py-2.5 px-2 font-mono text-[var(--text-secondary)] whitespace-nowrap md:table-cell">
                    {planeLabel(p.plane)}
                  </td>
                  <td className="hidden py-2.5 px-2 font-mono whitespace-nowrap md:table-cell">
                    <span
                      className="rounded px-2 py-0.5 font-medium"
                      style={{
                        backgroundColor:
                          p.mode === 'explicit'
                            ? 'var(--color-write-soft)'
                            : p.mode === 'implicit'
                              ? 'var(--color-hit-soft)'
                              : 'var(--color-evict-soft)',
                        color:
                          p.mode === 'explicit'
                            ? 'var(--color-write)'
                            : p.mode === 'implicit'
                              ? 'var(--color-hit)'
                              : 'var(--color-evict)',
                      }}
                    >
                      {modeLabel(p.mode)}
                    </span>
                  </td>
                  <td className="py-2.5 px-2 text-[var(--text-secondary)] leading-relaxed min-w-[220px]">
                    {isRu ? p.notes_ru : p.notes_en}
                  </td>
                  <td className="py-2.5 pl-2 font-mono text-[var(--text-muted)] whitespace-nowrap tabular-nums">
                    {p.last_reviewed}
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-6 text-center font-mono text-[var(--text-muted)]">
                    {isRu ? 'Нет совпадений по текущему фильтру.' : 'No providers match the current filter.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {!hasActiveFilter && filtered.length > CORE_IDS.size && (
          <div className="mt-3 flex justify-center">
            <button
              type="button"
              onClick={() => setExpanded((e) => !e)}
              className="w-full cursor-pointer rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2 font-mono text-xs font-semibold text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
            >
              {expanded
                ? isRu
                  ? `Свернуть до ${CORE_IDS.size} основных ▴`
                  : `Collapse to top ${CORE_IDS.size} ▴`
                : isRu
                  ? `Показать все ${providersData.providers.length} провайдеров и движков ▾`
                  : `Show all ${providersData.providers.length} providers & engines ▾`}
            </button>
          </div>
        )}

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3 font-mono text-xs text-[var(--text-muted)]">
          <span>
            {isCollapsed
              ? isRu
                ? `Показано ${visibleRows.length} из ${providersData.providers.length} (основные)`
                : `Showing ${visibleRows.length} of ${providersData.providers.length} (core)`
              : isRu
                ? `Показано ${filtered.length} из ${providersData.providers.length}`
                : `Showing ${filtered.length} of ${providersData.providers.length}`}
          </span>
          <span>
            {isRu
              ? 'Сверяйте дату проверки в каждой строке с актуальными доками вендора'
              : 'Verify each row’s last_reviewed date against official vendor docs'}
          </span>
        </div>
      </div>
    </figure>
  );
}
