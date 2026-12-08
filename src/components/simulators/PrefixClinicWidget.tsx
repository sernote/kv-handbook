import { useMemo, useState } from 'react';
import type { Locale } from '@/i18n';
import clinicData from '@/data/clinic-demo.json';
import { analyzeClinicStep, type ClinicStepInput } from '@/lib/phase3-simulators-math';

interface Props {
  locale: Locale;
}

export default function PrefixClinicWidget({ locale }: Props) {
  const isRu = locale === 'ru';
  const [stepIdx, setStepIdx] = useState(0);

  const steps = clinicData.steps as ClinicStepInput[];
  const activeStep = steps[stepIdx] ?? steps[0];
  const analysis = useMemo(() => analyzeClinicStep(activeStep), [activeStep]);

  const isHealthy = analysis.firstDiffKey === 'input' && analysis.matchPct >= 75;

  return (
    <figure className="wide-breakout my-10">
      <div className="figure-canvas overflow-hidden rounded-xl border border-[var(--border-subtle)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3.5">
          <div>
            <div className="font-mono text-xs font-bold tracking-wider uppercase text-[var(--color-hit)]">
              {isRu ? 'Клиника № 7 · Рисунок 7.2' : 'Clinic #7 · Figure 7.2'}
            </div>
            <div className="mt-0.5 font-editorial text-lg font-bold text-[var(--text-primary)]">
              {isRu ? 'Почините сломанный префикс: 6 реальных шагов' : 'Fix the Broken Prefix: 6 Real Wire-Payload Steps'}
            </div>
          </div>
          <span className="font-mono text-xs text-[var(--text-muted)]">{activeStep.file}.json</span>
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

        {/* Byte-level Common Prefix Bar */}
        <div className="mt-3">
          <div className="mb-1.5 flex flex-wrap justify-between gap-2 font-mono text-xs tabular-nums">
            <span className="text-[var(--text-secondary)]">
              {isRu ? 'Общий байтовый префикс: ' : 'Byte-level common prefix: '}
              <strong style={{ color: isHealthy ? 'var(--color-hit)' : 'var(--color-drift)' }}>
                {analysis.matchPct}% ({analysis.commonPrefixBytes} / {analysis.totalBytesA} B)
              </strong>
            </span>
            <span className="text-[var(--text-muted)]">
              {isRu ? 'Первое расхождение: ' : 'First divergence: '}
              <strong className="text-[var(--text-primary)]">
                {analysis.firstDiffKey} (line {analysis.firstDiffLine})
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

        {/* Side-by-side Wire Diff */}
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg bg-[var(--bg-subtle)] p-3.5">
            <div className="mb-1.5 font-mono text-xs font-bold text-[var(--text-primary)]">Request A</div>
            <pre className="m-0 overflow-x-auto bg-transparent p-0 font-mono text-xs leading-relaxed text-[var(--text-secondary)]">
              <code>{analysis.snippetA}</code>
            </pre>
          </div>
          <div className="rounded-lg bg-[var(--bg-subtle)] p-3.5">
            <div className="mb-1.5 font-mono text-xs font-bold" style={{ color: isHealthy ? 'var(--color-hit)' : 'var(--color-drift)' }}>
              Request B ({isHealthy ? (isRu ? 'отличие только в input' : 'differs only in input') : (isRu ? 'дрейф префикса' : 'prefix drift')})
            </div>
            <pre className="m-0 overflow-x-auto bg-transparent p-0 font-mono text-xs leading-relaxed text-[var(--text-secondary)]">
              <code>{analysis.snippetB}</code>
            </pre>
          </div>
        </div>
      </div>

      <figcaption className="mt-2.5 font-mono text-xs leading-relaxed text-[var(--text-muted)]">
        {isRu
          ? 'Рисунок 7.2 — Реальные пары wire-payload из stream-demo (00-bad → 05-final): пошаговое устранение AP-1, AP-2 и AP-4 до стабильного префикса.'
          : 'Figure 7.2 — Real wire-payload pairs from stream-demo (00-bad → 05-final): step-by-step elimination of AP-1, AP-2, and AP-4 until only the final user input differs.'}
      </figcaption>
    </figure>
  );
}
