import { useMemo, useState } from 'react';
import type { Locale } from '@/i18n';
import { calcHonestRoi } from '@/lib/phase3-simulators-math';
import FigureStage from '@/components/figures/FigureStage';

interface Props {
  locale: Locale;
}

function ruReads(n: number): string {
  const abs = Math.abs(n) % 100;
  const last = abs % 10;
  if (abs >= 11 && abs <= 19) return 'чтений';
  if (last === 1) return 'чтение';
  if (last >= 2 && last <= 4) return 'чтения';
  return 'чтений';
}

export default function HonestRoiCalculator({ locale }: Props) {
  const isRu = locale === 'ru';
  const numLocale = isRu ? 'ru-RU' : 'en-US';

  const [inputTokens, setInputTokens] = useState(8000);
  const [outputTokens, setOutputTokens] = useState(1500);
  const [cacheablePrefixPct, setCacheablePrefixPct] = useState(90);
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
        cacheablePrefixPct,
        priceInPer1M: priceIn,
        priceOutPer1M: priceOut,
        writeMult,
        readMult,
        readsPerWrite,
        monthlyReqsK,
      }),
    [inputTokens, outputTokens, cacheablePrefixPct, priceIn, priceOut, writeMult, readMult, readsPerWrite, monthlyReqsK],
  );

  function applyPreset(id: 'agent' | 'churn' | 'support') {
    if (id === 'agent') {
      setInputTokens(8000);
      setOutputTokens(1500);
      setCacheablePrefixPct(90);
      setPriceIn(3.0);
      setPriceOut(15.0);
      setWriteMult(1.25);
      setReadMult(0.1);
      setReadsPerWrite(10);
      setMonthlyReqsK(500);
    } else if (id === 'churn') {
      setInputTokens(8000);
      setOutputTokens(1000);
      setCacheablePrefixPct(90);
      setPriceIn(3.0);
      setPriceOut(15.0);
      setWriteMult(2.0);
      setReadMult(0.1);
      setReadsPerWrite(1);
      setMonthlyReqsK(500);
    } else {
      setInputTokens(6000);
      setOutputTokens(300);
      setCacheablePrefixPct(85);
      setPriceIn(2.0);
      setPriceOut(8.0);
      setWriteMult(1.0);
      setReadMult(0.1);
      setReadsPerWrite(25);
      setMonthlyReqsK(1000);
    }
  }

  const inputShareAfterCachePct = Math.max(0, 100 - roi.outputShareAfterCachePct);

  const narrative = roi.writeChurnLoss
    ? isRu
      ? `Отрицательный ROI (${roi.totalSavingsPct.toLocaleString(numLocale, { maximumFractionDigits: 1 })}%): при R=${readsPerWrite} и записи ${writeMult}× платная запись съедает скидку чтения (нужно минимум N_min=${roi.nMinReads}).`
      : `Negative ROI (${roi.totalSavingsPct.toFixed(1)}%): at R=${readsPerWrite} reads and ${writeMult}× write surcharge, paid cache writes outweigh read savings (need N_min=${roi.nMinReads}).`
    : isRu
      ? `Итоговая экономия всего счёта: ${roi.totalSavingsPct.toLocaleString(numLocale, { maximumFractionDigits: 1 })}% (${roi.monthlyDeltaUsd >= 0 ? '−' : '+'}$${Math.abs(Math.round(roi.monthlyDeltaUsd)).toLocaleString(numLocale)}/мес), при потолке ${roi.maxPossibleSavingsPct.toLocaleString(numLocale, { maximumFractionDigits: 1 })}% из-за доли output.`
      : `Net total-bill savings: ${roi.totalSavingsPct.toFixed(1)}% (${roi.monthlyDeltaUsd >= 0 ? '−' : '+'}$${Math.abs(Math.round(roi.monthlyDeltaUsd)).toLocaleString(numLocale)}/mo), capped at ${roi.maxPossibleSavingsPct.toFixed(1)}% by output token share.`;

  return (
    <FigureStage
      id="sim-roi"
      title={
        isRu
          ? 'Сколько процентов от всего счёта реально экономит префикс-кэш?'
          : 'How much of the total API bill does prefix caching actually save?'
      }
      tabs={
        <>
          <button
            type="button"
            onClick={() => applyPreset('agent')}
            className="cursor-pointer border-b-2 border-transparent pb-2 font-sans text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--color-hit)] hover:text-[var(--text-primary)]"
          >
            {isRu ? 'Агент (запись 1,25×)' : 'Reasoning Agent (1.25× write)'}
          </button>
          <button
            type="button"
            onClick={() => applyPreset('churn')}
            className="cursor-pointer border-b-2 border-transparent pb-2 font-sans text-xs font-medium text-[var(--color-drift)] hover:border-[var(--color-drift)]"
          >
            {isRu ? 'Ловушка 1h TTL (2,0×, R=1)' : 'Short-Churn Trap (2.0×, R=1)'}
          </button>
          <button
            type="button"
            onClick={() => applyPreset('support')}
            className="cursor-pointer border-b-2 border-transparent pb-2 font-sans text-xs font-medium text-[var(--color-hit)] hover:border-[var(--color-hit)]"
          >
            {isRu ? 'Поддержка (запись 1,0×)' : 'Support Bot (1.0× write)'}
          </button>
        </>
      }
      settingsToggle={
        <span className="font-mono text-xs text-[var(--text-muted)]">
          {isRu
            ? `Окупаемость: ${roi.nMinReads} ${ruReads(roi.nMinReads)} (N_min)`
            : `Break-even: ${roi.nMinReads} ${roi.nMinReads === 1 ? 'read' : 'reads'} (N_min)`}
        </span>
      }
      narrative={narrative}
      caption={
        isRu
          ? 'Рисунок 7.1 — Калькулятор стоимости токенов managed API с учётом платной записи и некэшируемого output. Наблюдаемая доля чтений = доля_префикса × R / (1 + R).'
          : 'Figure 7.1 — Managed API token cost ledger with paid-write amortization and uncacheable output tokens. Observed read rate = cacheable_prefix × R / (1 + R).'
      }
    >

        {/* Sliders */}
        <div className="mt-4 grid gap-4 sm:grid-cols-4">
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
              <span>{isRu ? 'Кэшируемый префикс' : 'Cacheable prefix'}</span>
              <strong className="text-[var(--text-primary)] tabular-nums">{cacheablePrefixPct}%</strong>
            </div>
            <input type="range" min={0} max={100} step={5} value={cacheablePrefixPct} onChange={(e) => setCacheablePrefixPct(Number(e.target.value))} className="w-full accent-[var(--color-evict)]" />
          </label>

          <label className="block font-mono text-xs">
            <div className="mb-1 flex justify-between text-[var(--text-secondary)]">
              <span>{isRu ? 'Чтений на запись (R)' : 'Reads per write (R)'}</span>
              <strong className="text-[var(--text-primary)] tabular-nums">{readsPerWrite}×</strong>
            </div>
            <input type="range" min={0} max={30} step={1} value={readsPerWrite} onChange={(e) => setReadsPerWrite(Number(e.target.value))} className="w-full accent-[var(--color-hit)]" />
          </label>
        </div>

        {/* Multipliers */}
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <label className="block font-mono text-xs">
            <span className="mb-1 block text-[var(--text-muted)]">{isRu ? 'Множитель записи (α_w)' : 'Write multiplier (α_w)'}</span>
            <select value={writeMult} onChange={(e) => setWriteMult(Number(e.target.value))} className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 text-xs text-[var(--text-primary)]">
              <option value={1.0}>{isRu ? '1,0× (без наценки за запись)' : '1.0× (no write surcharge)'}</option>
              <option value={1.25}>{isRu ? '1,25× (OpenAI 30m / Anthropic 5m)' : '1.25× (OpenAI 30m / Anthropic 5m)'}</option>
              <option value={2.0}>{isRu ? '2,0× (Anthropic 1h TTL)' : '2.0× (Anthropic 1h TTL)'}</option>
              <option value={2.5}>{isRu ? '2,5× (OpenAI 12h TTL)' : '2.5× (OpenAI 12h TTL)'}</option>
            </select>
          </label>

          <label className="block font-mono text-xs">
            <span className="mb-1 block text-[var(--text-muted)]">{isRu ? 'Множитель чтения (α_r)' : 'Read multiplier (α_r)'}</span>
            <select value={readMult} onChange={(e) => setReadMult(Number(e.target.value))} className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 text-xs text-[var(--text-primary)]">
              <option value={0.025}>{isRu ? '0,025× (скидка 97,5%, Fable 5.2)' : '0.025× (97.5% off, Fable 5.2)'}</option>
              <option value={0.05}>{isRu ? '0,05× (скидка 95%, Opus/Sonnet 5.5)' : '0.05× (95% off, Opus/Sonnet 5.5)'}</option>
              <option value={0.1}>{isRu ? '0,1× (скидка 90%)' : '0.1× (90% off)'}</option>
              <option value={0.25}>{isRu ? '0,25× (скидка 75%)' : '0.25× (75% off)'}</option>
              <option value={0.5}>{isRu ? '0,5× (скидка 50%)' : '0.5× (50% off)'}</option>
            </select>
          </label>

          <label className="block font-mono text-xs">
            <span className="mb-1 block text-[var(--text-muted)]">{isRu ? 'Запросов в месяц' : 'Monthly requests'}</span>
            <select value={monthlyReqsK} onChange={(e) => setMonthlyReqsK(Number(e.target.value))} className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 text-xs text-[var(--text-primary)]">
              <option value={100}>100K / {isRu ? 'мес' : 'mo'}</option>
              <option value={500}>500K / {isRu ? 'мес' : 'mo'}</option>
              <option value={1000}>1M / {isRu ? 'мес' : 'mo'}</option>
              <option value={2000}>2M / {isRu ? 'мес' : 'mo'}</option>
            </select>
          </label>
        </div>

        {/* Results */}
        <div className="mt-4 grid gap-3 border-t border-[var(--border-subtle)] pt-4 sm:grid-cols-3">
          <div className="rounded-lg bg-[var(--bg-subtle)] p-3.5">
            <div className="font-mono text-xs text-[var(--text-muted)]">{isRu ? 'Итоговая экономия счёта' : 'Net Total Bill Savings'}</div>
            <div
              className="mt-1 font-mono text-2xl font-bold tabular-nums"
              style={{ color: roi.totalSavingsPct >= 0 ? 'var(--color-hit)' : 'var(--color-drift)' }}
            >
              {roi.totalSavingsPct >= 0 ? '+' : ''}
              {roi.totalSavingsPct.toLocaleString(numLocale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%
            </div>
            <div className="mt-1 font-mono text-xs text-[var(--text-secondary)]">
              {isRu ? 'Потолок (если input = $0): ' : 'Ceiling (if input = $0): '}
              <strong>{roi.maxPossibleSavingsPct.toLocaleString(numLocale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%</strong>
            </div>
          </div>

          <div className="rounded-lg bg-[var(--bg-subtle)] p-3.5">
            <div className="font-mono text-xs text-[var(--text-muted)]">
              {roi.monthlyDeltaUsd >= 0
                ? isRu
                  ? 'Экономия в месяц'
                  : 'Monthly Savings'
                : isRu
                  ? 'Переплата в месяц'
                  : 'Monthly Extra Cost'}
            </div>
            <div
              className="mt-1 font-mono text-2xl font-bold tabular-nums"
              style={{ color: roi.monthlyDeltaUsd >= 0 ? 'var(--color-hit)' : 'var(--color-drift)' }}
            >
              {roi.monthlyDeltaUsd >= 0 ? '$' : '+$'}
              {Math.abs(roi.monthlyDeltaUsd).toLocaleString(numLocale, { maximumFractionDigits: 0 })}
            </div>
            <div className="mt-1 font-mono text-xs text-[var(--text-secondary)] tabular-nums">
              ${roi.uncachedReqCost.toLocaleString(numLocale, { minimumFractionDigits: 4, maximumFractionDigits: 4 })} → $
              {roi.cachedReqCost.toLocaleString(numLocale, { minimumFractionDigits: 4, maximumFractionDigits: 4 })} / req
            </div>
          </div>

          <div className="rounded-lg bg-[var(--bg-subtle)] p-3.5">
            <div className="font-mono text-xs text-[var(--text-muted)]">
              {isRu ? 'Структура итогового счёта (после кэша)' : 'Post-Cache Bill Split'}
            </div>
            <div className="mt-2 h-3 w-full overflow-hidden rounded-full bg-[var(--bg-surface)] flex">
              <div style={{ width: `${inputShareAfterCachePct}%`, backgroundColor: 'var(--color-evict)' }} />
              <div style={{ width: `${roi.outputShareAfterCachePct}%`, backgroundColor: 'var(--color-write)' }} />
            </div>
            <div className="mt-1.5 flex justify-between font-mono text-xs text-[var(--text-secondary)] tabular-nums">
              <span>Input {Math.round(inputShareAfterCachePct)}%</span>
              <span>Output {Math.round(roi.outputShareAfterCachePct)}%</span>
            </div>
          </div>
        </div>

        {/* Inspectable Per-Request Token & Price Ledger */}
        <div className="mt-3 rounded-lg bg-[var(--bg-subtle)] p-3.5 font-mono text-xs text-[var(--text-secondary)] tabular-nums">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>
              {isRu ? 'Тариф: ' : 'Prices: '}
              <strong className="text-[var(--text-primary)]">
                ${priceIn.toLocaleString(numLocale)} / ${priceOut.toLocaleString(numLocale)}
              </strong>{' '}
              {isRu ? 'за 1M (in/out)' : 'per 1M (in/out)'}
            </span>
            <span>
              {isRu ? 'Расчётная доля чтений: ' : 'Modeled read share: '}
              <strong className="text-[var(--text-primary)]">
                {roi.observedReadSharePct.toLocaleString(numLocale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%
              </strong>
            </span>
          </div>
          <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[var(--text-muted)]">
            <span>
              {isRu ? 'Обычный in: ' : 'Ordinary in: '}
              {Math.round(roi.ordinaryInputTokens).toLocaleString(numLocale)} tok (${roi.ordinaryInputCost.toLocaleString(numLocale, { minimumFractionDigits: 5, maximumFractionDigits: 5 })})
            </span>
            <span>
              {isRu ? 'Запись: ' : 'Write: '}
              {Math.round(roi.writtenInputTokens).toLocaleString(numLocale)} tok (${roi.writtenInputCost.toLocaleString(numLocale, { minimumFractionDigits: 5, maximumFractionDigits: 5 })})
            </span>
            <span>
              {isRu ? 'Чтение: ' : 'Read: '}
              {Math.round(roi.readInputTokens).toLocaleString(numLocale)} tok (${roi.readInputCost.toLocaleString(numLocale, { minimumFractionDigits: 5, maximumFractionDigits: 5 })})
            </span>
            <span>
              Output: {outputTokens.toLocaleString(numLocale)} tok (${roi.outputCost.toLocaleString(numLocale, { minimumFractionDigits: 5, maximumFractionDigits: 5 })})
            </span>
          </div>
        </div>
    </FigureStage>
  );
}
