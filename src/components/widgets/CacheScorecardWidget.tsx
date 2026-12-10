import { useMemo, useState } from 'react';
import type { Locale } from '@/i18n';
import FigureStage from '@/components/figures/FigureStage';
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
  { id: 'prefix', labelEn: 'Prefix & Tools', labelRu: 'Префикс и tools', ruleIds: ['AP-1', 'AP-2', 'AP-3', 'AP-4', 'AP-6'] },
  { id: 'agents', labelEn: 'History & Agents', labelRu: 'История и агенты', ruleIds: ['AP-5', 'AP-12', 'AP-15'] },
  { id: 'routing', labelEn: 'Routing & Engines', labelRu: 'Роутинг и движки', ruleIds: ['AP-7', 'AP-8', 'AP-13', 'AP-14'] },
  { id: 'policy', labelEn: 'TTL, Policy & Isolation', labelRu: 'TTL, политика и изоляция', ruleIds: ['AP-9', 'AP-9b', 'AP-10', 'AP-11'] },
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

function formatFixForDisplay(id: string, fix: string, isRu: boolean): string {
  if (id !== 'AP-15') return fix;
  // Collapse raw slash-delimited model ID lists in UI display without touching synced JSON
  return fix.replace(
    /\([^)]*\/[^)]*\/[^)]*\)/g,
    isRu ? '(на моделях с адаптивным reasoning/effort)' : '(on adaptive reasoning/effort models)',
  );
}

export default function CacheScorecardWidget({ locale }: Props) {
  const isRu = locale === 'ru';
  const rules = (isRu ? rulesRu.rules : rulesEn.rules) as {
    id: string;
    category: string;
    default_severity: string;
    summary: string;
    fix: string;
  }[];

  const allIds = useMemo(() => rules.map((r) => r.id), [rules]);
  const [preset, setPreset] = useState<PresetId | 'custom'>('agent-mvp');
  const [states, setStates] = useState<Record<string, RuleState>>(() =>
    buildInitialStates(allIds, 'agent-mvp'),
  );
  const [copied, setCopied] = useState(false);

  const applyPreset = (id: PresetId) => {
    setPreset(id);
    setStates(buildInitialStates(allIds, id));
  };

  const cycleRule = (id: string) => {
    setPreset('custom');
    setStates((prev) => {
      const cur = prev[id] ?? 'ok';
      const next: RuleState = cur === 'ok' ? 'exposed' : cur === 'exposed' ? 'na' : 'ok';
      return { ...prev, [id]: next };
    });
  };

  const stats = useMemo(() => {
    let ok = 0;
    let applicable = 0;
    let highBlockers = 0;
    const exposedRules: typeof rules = [];

    for (const r of rules) {
      const st = states[r.id] ?? 'ok';
      if (st === 'na') continue;
      applicable += 1;
      if (st === 'ok') {
        ok += 1;
      } else {
        exposedRules.push(r);
        if (r.default_severity === 'high') highBlockers += 1;
      }
    }

    exposedRules.sort((a, b) => {
      const rank = (s: string) => (s === 'high' ? 0 : s === 'medium' ? 1 : 2);
      return rank(a.default_severity) - rank(b.default_severity);
    });

    const domainScores = DOMAINS.map((d) => {
      let dOk = 0;
      let dApp = 0;
      for (const id of d.ruleIds) {
        const st = states[id] ?? 'ok';
        if (st === 'na') continue;
        dApp += 1;
        if (st === 'ok') dOk += 1;
      }
      return { ...d, ok: dOk, applicable: dApp, pct: dApp > 0 ? Math.round((dOk / dApp) * 100) : 100 };
    });

    return { ok, applicable, highBlockers, exposedRules, domainScores };
  }, [rules, states]);

  const copyMarkdown = () => {
    const lines: string[] = [
      isRu
        ? `### Аудит Prefix & KV-кэша: ${stats.ok}/${stats.applicable} проверок пройдено (${stats.highBlockers} критичных блокеров)`
        : `### Prefix & KV Cache Self-Audit: ${stats.ok}/${stats.applicable} checks passed (${stats.highBlockers} high-severity blockers)`,
      '',
      ...stats.domainScores.map(
        (d) => `- **${isRu ? d.labelRu : d.labelEn}:** ${d.ok}/${d.applicable} (${d.pct}%)`,
      ),
    ];

    if (stats.exposedRules.length > 0) {
      lines.push('', isRu ? '**Приоритетный список починки:**' : '**Prioritized Fix Queue:**');
      for (const r of stats.exposedRules) {
        lines.push(`- [ ] **${r.id}** (${r.default_severity.toUpperCase()}): ${r.summary} — ${r.fix}`);
      }
    } else {
      lines.push('', isRu ? 'Все применимые проверки защищены.' : 'All applicable checks protected.');
    }

    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(lines.join('\n')).then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
      });
    }
  };

  const narrative =
    stats.exposedRules.length === 0
      ? isRu
        ? `Все ${stats.applicable} применимых проверок защищены — можно фиксировать CI-гейт стабильности префикса и выкатывать в прод.`
        : `All ${stats.applicable} applicable checks are protected — lock in your CI prefix stability gate and ship.`
      : isRu
        ? `Найдено ${stats.exposedRules.length} уязвимых мест (${stats.highBlockers} уровня HIGH): начните с ${stats.exposedRules[0].id} (${stats.exposedRules[0].summary}) и кликайте по правилам, чтобы отмечать статус вашего стека.`
        : `${stats.exposedRules.length} exposed traps (${stats.highBlockers} HIGH severity): start with ${stats.exposedRules[0].id} (${stats.exposedRules[0].summary}), and click any rule to toggle your stack status.`;

  return (
    <FigureStage
      id="tool-cache-scorecard"
      title={
        isRu
          ? 'Самоаудит вашего стека по 16 антипаттернам (AP-1–AP-15)'
          : 'Self-audit your stack across all 16 anti-patterns (AP-1–AP-15)'
      }
      tabs={
        <div role="tablist" className="contents">
          {(
            [
              ['agent-mvp', isRu ? 'Типичный Agent MVP' : 'Typical Agent MVP'],
              ['cluster', isRu ? 'Мульти-репличный кластер' : 'Multi-Replica Cluster'],
              ['clean', isRu ? 'Чистый прод (16/16)' : 'Production Ready (16/16)'],
            ] as [PresetId, string][]
          ).map(([id, label]) => {
            const active = preset === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => applyPreset(id)}
                className={`cursor-pointer border-b-2 pb-2 font-sans text-xs transition ${
                  active
                    ? 'border-[var(--color-hit)] font-semibold text-[var(--text-primary)]'
                    : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      }
      settingsToggle={
        <button
          type="button"
          onClick={copyMarkdown}
          className="cursor-pointer rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono text-[11px] font-medium text-[var(--text-secondary)] transition hover:border-[var(--color-hit)] hover:text-[var(--color-hit)]"
        >
          {copied
            ? isRu
              ? 'Скопировано ✓'
              : 'Copied ✓'
            : isRu
              ? 'Скопировать отчёт (Markdown)'
              : 'Copy Markdown (Slack / PR)'}
        </button>
      }
      inspector={
        <>
          <span>
            {isRu
              ? `Защищено: ${stats.ok} / ${stats.applicable} · Критичных блокеров (HIGH): ${stats.highBlockers}`
              : `Protected: ${stats.ok} / ${stats.applicable} · High-severity blockers: ${stats.highBlockers}`}
          </span>
          <span className="text-[var(--text-muted)]">
            {isRu ? 'Клик по правилу: ✓ Защищено → ✗ Уязвимо → — N/A' : 'Click rule: ✓ Protected → ✗ Exposed → — N/A'}
          </span>
        </>
      }
      narrative={narrative}
      caption={
        isRu
          ? 'Инструмент 7.1 — Интерактивный самоаудит на базе 16 синхронизированных правил audit-prompt-caching: без условных «буквенных оценок», с разбивкой по 4 инженерным доменам и экспортом в Slack/PR.'
          : 'Tool 7.1 — Interactive self-audit powered by all 16 synced audit-prompt-caching rules: no arbitrary letter grades — domain readiness bars, blocker counts, and one-click Slack/PR Markdown export.'
      }
    >
      <div className="space-y-4">
        {/* 4 Domain Readiness Bars */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {stats.domainScores.map((d) => (
            <div
              key={d.id}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3"
            >
              <div className="flex items-baseline justify-between gap-2 font-mono text-[11px]">
                <span className="truncate font-semibold text-[var(--text-primary)]">
                  {isRu ? d.labelRu : d.labelEn}
                </span>
                <span className="shrink-0 tabular-nums text-[var(--text-muted)]">
                  {d.ok}/{d.applicable}
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                <div
                  style={{ width: `${d.pct}%` }}
                  className={`h-full transition-all duration-300 ${
                    d.pct === 100
                      ? 'bg-[var(--color-hit)]'
                      : d.pct >= 60
                        ? 'bg-[var(--color-write)]'
                        : 'bg-[var(--color-drift)]'
                  }`}
                />
              </div>
            </div>
          ))}
        </div>

        {/* 16-Rule Interactive Toggle Grid */}
        <div className="grid gap-1.5 sm:grid-cols-2">
          {rules.map((r) => {
            const st = states[r.id] ?? 'ok';
            const isHigh = r.default_severity === 'high';
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => cycleRule(r.id)}
                className={`flex cursor-pointer items-start justify-between gap-2 rounded-md border px-3 py-2 text-left text-xs transition ${
                  st === 'exposed'
                    ? 'border-[var(--color-drift)]/60 bg-[var(--color-drift-soft)]/50'
                    : st === 'na'
                      ? 'border-[var(--border-subtle)] bg-[var(--bg-surface)] opacity-45'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="flex min-w-0 items-start gap-2">
                  <span
                    className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded font-mono text-[11px] font-bold ${
                      st === 'exposed'
                        ? 'bg-[var(--color-drift)] text-[var(--bg-page)]'
                        : st === 'na'
                          ? 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
                          : 'bg-[var(--color-hit-soft)] text-[var(--color-hit)]'
                    }`}
                  >
                    {st === 'exposed' ? '✗' : st === 'na' ? '—' : '✓'}
                  </span>
                  <span className="mt-0.5 shrink-0 font-mono text-[11px] font-bold text-[var(--text-primary)]">
                    {r.id}
                  </span>
                  <span className="leading-snug text-[var(--text-secondary)]">{r.summary}</span>
                </div>
                <span
                  className={`mt-0.5 shrink-0 font-mono text-[10px] font-semibold uppercase ${
                    isHigh ? 'text-[var(--color-drift)]' : 'text-[var(--text-muted)]'
                  }`}
                >
                  {isHigh ? 'HIGH' : 'MED'}
                </span>
              </button>
            );
          })}
        </div>

        {/* Prioritized Fix Queue */}
        {stats.exposedRules.length > 0 && (
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
            <div className="mb-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-drift)]">
              {isRu ? 'Приоритетная очередь починки' : 'Prioritized Fix Queue'}
            </div>
            <ul className="!m-0 !list-none space-y-1.5 !p-0 text-xs">
              {stats.exposedRules.slice(0, 5).map((r) => (
                <li key={r.id} className="flex items-baseline justify-between gap-3">
                  <div className="min-w-0 text-[var(--text-secondary)]">
                    <a
                      href={`#${r.id.toLowerCase()}`}
                      className="mr-1.5 font-mono font-bold text-[var(--text-primary)] underline decoration-[var(--border-strong)] underline-offset-2 hover:text-[var(--color-hit)]"
                    >
                      {r.id}
                    </a>
                    <span>{formatFixForDisplay(r.id, r.fix, isRu)}</span>
                  </div>
                  <a
                    href={`#${r.id.toLowerCase()}`}
                    className="shrink-0 font-mono text-[11px] text-[var(--color-hit)] hover:underline"
                  >
                    {isRu ? 'разбор ↑' : 'details ↑'}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </FigureStage>
  );
}
