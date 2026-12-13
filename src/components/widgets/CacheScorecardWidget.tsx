import { useEffect, useState } from 'react';
import type { Locale } from '@/i18n';
import { Check, ChevronDown, Copy, Minus, X } from 'lucide-react';
import FigureStage, { Choices } from '@/components/figures/FigureStage';
import rulesEn from '@/data/synced/rules.en.json';
import rulesRu from '@/data/synced/rules.ru.json';

interface Props {
  locale: Locale;
}

type RuleState = 'ok' | 'exposed' | 'na';
type PresetId = 'agent-mvp' | 'cluster' | 'clean';

interface DomainDef {
  id: string;
  labelEn: string;
  labelRu: string;
  ruleIds: string[];
}

const DOMAINS: DomainDef[] = [
  {
    id: 'prefix',
    labelEn: 'Prefix & Tools',
    labelRu: 'Префикс и tools',
    ruleIds: ['AP-1', 'AP-2', 'AP-3', 'AP-4', 'AP-6'],
  },
  { id: 'agents', labelEn: 'History & Agents', labelRu: 'История и агенты', ruleIds: ['AP-5', 'AP-12', 'AP-15'] },
  {
    id: 'routing',
    labelEn: 'Routing & Engines',
    labelRu: 'Роутинг и движки',
    ruleIds: ['AP-7', 'AP-8', 'AP-13', 'AP-14'],
  },
  {
    id: 'policy',
    labelEn: 'TTL, Policy & Isolation',
    labelRu: 'TTL, политика и изоляция',
    ruleIds: ['AP-9', 'AP-9b', 'AP-10', 'AP-11'],
  },
];

const PRESET_EXPOSED: Record<PresetId, string[]> = {
  'agent-mvp': ['AP-1', 'AP-2', 'AP-4', 'AP-5', 'AP-15'],
  cluster: ['AP-7', 'AP-8', 'AP-9b', 'AP-13'],
  clean: [],
};

function buildInitialStates(allIds: string[], preset: PresetId): Record<string, RuleState> {
  const exposed = new Set(PRESET_EXPOSED[preset]);
  const out: Record<string, RuleState> = {};
  for (const id of allIds) {
    out[id] = exposed.has(id) ? 'exposed' : 'ok';
  }
  return out;
}

export default function CacheScorecardWidget({ locale }: Props) {
  const ru = locale === 'ru';
  const rules = (ru ? rulesRu : rulesEn).rules;
  const ids = rules.map((r) => r.id);
  const [preset, setPreset] = useState<PresetId | 'custom'>('agent-mvp');
  const [states, setStates] = useState(() => buildInitialStates(ids, 'agent-mvp'));
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState(false);
  const [expanded, setExpanded] = useState<string[]>(['prefix']);
  const exposed = rules
    .filter((r) => states[r.id] === 'exposed')
    .sort((a, b) => Number(b.default_severity === 'high') - Number(a.default_severity === 'high'));
  const critical = exposed.filter((r) => r.default_severity === 'high').length;
  const applicable = rules.filter((r) => states[r.id] !== 'na').length;
  const ok = applicable - exposed.length;
  const domains = DOMAINS.map((d) => {
    const included = d.ruleIds.filter((id) => states[id] !== 'na');
    const passed = included.filter((id) => states[id] === 'ok');
    return {
      ...d,
      title: ru ? d.labelRu : d.labelEn,
      score: included.length ? passed.length + ' / ' + included.length : '—',
    };
  });
  const labels = {
    ok: ru ? 'Пройдено' : 'Pass',
    exposed: ru ? 'Риск' : 'At risk',
    na: ru ? 'Неприменимо' : 'N/A',
  };
  const statusIcons = { ok: Check, exposed: X, na: Minus };
  const mark = (val: RuleState) => {
    const Icon = statusIcons[val];
    return <Icon size={14} strokeWidth={2.4} />;
  };
  const heading = ru ? 'Самопроверка Prefix & KV' : 'Prefix & KV self-audit';
  const summary = applicable
    ? ru
      ? `Пройдено ${ok} из ${applicable}. Высоких рисков — ${critical}.`
      : `${ok} of ${applicable} passed. High risks — ${critical}.`
    : ru
      ? 'Нет применимых проверок.'
      : 'No applicable checks.';
  const report = [
    '### ' + heading,
    summary,
    '',
    ...domains.map((d) => `- **${d.title}** · ${d.score}`),
    '',
    ...(exposed.length
      ? [
          ru ? '### Что исправить' : '### Fixes',
          ...exposed.map((r) => `- [ ] **${r.id}** (${r.default_severity.toUpperCase()}) ${r.summary} ${r.fix}`),
        ]
      : []),
  ].join('\n');
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(report);
      setCopied(true);
      setManual(false);
    } catch {
      setManual(true);
    }
  }
  function change(id: string, next: RuleState) {
    setStates({ ...states, [id]: next });
    setPreset('custom');
    setCopied(false);
  }

  return (
    <FigureStage
      id="tool-cache-scorecard"
      locale={locale}
      title={ru ? 'Какие риски остались в вашем стеке?' : 'Where is your stack still exposed?'}
      tabs={
        <Choices<PresetId | 'custom'>
          label={ru ? 'Пример' : 'Example'}
          value={preset}
          items={[
            ['agent-mvp', ru ? 'Прототип агента' : 'Agent prototype'],
            ['cluster', ru ? 'Кластер' : 'Cluster'],
            ['clean', ru ? 'Все пройдены' : 'All passed'],
          ]}
          onSelect={(id) => {
            if (id === 'custom') return;
            setPreset(id);
            setCopied(false);
            setStates(buildInitialStates(ids, id));
            setExpanded([id === 'cluster' ? 'routing' : 'prefix']);
          }}
        />
      }
      settingsToggle={
        <button type="button" onClick={copy}>
          <Copy size={15} />
          {copied ? (ru ? 'Скопировано' : 'Copied') : ru ? 'Скопировать Markdown' : 'Copy Markdown'}
        </button>
      }
      narrative={
        applicable === 0
          ? summary
          : exposed.length > 0
            ? ru
              ? 'Начните с ' + exposed[0].id + '. ' + exposed[0].fix
              : 'Start with ' + exposed[0].id + '. ' + exposed[0].fix
            : ru
              ? 'Все применимые пункты отмечены как пройденные. Сверьте результат с логами и повторным прогоном запросов.'
              : 'All applicable checks are marked as passed. Verify them against logs and replayed requests.'
      }
      caption={
        ru
          ? 'Самопроверка по правилам audit-prompt-caching. Раскройте группу и укажите состояние каждого пункта. Неприменимые проверки исключаются из знаменателя. Выбор другого примера сбросит изменения.'
          : 'Self-assessment based on audit-prompt-caching. Expand a group and set each status. N/A checks are excluded from the denominator. Switching examples resets edits.'
      }
    >
      {manual && (
        <textarea
          className="score-manual"
          aria-label="Markdown"
          readOnly
          value={report}
          rows={5}
          onFocus={(e) => e.currentTarget.select()}
        />
      )}
      <div className="score-totals" role="status">
        <div>
          <strong>{applicable ? ok + ' / ' + applicable : '—'}</strong>
          {ru ? 'пройдено' : 'passed'}
        </div>
        <div>
          <strong>{exposed.length}</strong>
          {ru ? 'риски' : 'risks'}
        </div>
        <div>
          <strong data-over={critical > 0}>{critical}</strong>
          {ru ? 'высокие' : 'high risk'}
        </div>
      </div>
      <div className="score-domains">
        {domains.map((d) => {
          const open = expanded.includes(d.id);
          return (
            <div className="score-block" key={d.id}>
              <button
                type="button"
                aria-expanded={open}
                aria-controls={'scores-' + d.id}
                onClick={() => setExpanded(open ? expanded.filter((k) => k !== d.id) : [...expanded, d.id])}
              >
                <b>{d.title}</b>
                <span className="score-tiles" aria-hidden="true">
                  {d.ruleIds.map((id) => (
                    <i key={id} data-state={states[id]}>
                      {mark(states[id])}
                    </i>
                  ))}
                </span>
                <span>{d.score}</span>
                <ChevronDown size={17} />
              </button>
              <div id={'scores-' + d.id} hidden={!open} className="score-rules">
                {d.ruleIds.map((id) => {
                  const rule = rules.find((r) => r.id === id);
                  if (!rule) return null;
                  return (
                    <div key={id}>
                      <a href={'#' + id.toLowerCase()}>{id}</a>
                      <span>{rule.summary}</span>
                      <select
                        data-state={states[id]}
                        value={states[id]}
                        aria-label={id + ' · ' + rule.summary}
                        onChange={(e) => change(id, e.target.value as RuleState)}
                      >
                        <option value="ok">{labels.ok}</option>
                        <option value="exposed">{labels.exposed}</option>
                        <option value="na">{labels.na}</option>
                      </select>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      {exposed.length > 0 && (
        <details className="lab-details score-fixes">
          <summary>
            {ru ? 'Список исправлений' : 'Prioritized fixes'} · {exposed.length}
          </summary>
          {exposed.map((r) => (
            <div key={r.id}>
              <a href={'#' + r.id.toLowerCase()}>{r.id}</a>
              <span>{r.fix}</span>
            </div>
          ))}
        </details>
      )}
    </FigureStage>
  );
}
