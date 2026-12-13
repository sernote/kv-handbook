import { useEffect, useState } from 'react';
import { Check, ChevronDown, CircleAlert, Search, X, ArrowUpRight } from 'lucide-react';
import { CatalogSearch, NoMatches } from './CatalogTools';
import FigureStage, { Choices } from '@/components/figures/FigureStage';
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
  const ru = locale === 'ru';
  const rules = ru ? rulesRu.rules : rulesEn.rules;
  const [query, setQuery] = useState('');
  const [sev, setSev] = useState<SevFilter>('all');
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    let pending = 0;
    function reveal(id: string) {
      if (!/^#ap-\d+b?$/.test(id)) return;
      setQuery('');
      setSev('all');
      cancelAnimationFrame(pending);
      pending = requestAnimationFrame(() => {
        const rule = document.getElementById(id.slice(1));
        if (rule instanceof HTMLDetailsElement) {
          rule.open = true;
          // Let the browser finish opening the details and restoring focus from the menu.
          pending = requestAnimationFrame(() => {
            rule.querySelector('summary')?.focus({ preventScroll: true });
            rule.scrollIntoView({ block: 'start', behavior: 'instant' });
          });
        }
      });
    }
    function sync() {
      reveal(location.hash);
    }
    // Reopening a permalink with the same hash doesn't fire hashchange.
    function follow(event: MouseEvent) {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const a = event.target instanceof Element && event.target.closest('a');
      if (a && a.pathname === location.pathname && a.hash === location.hash) reveal(a.hash);
    }
    sync();
    window.addEventListener('hashchange', sync);
    document.addEventListener('click', follow);
    return () => {
      window.removeEventListener('hashchange', sync);
      document.removeEventListener('click', follow);
      cancelAnimationFrame(pending);
    };
  }, []);
  const category = (k: string) => (ru ? (RU_CATEGORIES[k] ?? k) : k.replaceAll('-', ' '));
  const high = ru ? 'Высокая' : 'High';
  const medium = ru ? 'Средняя' : 'Medium';
  const q = query.toLowerCase().trim();
  const visible = rules.filter(
    (r) =>
      (sev === 'all' || r.default_severity === sev) &&
      [r.id, r.summary, r.search, r.fix, r.avoid, r.validation, category(r.category)]
        .join(' ')
        .toLowerCase()
        .includes(q),
  );
  return (
    <FigureStage
      locale={locale}
      id="tool-antipatterns"
      label={ru ? 'Антипаттерны' : 'Anti-patterns'}
      title={ru ? 'Как найти причину и проверить исправление?' : 'How can you find the cause and verify a fix?'}
      settingsToggle={<span className="fig-label">AP-1 — AP-15</span>}
    >
      <CatalogSearch
        locale={locale}
        query={query}
        onInput={setQuery}
        count={visible.length}
        total={rules.length}
        hint={ru ? 'Код AP, симптом или решение' : 'AP code, symptom or fix'}
      />
      <div className="directory-tools">
        <Choices<SevFilter>
          label={ru ? 'Критичность' : 'Severity'}
          value={sev}
          items={[
            ['all', ru ? 'Все' : 'All'],
            ['high', high],
            ['medium', medium],
          ]}
          onSelect={setSev}
        />
        <button type="button" aria-pressed={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? (ru ? 'Свернуть все' : 'Collapse all') : ru ? 'Раскрыть все' : 'Expand all'}
        </button>
      </div>
      {!visible.length && (
        <NoMatches
          locale={locale}
          reset={() => {
            setQuery('');
            setSev('all');
          }}
        />
      )}
      {visible.map((rule) => {
        const id = rule.id.toLowerCase();
        const link = (ru ? '/ru/ap/' : '/ap/') + id.slice(3) + '/';
        const fields = [
          [Search, ru ? 'Где искать' : 'Look for', rule.search],
          [Check, ru ? 'Как исправить' : 'Fix', rule.fix],
          [X, ru ? 'Чего избегать' : 'Avoid', rule.avoid],
          [CircleAlert, ru ? 'Как проверить' : 'Verify', rule.validation],
        ] as const;
        return (
          <details className="ap-item" key={id} id={id} open={expanded || (!!q && visible.length === 1)}>
            <summary>
              <b>{rule.id}</b>
              <span>{rule.summary}</span>
              <small data-level={rule.default_severity}>{rule.default_severity === 'high' ? high : medium}</small>
              <ChevronDown size={17} />
            </summary>
            <div className="directory-note">
              <dl>
                {fields.map(([Icon, label, body]) => (
                  <div key={label}>
                    <dt>
                      <Icon size={15} />
                      {label}
                    </dt>
                    <dd>{body}</dd>
                  </div>
                ))}
              </dl>
              <div>
                <span>{category(rule.category)}</span>
                <a href={link}>
                  {ru ? 'Ссылка на правило' : 'Rule permalink'} <ArrowUpRight size={14} />
                </a>
              </div>
            </div>
          </details>
        );
      })}
    </FigureStage>
  );
}
