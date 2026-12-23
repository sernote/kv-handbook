import { useState } from 'react';
import { ArrowUpRight, Check, ChevronDown, Minus } from 'lucide-react';
import type { Locale } from '@/i18n';
import providersData from '@/data/providers.json';
import manifest from '@/data/synced/manifest.json';
import FigureStage, { Choices } from '@/components/figures/FigureStage';
import { CatalogSearch, NoMatches } from './CatalogTools';

type Plane = 'all' | 'provider_prompt' | 'wrapper' | 'engine_kv';
type Mode = 'all' | 'implicit' | 'explicit' | 'both';
const core = new Set(['openai', 'anthropic', 'gemini', 'deepseek', 'vllm', 'sglang']);
const providers = providersData.providers;

export default function ProviderMatrixWidget({ locale }: { locale: Locale }) {
  const ru = locale === 'ru';
  const [query, setQuery] = useState('');
  const [plane, setPlane] = useState<Plane>('all');
  const [mode, setMode] = useState<Mode>('all');
  const [all, setAll] = useState(false);
  const [notes, setNotes] = useState(false);
  const anywhere = ru ? 'Все' : 'All';
  const auto = ru ? 'Авто' : 'Implicit';
  const explicit = ru ? 'Явный' : 'Explicit';
  const both = ru ? 'Оба' : 'Both';
  const planes: [Plane, string][] = [
    ['all', anywhere],
    ['provider_prompt', ru ? 'Провайдеры' : 'Providers'],
    ['wrapper', ru ? 'Шлюзы и SDK' : 'Gateways & SDKs'],
    ['engine_kv', ru ? 'Движки' : 'Engines'],
  ];
  const q = query.toLowerCase().trim();
  const filtered = plane !== 'all' || mode !== 'all' || !!q;
  const matched = providers.filter((p) => {
    if (plane !== 'all' && p.plane !== plane) return false;
    if (mode !== 'all' && p.mode !== mode && p.mode !== 'both') return false;
    const words =
      p.mode === 'both'
        ? [both, auto, explicit, 'implicit', 'explicit']
        : [p.mode === 'implicit' ? auto : p.mode === 'explicit' ? explicit : 'KV'];
    return (
      !q ||
      [p.name, p.id, p.mode, p.plane, planes.find(([v]) => v === p.plane)?.[1], p.notes_en, p.notes_ru, ...words]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  });
  const visibleCount = filtered || all ? matched.length : matched.filter((p) => core.has(p.id)).length;
  const reset = () => {
    setPlane('all');
    setMode('all');
    setQuery('');
    setAll(false);
    setNotes(false);
  };
  return (
    <FigureStage
      locale={locale}
      id="sim-providers"
      label={ru ? 'Справочник' : 'Directory'}
      title={ru ? 'Какие режимы кэширования доступны?' : 'Which cache modes are available?'}
      settingsToggle={
        <span className="fig-label">
          {ru ? 'Снимок' : 'Snapshot'} · {manifest.synced_at.slice(0, 10)}
        </span>
      }
      tabs={
        <Choices<Plane>
          label={ru ? 'Слой' : 'Layer'}
          value={plane}
          items={planes}
          onSelect={(p) => {
            setPlane(p);
            if (p === 'engine_kv') setMode('all');
          }}
        />
      }
      caption={
        ru
          ? 'Режимы относятся к API. Строка KV обозначает локальный кэш движка. Раскройте строку, чтобы проверить ограничения для конкретной модели и дату сверки с документацией.'
          : 'Modes apply to APIs. KV identifies an inference engine’s local cache. Expand a row for model restrictions, review date and official documentation.'
      }
    >
      <CatalogSearch
        locale={locale}
        query={query}
        onInput={setQuery}
        count={visibleCount}
        total={providers.length}
        hint={ru ? 'Имя, режим, поле usage' : 'Name, parameter or usage field'}
      />
      <div className="directory-tools">
        {plane !== 'engine_kv' && (
          <Choices<Mode>
            label={ru ? 'Режим' : 'Mode'}
            value={mode}
            items={[
              ['all', ru ? 'Любой режим' : 'Any mode'],
              ['implicit', auto],
              ['explicit', explicit],
              ['both', both],
            ]}
            onSelect={setMode}
          />
        )}
        <button type="button" aria-pressed={notes} onClick={() => setNotes(!notes)}>
          {notes ? (ru ? 'Свернуть описания' : 'Collapse notes') : ru ? 'Раскрыть описания' : 'Expand notes'}
        </button>
      </div>
      <div className="directory-head">
        <span>{ru ? 'Система' : 'System'}</span>
        <span>{auto}</span>
        <span>{explicit}</span>
      </div>
      {matched.map((p) => {
        const isExtra = !filtered && !all && !core.has(p.id);
        return (
          <details
            className={isExtra ? 'provider-item is-extra' : 'provider-item'}
            key={p.id}
            open={notes || (!!q && matched.length === 1)}
          >
          <summary>
            <span>{p.name}</span>
            {p.mode === 'engine' ? (
              <span className="engine-mode">KV</span>
            ) : (
              (['implicit', 'explicit'] as const).map((m) => {
                const yes = p.mode === m || p.mode === 'both';
                return (
                  <span key={m} className="mode-flag" data-yes={yes}>
                    <span className="sr-only">
                      {m === 'implicit' ? auto : explicit} {yes ? (ru ? 'да' : 'yes') : ru ? 'нет' : 'no'}
                    </span>
                    {yes ? <Check size={17} strokeWidth={2.5} /> : <Minus size={14} />}
                  </span>
                );
              })
            )}
            <ChevronDown size={17} />
          </summary>
          <div className="directory-note">
            <div>{ru ? p.notes_ru : p.notes_en}</div>
            <div>
              <span>
                {planes.find(([v]) => v === p.plane)?.[1]} · {ru ? 'Проверено' : 'Reviewed'} {p.last_reviewed}
              </span>
              <a href={p.official_doc_url} target="_blank" rel="noopener noreferrer">
                {ru ? 'Документация' : 'Documentation'} <ArrowUpRight size={14} />
              </a>
            </div>
          </div>
        </details>
        );
      })}
      {!matched.length && <NoMatches locale={locale} reset={reset} />}
      {matched.length > 0 && !filtered && (
        <button type="button" className="directory-more" onClick={() => setAll(!all)}>
          {all
            ? ru
              ? 'Оставить только основные'
              : 'Show core entries only'
            : ru
              ? 'Показать все ' + providers.length
              : 'Show all ' + providers.length}
        </button>
      )}
    </FigureStage>
  );
}
