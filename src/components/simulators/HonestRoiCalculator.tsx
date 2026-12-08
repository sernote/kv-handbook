import { useMemo, useState } from 'react';
import type { Locale } from '@/i18n';
import { calcHonestRoi } from '@/lib/phase3-simulators-math';

interface Props {
  locale: Locale;
}

export default function HonestRoiCalculator({ locale }: Props) {
  const isRu = locale === 'ru';
  const numLocale = isRu ? 'ru-RU' : 'en-US';

  const [inputTokens, setInputTokens] = useState(8000);
  const [outputTokens, setOutputTokens] = useState(1500);
  const [hitRatePct, setHitRatePct] = useState(90);
  const [priceIn, setPriceIn] = useState(3.0);
  const [priceOut, setPriceOut] = useState(15.0);
  const [writeMult, setWriteMult] = useState(1.25);
  const [readMult, setReadMult] = useState(0.1);
  const [readsPerWrite, setReadsPerWrite] = useState(10);
  const [monthlyReqsK, setMonthlyReqsK] = useState(500);

  const roi = useMemo(
    () =>
      calcHonestRoi({
        inputTokens,
        outputTokens,
        hitRatePct,
        priceInPer1M: priceIn,
        priceOutPer1M: priceOut,
        writeMult,
        readMult,
        readsPerWrite,
        monthlyReqsK,
      }),
    [inputTokens, outputTokens, hitRatePct, priceIn, priceOut, writeMult, readMult, readsPerWrite, monthlyReqsK],
  );

  function applyPreset(id: 'agent' | 'churn' | 'support') {
    if (id === 'agent') {
      setInputTokens(8000);
      setOutputTokens(1500);
      setHitRatePct(90);
      setPriceIn(3.0);
      setPriceOut(15.0);
      setWriteMult(1.25);
      setReadMult(0.1);
      setReadsPerWrite(10);
      setMonthlyReqsK(500);
    } else if (id === 'churn') {
      setInputTokens(8000);
      setOutputTokens(1000);
      setHitRatePct(90);
      setPriceIn(3.0);
      setPriceOut(15.0);
      setWriteMult(2.0);
      setReadMult(0.1);
      setReadsPerWrite(1);
      setMonthlyReqsK(500);
    } else {
      setInputTokens(6000);
      setOutputTokens(300);
      setHitRatePct(85);
      setPriceIn(2.0);
      setPriceOut(8.0);
      setWriteMult(1.0);
      setReadMult(0.1);
      setReadsPerWrite(25);
      setMonthlyReqsK(1000);
    }
  }

  const inputSharePct = Math.max(0, 100 - roi.outputSharePct);

  return (
    <figure className="wide-breakout my-10">
      <div className="figure-canvas overflow-hidden rounded-xl border border-[var(--border-subtle)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3.5">
          <div>
            <div className="font-mono text-xs font-bold tracking-wider uppercase text-[var(--color-evict)]">
              {isRu ? 'Калькулятор № 6 · Рисунок 7.1' : 'Calculator #6 · Figure 7.1'}
            </div>
            <div className="mt-0.5 font-editorial text-lg font-bold text-[var(--text-primary)]">
              {isRu
                ? 'Честный ROI кэширования и порог окупаемости платной записи'
                : 'Honest Cache ROI & Paid-Write Break-Even Calculator'}
            </div>
          </div>
          <span className="font-mono text-xs text-[var(--text-muted)]">
            N_min = {roi.nMinReads} {isRu ? 'чтений' : 'reads'}
          </span>
        </div>

        {/* Presets */}
        <div className="mt-3.5 flex flex-wrap items-center gap-2" role="group" aria-label={isRu ? 'Пресеты расчёта' : 'ROI presets'}>
          <button
            type="button"
            onClick={() => applyPreset('agent')}
            className="cursor-pointer rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono text-xs text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
          >
            {isRu ? 'Агент (запись 1,25×)' : 'Reasoning Agent (1.25× write)'}
          </button>
          <button
            type="button"
            onClick={() => applyPreset('churn')}
            className="cursor-pointer rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono text-xs text-[var(--color-drift)] hover:bg-[var(--color-drift-soft)]"
          >
            {isRu ? 'Ловушка 1h TTL (2,0×, R=1)' : 'Short-Churn Trap (2.0×, R=1)'}
          </button>
          <button
            type="button"
            onClick={() => applyPreset('support')}
            className="cursor-pointer rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono text-xs text-[var(--color-hit)] hover:bg-[var(--color-hit-soft)]"
          >
            {isRu ? 'Поддержка (бесплатная запись 1,0×)' : 'Support Bot (Free write 1.0×)'}
          </button>
        </div>

        {/* Sliders */}
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <label className="block font-mono text-xs">
            <div className="mb-1 flex justify-between text-[var(--text-secondary)]">
              <span>{isRu ? 'Input токенов' : 'Input tokens'}</span>
              <strong className="text-[var(--text-primary)] tabular-nums">{inputTokens.toLocaleString(numLocale)}</strong>
            </div>
            <input type="range" min={1000} max={32000} step={1000} value={inputTokens} onChange={(e) => setInputTokens(Number(e.target.value))} className="w-full accent-[var(--color-evict)]" />
          </label>

          <label className="block font-mono text-xs">
            <div className="mb-1 flex justify-between text-[var(--text-secondary)]">
              <span>{isRu ? 'Output токенов' : 'Output tokens'}</span>
              <strong className="text-[var(--text-primary)] tabular-nums">{outputTokens.toLocaleString(numLocale)}</strong>
            </div>
            <input type="range" min={100} max={4000} step={100} value={outputTokens} onChange={(e) => setOutputTokens(Number(e.target.value))} className="w-full accent-[var(--color-write)]" />
          </label>

          <label className="block font-mono text-xs">
            <div className="mb-1 flex justify-between text-[var(--text-secondary)]">
              <span>{isRu ? 'Повторов до TTL (R)' : 'Reads per write (R)'}</span>
              <strong className="text-[var(--text-primary)] tabular-nums">{readsPerWrite}×</strong>
            </div>
            <input type="range" min={1} max={30} step={1} value={readsPerWrite} onChange={(e) => setReadsPerWrite(Number(e.target.value))} className="w-full accent-[var(--color-hit)]" />
          </label>
        </div>

        {/* Multipliers */}
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <label className="block font-mono text-xs">
            <span className="mb-1 block text-[var(--text-muted)]">{isRu ? 'Множитель записи (α_w)' : 'Write multiplier (α_w)'}</span>
            <select value={writeMult} onChange={(e) => setWriteMult(Number(e.target.value))} className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 text-xs text-[var(--text-primary)]">
              <option value={1.0}>1.0× ({isRu ? 'бесплатная запись' : 'free write'})</option>
              <option value={1.25}>1.25× (OpenAI / Anthropic 5m)</option>
              <option value={2.0}>2.0× (Anthropic 1h TTL)</option>
            </select>
          </label>

          <label className="block font-mono text-xs">
            <span className="mb-1 block text-[var(--text-muted)]">{isRu ? 'Множитель чтения (α_r)' : 'Read multiplier (α_r)'}</span>
            <select value={readMult} onChange={(e) => setReadMult(Number(e.target.value))} className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 text-xs text-[var(--text-primary)]">
              <option value={0.1}>0.1× (90% {isRu ? 'скидка' : 'discount'})</option>
              <option value={0.25}>0.25× (75% {isRu ? 'скидка' : 'discount'})</option>
              <option value={0.5}>0.5× (50% {isRu ? 'скидка' : 'discount'})</option>
            </select>
          </label>

          <label className="block font-mono text-xs">
            <span className="mb-1 block text-[var(--text-muted)]">{isRu ? 'Запросов в месяц' : 'Monthly requests'}</span>
            <select value={monthlyReqsK} onChange={(e) => setMonthlyReqsK(Number(e.target.value))} className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 text-xs text-[var(--text-primary)]">
              <option value={100}>100K / {isRu ? 'мес' : 'mo'}</option>
              <option value={500}>500K / {isRu ? 'мес' : 'mo'}</option>
              <option value={2000}>2M / {isRu ? 'мес' : 'mo'}</option>
            </select>
          </label>
        </div>

        {/* Output Dominance Bar */}
        <div className="mt-4">
          <div className="mb-1.5 flex justify-between font-mono text-xs text-[var(--text-secondary)] tabular-nums">
            <span>{isRu ? `Доля Input в чеке: ${inputSharePct.toFixed(0)}%` : `Input share of bill: ${inputSharePct.toFixed(0)}%`}</span>
            <span>{isRu ? `Доля Output (не кэшируется): ${roi.outputSharePct.toFixed(0)}%` : `Uncacheable Output share: ${roi.outputSharePct.toFixed(0)}%`}</span>
          </div>
          <div className="flex h-3 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
            <div className="h-full bg-[var(--color-hit)]" style={{ width: `${inputSharePct}%` }} />
            <div className="h-full bg-[var(--color-write)]" style={{ width: `${roi.outputSharePct}%` }} />
          </div>
        </div>

        {/* Summary Strip */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3.5 font-mono text-xs tabular-nums">
          <span>
            <span className="text-[var(--text-muted)]">{isRu ? 'Итоговая экономия чека: ' : 'Total bill savings: '}</span>
            <strong style={{ color: roi.totalSavingsPct > 0 ? 'var(--color-hit)' : 'var(--color-drift)' }}>
              {roi.totalSavingsPct >= 0 ? '+' : ''}
              {roi.totalSavingsPct.toLocaleString(numLocale, { maximumFractionDigits: 1 })}%
            </strong>
          </span>
          <span>
            <span className="text-[var(--text-muted)]">{isRu ? 'Без кэша / С кэшем (мес): ' : 'Monthly (no cache / cached): '}</span>
            <strong className="text-[var(--text-primary)]">
              ${Math.round(roi.monthlyUncachedUsd).toLocaleString(numLocale)} → ${Math.round(roi.monthlyCachedUsd).toLocaleString(numLocale)}
            </strong>
          </span>
          <span
            className="rounded px-2.5 py-1 font-bold"
            style={{
              backgroundColor: roi.writeChurnLoss ? 'var(--color-drift-soft)' : 'var(--color-hit-soft)',
              color: roi.writeChurnLoss ? 'var(--color-drift)' : 'var(--color-hit)',
            }}
          >
            {roi.writeChurnLoss
              ? isRu
                ? `Убыток: нужно ≥ ${roi.nMinReads} чтений`
                : `Net loss: need ≥ ${roi.nMinReads} reads`
              : isRu
                ? `Экономия $${Math.round(roi.monthlyDeltaUsd).toLocaleString(numLocale)}/мес`
                : `Saves $${Math.round(roi.monthlyDeltaUsd).toLocaleString(numLocale)}/mo`}
          </span>
        </div>
      </div>

      <figcaption className="mt-2.5 font-mono text-xs leading-relaxed text-[var(--text-muted)]">
        {isRu
          ? 'Рисунок 7.1 — Калькулятор effective cost с учётом платной записи кэша, точки окупаемости N_min и некэшируемой доли output-токенов.'
          : 'Figure 7.1 — Effective-cost calculator modeling paid cache writes, break-even read count N_min, and the uncacheable output-token ceiling.'}
      </figcaption>
    </figure>
  );
}
