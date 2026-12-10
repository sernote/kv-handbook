import { useEffect, useMemo, useRef, useState } from 'react';
import type { Locale } from '@/i18n';
import clinicData from '@/data/clinic-responses-demo.json';
import { analyzeClinicStep, type ClinicStepInput } from '@/lib/phase3-simulators-math';
import FigureStage from '@/components/figures/FigureStage';
import ScrubControls from '@/components/figures/ScrubControls';
import { useAutoPlayOnView } from '@/components/figures/useAutoPlayOnView';

interface Props {
  locale: Locale;
}

export default function PrefixClinicWidget({ locale }: Props) {
  const isRu = locale === 'ru';
  const numLocale = isRu ? 'ru-RU' : 'en-US';
  const [stepIdx, setStepIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const stageRef = useRef<HTMLElement | null>(null);

  const { markUserInteracted } = useAutoPlayOnView(stageRef, {
    onAutoState: (shouldPlay) => setIsPlaying(shouldPlay),
  });

  const steps = clinicData.steps as ClinicStepInput[];

  useEffect(() => {
    if (!isPlaying) return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setIsPlaying(false);
      return;
    }
    const timer = window.setInterval(() => {
      setStepIdx((prev) => (prev >= steps.length - 1 ? 0 : prev + 1));
    }, 1800);
    return () => window.clearInterval(timer);
  }, [isPlaying, steps.length]);

  const activeStep = steps[stepIdx] ?? steps[0];
  const analysis = useMemo(() => analyzeClinicStep(activeStep), [activeStep]);

  const isHealthy = analysis.differsOnlyInInput;

  return (
    <FigureStage
      id="sim-clinic"
      stageRef={stageRef}
      title={
        isRu
          ? 'Как за 6 шагов довести wire-JSON префикс с 1% до 99%?'
          : 'How do 6 wire-JSON fixes lift common prefix match from 1% to 99%?'
      }
      tabs={
        <>
          {steps.map((s, idx) => (
            <button
              key={s.file}
              type="button"
              onClick={() => {
                markUserInteracted();
                setIsPlaying(false);
                setStepIdx(idx);
              }}
              className={`cursor-pointer border-b-2 pb-2 font-sans text-xs font-medium transition ${
                stepIdx === idx
                  ? 'border-[var(--color-hit)] font-semibold text-[var(--text-primary)]'
                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {isRu ? `Шаг ${idx + 1}` : `Step ${idx + 1}`}
            </button>
          ))}
        </>
      }
      settingsToggle={
        <span className="font-mono text-xs text-[var(--text-muted)]">
          {clinicData.endpoint} · {clinicData.model}
        </span>
      }
      narrative={isRu ? activeStep.title_ru : activeStep.title_en}
      controls={
        <ScrubControls
          value={stepIdx}
          min={0}
          max={steps.length - 1}
          onChange={(v) => {
            markUserInteracted();
            setIsPlaying(false);
            setStepIdx(v);
          }}
          isPlaying={isPlaying}
          onTogglePlay={() => {
            markUserInteracted();
            setIsPlaying((p) => !p);
          }}
          onStepPrev={() => {
            markUserInteracted();
            setIsPlaying(false);
            setStepIdx(Math.max(0, stepIdx - 1));
          }}
          onStepNext={() => {
            markUserInteracted();
            setIsPlaying(false);
            setStepIdx(Math.min(steps.length - 1, stepIdx + 1));
          }}
          unitLabel={isRu ? `шаг ${stepIdx + 1} / ${steps.length}` : `step ${stepIdx + 1} / ${steps.length}`}
          locale={locale}
        />
      }
      caption={
        isRu
          ? 'Рисунок 7.2 — Реальные wire-JSON запросы OpenAI Responses API: байтовый diff канонизированного префикса от шага 1 (74 Б, 1%) до шага 6 (5 891 Б, 99%).'
          : 'Figure 7.2 — Real OpenAI Responses API wire-JSON payloads: byte-level common prefix diff from Step 1 (74 B, 1%) to Step 6 (5,891 B, 99%).'
      }
    >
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
            <pre className="!m-0 !border-0 !bg-transparent !p-0 whitespace-pre-wrap break-all font-mono text-xs leading-relaxed text-[var(--text-secondary)]">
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
            <pre className="!m-0 !border-0 !bg-transparent !p-0 whitespace-pre-wrap break-all font-mono text-xs leading-relaxed text-[var(--text-secondary)]">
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
    </FigureStage>
  );
}
