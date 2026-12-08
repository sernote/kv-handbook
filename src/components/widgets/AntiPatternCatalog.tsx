import { useMemo, useState } from 'react';
import type { Locale } from '@/i18n';
import rulesEn from '@/data/synced/rules.en.json';
import rulesRu from '@/data/synced/rules.ru.json';

interface Props {
  locale: Locale;
}

type SevFilter = 'all' | 'high' | 'medium';

export default function AntiPatternCatalog({ locale }: Props) {
  const isRu = locale === 'ru';
  const rules = isRu ? rulesRu.rules : rulesEn.rules;
  const [query, setQuery] = useState('');
  const [sev, setSev] = useState<SevFilter>('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rules.filter((r) => {
      if (sev !== 'all' && r.default_severity !== sev) return false;
      if (!q) return true;
      return (
        r.id.toLowerCase().includes(q) ||
        r.summary.toLowerCase().includes(q) ||
        r.search.toLowerCase().includes(q) ||
        r.fix.toLowerCase().includes(q)
      );
    });
  }, [rules, query, sev]);

  return (
    <div className="wide-breakout my-8 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3.5">
        <div>
          <div className="font-mono text-xs font-bold tracking-wider uppercase text-[var(--color-drift)]">
            {isRu ? `Каталог антипаттернов · ${rules.length} правил` : `Anti-Pattern Catalog · ${rules.length} Rules`}
          </div>
          <div className="mt-0.5 font-editorial text-lg font-bold text-[var(--text-primary)]">
            AP-1 – AP-15 (sernote/audit-prompt-caching)
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={isRu ? 'Фильтр по критичности' : 'Severity filter'}>
          {(['all', 'high', 'medium'] as SevFilter[]).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={sev === s}
              onClick={() => setSev(s)}
              className={`cursor-pointer rounded-full border px-3 py-1 font-mono text-xs font-medium transition ${
                sev === s
                  ? 'border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--bg-page)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
              }`}
            >
              {s === 'all' ? (isRu ? 'Все' : 'All') : s}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-3.5">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={isRu ? 'Поиск по коду (AP-15), симптому или решению…' : 'Search by code (AP-15), signal, or fix…'}
          aria-label={isRu ? 'Поиск по каталогу AP-1–AP-15' : 'Search AP-1–AP-15 catalog'}
          className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 font-mono text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
        />
      </div>

      <div className="mt-4 divide-y divide-[var(--border-subtle)]">
        {filtered.map((rule) => (
          <div key={rule.id} className="py-3.5 text-xs">
            <div className="flex flex-wrap items-center gap-2 font-mono">
              <span className="font-bold text-[var(--text-primary)]">{rule.id}</span>
              <span
                className="rounded px-2 py-0.5 font-semibold uppercase"
                style={{
                  backgroundColor: rule.default_severity === 'high' ? 'var(--color-drift-soft)' : 'var(--color-write-soft)',
                  color: rule.default_severity === 'high' ? 'var(--color-drift)' : 'var(--color-write)',
                }}
              >
                {rule.default_severity}
              </span>
              <span className="text-[var(--text-muted)]">{rule.category}</span>
            </div>
            <p className="mt-1.5 text-sm font-semibold leading-snug text-[var(--text-primary)]">{rule.summary}</p>
            <div className="mt-2 grid gap-2 sm:grid-cols-2 text-[var(--text-secondary)] leading-relaxed">
              <div>
                <strong className="font-mono text-[var(--text-primary)]">{isRu ? 'Искать: ' : 'Signals: '}</strong>
                {rule.search}
              </div>
              <div>
                <strong className="font-mono text-[var(--color-hit)]">{isRu ? 'Решение: ' : 'Fix: '}</strong>
                {rule.fix}
              </div>
              <div>
                <strong className="font-mono text-[var(--color-drift)]">{isRu ? 'Избегать: ' : 'Avoid: '}</strong>
                {rule.avoid}
              </div>
              <div>
                <strong className="font-mono text-[var(--color-evict)]">{isRu ? 'Проверка: ' : 'Validation: '}</strong>
                {rule.validation}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
