import { useState } from 'react';
import type { Locale } from '@/i18n';
import FigureStage, { Choices } from './FigureStage';

const queries = Array.from({ length: 8 }, (_, i) => i);
const heads = { MHA: 8, GQA: 2, MQA: 1 };
type Layout = keyof typeof heads;

// One token in one attention layer. Edges indicate sharing, not data-flow direction.
export default function AttentionHeads({ locale }: { locale: Locale }) {
  const ru = locale === 'ru';
  const [mode, setMode] = useState<Layout>('GQA');
  const [precision, setPrecision] = useState(2);
  const [selected, setSelected] = useState(2);
  const pairs = heads[mode];
  const groupSize = queries.length / pairs;
  const groupOf = (i: number) => Math.floor(i / groupSize);
  const group = groupOf(selected);
  const bytes = (v: number) => v.toLocaleString(locale) + (ru ? ' Б' : ' B');
  const perPair = 2 * 128 * precision;
  const queriesInGroup =
    groupSize === 1 ? 'Q' + (selected + 1) : `Q${group * groupSize + 1}–Q${(group + 1) * groupSize}`;
  const note =
    mode === 'MHA'
      ? ru
        ? 'У каждой головы своя пара K и V. Для одного токена приходится хранить восемь пар.'
        : 'Each query head uses its own key and value. Each token needs eight stored pairs.'
      : ru
        ? `Для ${queriesInGroup} достаточно одной пары K и V. Число голов запроса осталось прежним, а объём KV в ${groupSize} ${groupSize === 4 ? 'раза' : 'раз'} меньше, чем у MHA.`
        : `${queriesInGroup} share one key and value pair. The query head count is unchanged. KV storage is 1/${groupSize} of MHA at the same precision.`;
  return (
    <FigureStage
      id="fig-heads"
      locale={locale}
      title={ru ? 'Сколько пар K и V нужно восьми головам?' : 'How many KV pairs do eight query heads need?'}
      settingsToggle={
        <Choices
          label={ru ? 'Формат KV' : 'KV format'}
          value={precision}
          onSelect={setPrecision}
          items={[
            [2, 'BF16'],
            [1, 'FP8'],
          ]}
        />
      }
      tabs={
        <Choices<Layout>
          value={mode}
          onSelect={setMode}
          label={ru ? 'Тип внимания' : 'Attention type'}
          items={[
            ['MHA', 'MHA · 8 KV'],
            ['GQA', 'GQA · 2 KV'],
            ['MQA', 'MQA · 1 KV'],
          ]}
        />
      }
      narrative={note}
      caption={
        ru
          ? 'Условный слой, один токен, по 128 чисел в K и V. Линии показывают, какие головы работают с одной парой. Учитываем только данные векторов без служебной памяти и коэффициентов квантизации.'
          : 'One illustrative layer and token, with 128 elements each in K and V. Lines link heads to shared pairs. Only vector data is counted, excluding metadata and quantization scales.'
      }
    >
      <div className="head-lab">
        <div className="fig-label">{ru ? 'Выберите голову запроса' : 'Select a query head'}</div>
        <div className="head-queries">
          {queries.map((i) => (
            <button
              type="button"
              key={i}
              aria-pressed={selected === i}
              onClick={() => setSelected(i)}
              data-on={groupOf(i) === group}
              aria-label={`Q${i + 1} · K${groupOf(i) + 1} V${groupOf(i) + 1}`}
            >
              Q{i + 1}
            </button>
          ))}
        </div>
        <svg
          key={mode}
          viewBox="0 0 800 94"
          width="100%"
          height="94"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {queries.map((i) => {
            const start = i * 100 + 50;
            const end = (groupOf(i) + 0.5) * groupSize * 100;
            return (
              <path
                key={i}
                d={`M${start} 0C${start} 54 ${end} 36 ${end} 94`}
                vectorEffect="non-scaling-stroke"
                fill="none"
                data-on={groupOf(i) === group}
                data-pick={i === selected}
              />
            );
          })}
        </svg>
        <div className="head-pairs" style={{ gridTemplateColumns: 'repeat(' + pairs + ',1fr)' }}>
          {queries.slice(0, pairs).map((i) => (
            <div key={i} data-on={group === i}>
              <span>K{i + 1}</span>
              <span>V{i + 1}</span>
            </div>
          ))}
        </div>
        <div className="fig-label">{ru ? 'В кэше на один токен и слой' : 'In cache per token and layer'}</div>
        <div className="head-size">
          <span>
            {pairs} × (128 + 128) × {bytes(precision)}
          </span>
          <b>{bytes(pairs * perPair)}</b>
        </div>
        <div className="head-meter" aria-hidden="true">
          {queries.map((i) => (
            <div key={i}>
              <i style={{ width: Math.max(0, Math.min(1, (pairs * precision) / 2 - i)) * 100 + '%' }} />
            </div>
          ))}
        </div>
        <div className="head-limit">MHA · BF16 · {bytes(8 * 2 * 128 * 2)}</div>
      </div>
    </FigureStage>
  );
}
