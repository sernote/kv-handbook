import { useMemo, useState } from 'react';
import { AlertCircle, Braces, CircleHelp, EqualNot, LockKeyhole } from 'lucide-react';
import type { Locale } from '@/i18n';
import FigureStage, { Choices } from '@/components/figures/FigureStage';
import { EXAMPLE_RATES, USAGE_PRESETS, analyzeUsageJson } from '@/lib/usage-auditor';

export default function UsageJsonAuditor({ locale }: { locale: Locale }) {
  const ru = locale === 'ru';
  const [raw, setRaw] = useState(USAGE_PRESETS[0].json);
  const [price, setPrice] = useState(false);
  const audit = useMemo(() => analyzeUsageJson(raw, price ? EXAMPLE_RATES : undefined), [raw, price]);
  const preset = USAGE_PRESETS.find((p) => p.json === raw)?.id ?? 'custom';
  const n = (x: number | null) => (x === null ? '—' : x.toLocaleString(locale));
  const valid = audit.hitRatePct !== null;
  const main = audit.hitRatePct?.toLocaleString(locale, { maximumFractionDigits: 1 });
  const denominator =
    audit.denominatorKind === 'additive'
      ? 'input + read + write'
      : audit.denominatorKind === 'partition'
        ? 'hit + miss'
        : ru
          ? 'чтения уже учтены'
          : 'reads included';
  const buckets = [
    [ru ? 'Обычный вход' : 'Regular input', audit.uncachedInput, 'orange'],
    [ru ? 'Запись' : 'Cache writes', audit.cacheWrite, 'purple'],
    [ru ? 'Чтение' : 'Cache reads', audit.cachedRead, 'blue'],
  ] as const;
  const ErrorIcon =
    audit.status === 'invalid' ? AlertCircle : audit.status === 'undefined' ? EqualNot : CircleHelp;
  const reason = {
    'invalid-counters': ru ? 'Ошибка в счётчиках' : 'Invalid counts',
    'invalid-json': ru ? 'Ошибка в JSON' : 'Invalid JSON',
    unrecognized: ru ? 'Неизвестный формат' : 'Unknown format',
    'missing-telemetry': ru ? 'Недостаточно данных' : 'Missing data',
  };
  const error =
    audit.contract in reason ? reason[audit.contract as keyof typeof reason] : ru ? 'Пустой вход' : 'Empty input';
  return (
    <FigureStage
      locale={locale}
      id="tool-usage-auditor"
      title={ru ? 'Какая часть входа пришла из кэша?' : 'How much input came from cache?'}
      tabs={
        <Choices
          value={preset}
          label={ru ? 'Пример usage' : 'Usage example'}
          items={USAGE_PRESETS.map((p) => [p.id, p.label])}
          onSelect={(v) => setRaw(USAGE_PRESETS.find((p) => p.id === v)!.json)}
        />
      }
      narrative={ru ? audit.verdictRu : audit.verdictEn}
      caption={
        ru
          ? 'Формат определяем по именам полей. Совместимые API могут присылать одинаковые ключи. Для проверки сохраните провайдера и адрес метода рядом с usage.'
          : 'Field names identify the format. Compatible APIs can use the same keys. Keep provider and endpoint information alongside usage for verification.'
      }
    >
      <div className="usage-tool">
        <div>
          <label className="fig-label" htmlFor="usage-json-input">
            <Braces size={16} />
            {ru ? 'Вставьте JSON или измените числа' : 'Paste JSON or edit the values'}
          </label>
          <textarea
            id="usage-json-input"
            spellCheck={false}
            autoCapitalize="none"
            autoCorrect="off"
            rows={10}
            value={raw}
            aria-invalid={audit.status === 'invalid'}
            onChange={(e) => setRaw(e.currentTarget.value)}
          />
          <span className="usage-local">
            <LockKeyhole size={13} />
            {ru ? 'Разбор в браузере' : 'Parsed locally in this browser'}
          </span>
        </div>
        <div className="usage-result" role="status">
          {valid ? (
            <>
              <span className="fig-label">{audit.providerLabel}</span>
              <div className="usage-head">
                <strong>{main}%</strong>
                <span>
                  {n(audit.cachedRead)} / {n(audit.totalInput)}
                </span>
              </div>
              <div className="cost-track" aria-hidden="true">
                {buckets.map(([label, count, color]) => (
                  <span
                    key={label}
                    style={{
                      width: ((count ?? 0) * 100) / (audit.totalInput || 1) + '%',
                      background: `var(--${color})`,
                    }}
                  />
                ))}
              </div>
              <dl>
                {buckets.map(([label, count, color]) => (
                  <div key={label}>
                    <dt className={'fig-key ' + color}>{label}</dt>
                    <dd>{n(count)}</dd>
                  </div>
                ))}
                <div>
                  <dt>{ru ? 'Весь вход' : 'Total input'}</dt>
                  <dd>{n(audit.totalInput)}</dd>
                </div>
              </dl>
              <span className="fig-caption">{denominator}</span>
            </>
          ) : (
            <div className="usage-empty" data-over={audit.status === 'invalid'}>
              <ErrorIcon size={30} strokeWidth={1.65} />
              <b>{error}</b>
              {audit.totalInput !== null && (
                <span>
                  {ru ? 'Вход' : 'Input'} · {n(audit.totalInput)}
                </span>
              )}
              <span>{ru ? 'Доля чтений неизвестна' : 'Read fraction unavailable'}</span>
            </div>
          )}
        </div>
      </div>
      <div className="usage-price">
        <label>
          <input type="checkbox" checked={price} onChange={(e) => setPrice(e.target.checked)} />
          {ru ? 'Оценить цену входа на условном тарифе' : 'Estimate input cost at sample rates'}
        </label>
        {price && (
          <div>
            <span>
              {ru
                ? 'Чтение 0,1×. Запись 1,25×, для явно указанной части с TTL 1 ч — 2×.'
                : 'Reads at 0.1×, writes at 1.25×, with 2× for the explicitly reported one-hour portion.'}
            </span>
            <b>
              {audit.effectiveInputMult === null
                ? '—'
                : audit.effectiveInputMult.toLocaleString(locale, {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  }) + '×'}{' '}
              {ru ? 'от обычной цены' : 'of regular price'}
            </b>
          </div>
        )}
      </div>
    </FigureStage>
  );
}
