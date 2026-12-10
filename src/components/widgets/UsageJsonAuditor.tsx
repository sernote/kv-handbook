import { useMemo, useState } from 'react';
import type { Locale } from '@/i18n';
import FigureStage from '@/components/figures/FigureStage';
import { USAGE_PRESETS, analyzeUsageJson } from '@/lib/usage-auditor';

interface Props {
  locale: Locale;
}

export default function UsageJsonAuditor({ locale }: Props) {
  const isRu = locale === 'ru';
  const numLocale = isRu ? 'ru-RU' : 'en-US';
  const [activePreset, setActivePreset] = useState<string>(USAGE_PRESETS[0].id);
  const [rawJson, setRawJson] = useState<string>(USAGE_PRESETS[0].json);

  const audit = useMemo(() => analyzeUsageJson(rawJson), [rawJson]);

  const readPct = audit.totalInput > 0 && audit.hitRatePct !== null ? (audit.cachedRead / audit.totalInput) * 100 : 0;
  const writePct = audit.totalInput > 0 && audit.hitRatePct !== null ? (audit.cacheWrite / audit.totalInput) * 100 : 0;
  const uncachedPct = audit.totalInput > 0 && audit.hitRatePct !== null ? Math.max(0, 100 - readPct - writePct) : 0;

  return (
    <FigureStage
      id="tool-usage-auditor"
      title={
        isRu
          ? 'Живой аудитор usage JSON: какой у вас реальный hit rate и знаменатель?'
          : 'Live usage JSON auditor: what is your real cache hit rate and denominator?'
      }
      tabs={
        <div role="tablist" className="contents">
          {USAGE_PRESETS.map((p) => {
            const active = activePreset === p.id;
            return (
              <button
                key={p.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setActivePreset(p.id);
                  setRawJson(p.json);
                }}
                className={`cursor-pointer border-b-2 pb-2 font-sans text-xs transition ${
                  active
                    ? 'border-[var(--color-hit)] font-semibold text-[var(--text-primary)]'
                    : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {isRu ? p.labelRu : p.labelEn}
              </button>
            );
          })}
        </div>
      }
      inspector={
        <>
          <span>{audit.formula}</span>
          <span className="font-semibold text-[var(--text-primary)]">{audit.providerLabel}</span>
        </>
      }
      narrative={isRu ? audit.verdictRu : audit.verdictEn}
      caption={
        isRu
          ? 'Инструмент 5.1 — Вставьте любой реальный JSON-ответ OpenAI, Anthropic, Gemini, DeepSeek или vLLM: парсер сам определит контракт знаменателя и отличит обрезанную телеметрию (null) от реального 0% hit.'
          : 'Tool 5.1 — Paste any real OpenAI, Anthropic, Gemini, DeepSeek, or vLLM usage JSON: auto-detects inclusive vs additive denominators and separates stripped telemetry (null) from a real 0% hit.'
      }
    >
      <div className="grid gap-4 lg:grid-cols-[1.05fr_0.95fr]">
        <div>
          <label
            htmlFor="usage-json-input"
            className="mb-1.5 block font-mono text-[11px] uppercase tracking-wider text-[var(--text-muted)]"
          >
            {isRu ? 'Вставьте usage JSON или отредактируйте числа:' : 'Paste usage JSON or edit numbers live:'}
          </label>
          <textarea
            id="usage-json-input"
            rows={10}
            spellCheck={false}
            value={rawJson}
            onChange={(e) => {
              setActivePreset('custom');
              setRawJson(e.target.value);
            }}
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 font-mono text-xs leading-relaxed text-[var(--text-primary)] focus:border-[var(--color-hit)] focus:outline-none"
          />
        </div>

        <div className="flex flex-col justify-between gap-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          {/* Proportional stacked bar */}
          <div>
            <div className="mb-1.5 flex items-center justify-between font-mono text-[11px] text-[var(--text-muted)]">
              <span>{isRu ? 'Разбивка входных токенов' : 'Input token breakdown'}</span>
              <span>
                {audit.totalInput > 0
                  ? `${audit.totalInput.toLocaleString(numLocale)} ${isRu ? 'ток' : 'tok'}`
                  : '—'}
              </span>
            </div>
            {audit.contract === 'missing-telemetry' ? (
              <div className="flex h-6 items-center justify-center rounded border border-dashed border-[var(--color-write)] bg-[var(--color-write-soft)] font-mono text-[11px] font-semibold text-[var(--color-write)]">
                {isRu ? 'null / поле отсутствует ≠ 0% hit' : 'null / omitted ≠ 0% hit'}
              </div>
            ) : audit.hitRatePct !== null ? (
              <div className="flex h-6 w-full overflow-hidden rounded bg-[var(--bg-subtle)]">
                {readPct > 0 && (
                  <div
                    style={{ width: `${readPct}%` }}
                    className="bg-[var(--color-hit)] transition-all duration-300"
                    title={`Cached read: ${audit.cachedRead}`}
                  />
                )}
                {writePct > 0 && (
                  <div
                    style={{ width: `${writePct}%` }}
                    className="bg-[var(--color-write)] transition-all duration-300"
                    title={`Cache write: ${audit.cacheWrite}`}
                  />
                )}
                {uncachedPct > 0 && (
                  <div
                    style={{ width: `${uncachedPct}%` }}
                    className="bg-[var(--border-strong)]/60 transition-all duration-300"
                    title={`Uncached: ${audit.uncachedInput}`}
                  />
                )}
              </div>
            ) : (
              <div className="h-6 w-full rounded bg-[var(--bg-subtle)]" />
            )}

            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] text-[var(--text-secondary)] tabular-nums">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[var(--color-hit)]" />
                {isRu ? 'Чтение' : 'Read'}: {audit.cachedRead.toLocaleString(numLocale)}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[var(--color-write)]" />
                {isRu ? 'Запись' : 'Write'}: {audit.cacheWrite.toLocaleString(numLocale)}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[var(--border-strong)]" />
                {isRu ? 'Без кэша' : 'Uncached'}: {audit.uncachedInput.toLocaleString(numLocale)}
              </span>
            </div>
          </div>

          {/* 4 Tabular KPI Readouts */}
          <div className="grid grid-cols-2 gap-3 border-t border-[var(--border-subtle)] pt-3 font-mono tabular-nums">
            <div>
              <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                {isRu ? 'Знаменатель' : 'Denominator'}
              </div>
              <div className="mt-0.5 text-sm font-semibold text-[var(--text-primary)]">
                {audit.denominatorKind === 'inclusive'
                  ? isRu
                    ? 'Включённый'
                    : 'Inclusive'
                  : audit.denominatorKind === 'additive'
                    ? isRu
                      ? 'Раздельный'
                      : 'Additive'
                    : audit.denominatorKind === 'partition'
                      ? isRu
                        ? 'Hit + Miss'
                        : 'Hit + Miss'
                      : audit.denominatorKind === 'missing'
                        ? isRu
                          ? 'Потерян'
                          : 'Missing'
                        : '—'}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                {isRu ? 'Доля кэша (Hit)' : 'Cache Hit Rate'}
              </div>
              <div
                className={`mt-0.5 text-sm font-bold ${
                  audit.contract === 'missing-telemetry'
                    ? 'text-[var(--color-write)]'
                    : audit.hitRatePct !== null && audit.hitRatePct >= 50
                      ? 'text-[var(--color-hit)]'
                      : 'text-[var(--color-drift)]'
                }`}
              >
                {audit.hitRatePct !== null
                  ? `${audit.hitRatePct.toLocaleString(numLocale, { maximumFractionDigits: 1 })}%`
                  : audit.contract === 'missing-telemetry'
                    ? 'N/A (null)'
                    : '—'}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                {isRu ? 'Всего на входе' : 'Total Input'}
              </div>
              <div className="mt-0.5 text-sm font-semibold text-[var(--text-primary)]">
                {audit.totalInput > 0 ? audit.totalInput.toLocaleString(numLocale) : '—'}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                {isRu ? 'Цена входа (при 0,1×)' : 'Eff. Input (at 0.1× read)'}
              </div>
              <div className="mt-0.5 text-sm font-semibold text-[var(--text-primary)]">
                {audit.effectiveInputMult !== null
                  ? `${audit.effectiveInputMult.toLocaleString(numLocale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}×`
                  : '—'}
              </div>
            </div>
          </div>
        </div>
      </div>
    </FigureStage>
  );
}
