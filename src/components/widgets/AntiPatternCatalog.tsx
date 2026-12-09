import { useEffect, useMemo, useState } from 'react';
import type { Locale } from '@/i18n';
import rulesEn from '@/data/synced/rules.en.json';
import rulesRu from '@/data/synced/rules.ru.json';

interface Props {
  locale: Locale;
}

type SevFilter = 'all' | 'high' | 'medium';

const RU_CATEGORIES: Record<string, string> = {
  'prefix-stability': 'стабильность префикса',
  'tool-schema-stability': 'стабильность схем tools',
  'rendering-stability': 'стабильность рендера',
  'agent-tools': 'инструменты агента',
  'history-stability': 'стабильность истории',
  'framework-injection': 'вставки фреймворков',
  'routing-locality': 'роутинг и локальность',
  'cold-prefix-fanout': 'распыление по репликам',
  'cache-lifetime': 'срок жизни кэша (TTL)',
  'cache-isolation': 'изоляция кэша',
  'experiment-fragmentation': 'фрагментация A/B-тестов',
  'explicit-cache-policy': 'политика явного кэша',
  'continuity-state': 'состояние сессии',
  'engine-config-compatibility': 'совместимость конфига движка',
  'cache-identity-compatibility': 'совместимость хэшей',
  'effort-continuity': 'стабильность effort',
};

export default function AntiPatternCatalog({ locale }: Props) {
  const isRu = locale === 'ru';
  const rules = isRu ? rulesRu.rules : rulesEn.rules;
  const [query, setQuery] = useState('');
  const [sev, setSev] = useState<SevFilter>('all');

  useEffect(() => {
    const syncHash = () => {
      if (typeof window !== 'undefined' && /^#ap-/.test(window.location.hash)) {
        setQuery('');
        setSev('all');
      }
    };
    syncHash();
    window.addEventListener('hashchange', syncHash);
    return () => window.removeEventListener('hashchange', syncHash);
  }, []);

  const sevLabel = (s: string) => {
    if (!isRu) return s;
    if (s === 'high') return 'высокая';
    if (s === 'medium') return 'средняя';
    return s;
  };

  const catLabel = (cat: string) => {
    if (!isRu) return cat;
    return RU_CATEGORIES[cat] ?? cat;
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rules.filter((r) => {
      if (sev !== 'all' && r.default_severity !== sev) return false;
      if (!q) return true;
      return (
        r.id.toLowerCase().includes(q) ||
        r.summary.toLowerCase().includes(q) ||
        r.search.toLowerCase().includes(q) ||
        r.fix.toLowerCase().includes(q) ||
        catLabel(r.category).toLowerCase().includes(q)
      );
    });
  }, [rules, query, sev, isRu]);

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
              {s === 'all' ? (isRu ? 'Все' : 'All') : sevLabel(s)}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-3.5 flex flex-wrap items-center gap-3">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={isRu ? 'Поиск по коду (AP-15), симптому или решению…' : 'Search by code (AP-15), signal, or fix…'}
          aria-label={isRu ? 'Поиск по каталогу AP-1–AP-15' : 'Search AP-1–AP-15 catalog'}
          className="min-w-[200px] flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 font-mono text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
        />
        <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
          {isRu ? `Показано ${filtered.length} из ${rules.length}` : `Showing ${filtered.length} of ${rules.length}`}
        </span>
      </div>

      <div className="mt-4 divide-y divide-[var(--border-subtle)]">
        {filtered.length === 0 ? (
          <div className="py-8 text-center font-mono text-xs text-[var(--text-muted)]">
            <p className="m-0">{isRu ? 'По вашему запросу правил не найдено.' : 'No anti-patterns match your current filter.'}</p>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setSev('all');
              }}
              className="mt-3 cursor-pointer rounded-full border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1 font-mono text-xs text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
            >
              {isRu ? 'Сбросить фильтр' : 'Reset filters'}
            </button>
          </div>
        ) : (
          filtered.map((rule) => {
            const code = rule.id.slice(3).toLowerCase();
            const shortHref = isRu ? `/ru/ap/${code}/` : `/ap/${code}/`;
            return (
            <div key={rule.id} id={rule.id.toLowerCase()} className="py-3.5 text-xs transition-colors">
              <div className="flex flex-wrap items-center gap-2 font-mono">
                <a
                  href={`#${rule.id.toLowerCase()}`}
                  title={shortHref}
                  className="font-bold text-[var(--text-primary)] hover:text-[var(--color-evict)] hover:underline"
                >
                  {rule.id}
                </a>
                <span
                  className="rounded px-2 py-0.5 font-semibold uppercase"
                  style={{
                    backgroundColor: rule.default_severity === 'high' ? 'var(--color-drift-soft)' : 'var(--color-write-soft)',
                    color: rule.default_severity === 'high' ? 'var(--color-drift)' : 'var(--color-write)',
                  }}
                >
                  {sevLabel(rule.default_severity)}
                </span>
                <span className="text-[var(--text-muted)]">{catLabel(rule.category)}</span>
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
            );
          })
        )}
      </div>
    </div>
  );
}
