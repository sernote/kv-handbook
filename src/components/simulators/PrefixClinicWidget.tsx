import { useMemo, useState } from 'react';
import type { Locale } from '@/i18n';
import clinicData from '@/data/clinic-responses-demo.json';
import { analyzeClinicStep, type ClinicStepInput } from '@/lib/phase3-simulators-math';

interface Props {
  locale: Locale;
}

export default function PrefixClinicWidget({ locale }: Props) {
  const isRu = locale === 'ru';
  const numLocale = isRu ? 'ru-RU' : 'en-US';
  const [stepIdx, setStepIdx] = useState(0);

  const steps = clinicData.steps as ClinicStepInput[];
  const activeStep = steps[stepIdx] ?? steps[0];
  const analysis = useMemo(() => analyzeClinicStep(activeStep), [activeStep]);

  const isHealthy = analysis.differsOnlyInInput;

  return (
    <figure id="sim-clinic" className="wide-breakout my-10">
      <div className="figure-canvas overflow-hidden rounded-xl border border-[var(--border-subtle)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3.5">
          <div>
            <div className="font-mono text-xs font-bold tracking-wider uppercase text-[var(--color-hit)]">
              {isRu ? 'Клиника № 7 · Рисунок 7.2' : 'Clinic #7 · Figure 7.2'}
            </div>
            <div className="mt-0.5 font-editorial text-lg font-bold text-[var(--text-primary)]">
              {isRu
                ? 'Стабилизация wire-payload: 6 шагов (OpenAI Responses API)'
                : 'Wire-Payload Serialization Clinic: 6 Steps (OpenAI Responses API)'}
            </div>
          </div>
          <span className="font-mono text-xs text-[var(--text-muted)]">
            {clinicData.endpoint} · {clinicData.model}
          </span>
        </div>

        {/* Step Pills */}
        <div className="mt-3.5 flex flex-wrap items-center gap-1.5" role="group" aria-label={isRu ? 'Шаги починки префикса' : 'Prefix repair steps'}>
          {steps.map((s, idx) => (
            <button
              key={s.file}
              type="button"
              aria-pressed={stepIdx === idx}
              onClick={() => setStepIdx(idx)}
              className={`cursor-pointer rounded-full border px-3 py-1.5 font-mono text-xs font-medium transition ${
                stepIdx === idx
                  ? 'border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--bg-page)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {isRu ? `Шаг ${s.step}` : `Step ${s.step}`}
            </button>
          ))}
        </div>

        <div className="mt-3 font-editorial text-base font-semibold text-[var(--text-primary)]">
          {isRu ? activeStep.title_ru : activeStep.title_en}
        </div>
        {(activeStep.note_en || activeStep.note_ru) && (
          <p className="mt-1 mb-0 text-xs leading-relaxed text-[var(--text-secondary)]">
            {isRu ? activeStep.note_ru : activeStep.note_en}
          </p>
        )}

        {/* UTF-8 Byte-level Common Prefix Bar */}
        <div className="mt-3.5">
          <div className="mb-1.5 flex flex-wrap justify-between gap-2 font-mono text-xs tabular-nums">
            <span className="text-[var(--text-secondary)]">
              {isRu ? 'Канонизированный wire-JSON префикс (CI-прокси): ' : 'Canonicalized wire-JSON prefix (CI proxy): '}
              <strong style={{ color: isHealthy ? 'var(--color-hit)' : 'var(--color-drift)' }}>
                {analysis.commonPrefixBytes.toLocaleString(numLocale)} / {analysis.totalBytesA.toLocaleString(numLocale)} {isRu ? 'Б' : 'B'} ({analysis.matchPct}%)
              </strong>
            </span>
            <span className="text-[var(--text-muted)]">
              {isRu ? 'Первое расхождение: ' : 'First divergence: '}
              <strong className="text-[var(--text-primary)]">
                {analysis.identical
                  ? isRu
                    ? 'нет (идентичны)'
                    : 'none (identical)'
                  : `${analysis.firstDiffKey} (${isRu ? 'строка' : 'line'} ${analysis.firstDiffLine})`}
              </strong>
            </span>
          </div>
          <div className="h-3 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${analysis.matchPct}%`,
                backgroundColor: isHealthy ? 'var(--color-hit)' : 'var(--color-write)',
              }}
            />
          </div>
        </div>

        {/* Side-by-side Wire Diff with Highlighted Diverging Line */}
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg bg-[var(--bg-subtle)] p-3.5">
            <div className="mb-1.5 font-mono text-xs font-bold text-[var(--text-primary)]">
              {isRu ? 'Запрос A (org_acme)' : 'Request A (org_acme)'}
            </div>
            <pre className="!m-0 !border-0 !bg-transparent !p-0 overflow-x-auto font-mono text-xs leading-relaxed text-[var(--text-secondary)]">
              <code>
                {analysis.snippetLinesA.map((line, idx) => (
                  <div
                    key={idx}
                    className={idx === analysis.diffLineIdxInSnippet ? 'rounded bg-[var(--color-write-soft)] px-1 text-[var(--text-primary)]' : 'px-1'}
                  >
                    <span className="mr-2 select-none text-[var(--text-muted)]">{analysis.startLine + idx}</span>
                    {line}
                  </div>
                ))}
              </code>
            </pre>
          </div>
          <div className="rounded-lg bg-[var(--bg-subtle)] p-3.5">
            <div className="mb-1.5 font-mono text-xs font-bold" style={{ color: isHealthy ? 'var(--color-hit)' : 'var(--color-drift)' }}>
              {isRu ? 'Запрос B' : 'Request B'} (
              {isHealthy
                ? isRu
                  ? 'отличие только в input'
                  : 'differs only in input'
                : isRu
                  ? 'дрейф префикса'
                  : 'prefix drift'}
              )
            </div>
            <pre className="!m-0 !border-0 !bg-transparent !p-0 overflow-x-auto font-mono text-xs leading-relaxed text-[var(--text-secondary)]">
              <code>
                {analysis.snippetLinesB.map((line, idx) => {
                  const isDiff = idx === analysis.diffLineIdxInSnippet;
                  return (
                    <div
                      key={idx}
                      className={
                        isDiff
                          ? isHealthy
                            ? 'rounded bg-[var(--color-hit-soft)] px-1 text-[var(--text-primary)]'
                            : 'rounded bg-[var(--color-drift-soft)] px-1 text-[var(--text-primary)]'
                          : 'px-1'
                      }
                    >
                      <span className="mr-2 select-none text-[var(--text-muted)]">{analysis.startLine + idx}</span>
                      {isDiff && analysis.diffCharCol < line.length ? (
                        <>
                          {line.slice(0, analysis.diffCharCol)}
                          <strong className="underline">{line.slice(analysis.diffCharCol)}</strong>
                        </>
                      ) : (
                        line
                      )}
                    </div>
                  );
                })}
              </code>
            </pre>
          </div>
        </div>
      </div>

      <figcaption className="mt-2.5 font-mono text-xs leading-relaxed text-[var(--text-muted)]">
        {isRu
          ? 'Рисунок 7.2 — Упражнение по канонизации wire-JSON для OpenAI Responses API в границах одного тенанта (org_acme_code_audit_v1, статичный префикс > 1 024 токенов). Побайтовый дифф JSON.stringify(..., null, 2) служит CI-прокси регрессий: сервер OpenAI парсит JSON и рендерит сегменты (tools, instructions, text.format, input) в собственном порядке внутри бакета prompt_cache_key, а фактические чтения подтверждаются счётчиками usage.'
          : 'Figure 7.2 — OpenAI Responses API wire-JSON canonicalization exercise scoped to one shared tenant (org_acme_code_audit_v1, static prefix > 1,024 tokens). The JSON.stringify(..., null, 2) byte diff acts as a deterministic CI regression proxy: OpenAI parses JSON and renders segments (tools, instructions, text.format, input) in server-defined token order inside the prompt_cache_key bucket; confirm billed reads via provider usage counters.'}
      </figcaption>
    </figure>
  );
}
