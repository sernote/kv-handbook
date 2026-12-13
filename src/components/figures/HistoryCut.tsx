import { useState, type PointerEvent } from 'react';
import { Scissors } from 'lucide-react';
import type { Locale } from '@/i18n';
import { compareHistoryCut, HISTORY_SLICES, HISTORY_STRIDE } from '@/lib/phase3-simulators-math';
import FigureStage, { Choices } from './FigureStage';

const strips = Array.from({ length: HISTORY_SLICES }, (_, i) => i);
const last = strips.length - 1;

export default function HistoryCut({ locale }: { locale: Locale }) {
  const ru = locale === 'ru';
  const [index, select] = useState(19);
  const { previous, rewritten, edit, append } = compareHistoryCut(index);
  const number = (v: number) => v.toLocaleString(locale);
  const usd = (v: number) =>
    '$' + v.toLocaleString(locale, { maximumFractionDigits: 6, minimumFractionDigits: 6 });
  const factor = (edit.usd / append.usd).toLocaleString(locale, { maximumFractionDigits: 2 });
  const from = number(edit.read + 1);
  const to = number(edit.read + HISTORY_STRIDE);
  const range = from + '–' + to;
  const label = ru ? 'Удаляем токены' : 'Remove tokens';
  const rows = [
    [ru ? 'Только дописать' : 'Append only', append],
    [ru ? 'Вырезать и дописать' : 'Cut and append', edit],
  ] as const;

  function point(e: PointerEvent<SVGSVGElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    select(Math.max(0, Math.min(last, Math.floor((HISTORY_SLICES * (e.clientX - box.left)) / box.width))));
  }

  const note = rewritten ? (
    ru ? (
      <>
        За вырезанным фрагментом осталось <b>{number(rewritten)} токенов</b>. Их текст тот же, но начало запроса
        изменилось. Снова платим за запись. Стоимость входа выросла в <b>{factor} раза</b> по сравнению с простым
        добавлением.
      </>
    ) : (
      <>
        The <b>{number(rewritten)} tokens</b> after the cut still have the same text. Their prefix has changed, so
        they incur a new write. Input now costs <b>{factor}×</b> as much as appending alone.
      </>
    )
  ) : ru ? (
    <>
      Убрали последние 500 токенов. Все оставшиеся токены сохранили свой префикс. Записываем только новый ход и
      экономим на чтении удалённого фрагмента.
    </>
  ) : (
    <>
      The last 500 tokens are gone. Every remaining token keeps its prefix. Only the new turn incurs a write, and
      we save the cost of reading the deleted text.
    </>
  );

  return (
    <FigureStage
      id="fig-history"
      locale={locale}
      title={ru ? 'Что меняет удаление 500 токенов?' : 'What happens when we cut 500 tokens?'}
      tabs={
        <Choices
          value={index}
          label={ru ? 'Где вырезаем' : 'Cut position'}
          onSelect={select}
          items={[
            [0, ru ? 'В начале' : 'Start'],
            [19, ru ? 'В середине' : 'Middle'],
            [last, ru ? 'В конце' : 'End'],
          ]}
        />
      }
      narrative={note}
      caption={
        ru
          ? 'В обоих случаях добавляем 500 новых токенов. Позиции считаем с единицы. В модели совпавший префикс доступен без округления по блокам. Учитываем только вход. За миллион токенов чтение стоит $0,30, запись $3,75.'
          : 'Both options add 500 new tokens. Positions start at one. The model reuses an exact prefix without rounding to cache blocks. Input only, with reads at $0.30 and writes at $3.75 per million tokens.'
      }
    >
      <div className="cut-control">
        <label htmlFor="history-cut">
          <Scissors size={16} />
          {label} <b>{range}</b>
        </label>
        <input
          type="range"
          id="history-cut"
          min={0}
          max={last}
          value={index}
          aria-valuetext={range}
          onChange={(e) => select(Number(e.target.value))}
        />
      </div>
      <div className="cut-ruler fig-label">
        <span>
          {ru ? 'Прошлый ход' : 'Last turn'} · {number(previous)}
        </span>
        <span>
          {ru ? 'Ячейка' : 'One cell'} = {HISTORY_STRIDE}
        </span>
      </div>
      <svg
        className="cut-flow"
        viewBox={`0 0 ${HISTORY_SLICES * 20} 118`}
        preserveAspectRatio="none"
        width="100%"
        height="118"
        aria-hidden="true"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          point(e);
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) point(e);
        }}
      >
        {strips.map((i) => {
          const removed = i === index;
          const before = i < index;
          const x = i * 20 + 1;
          const next = before ? x : x - 20;
          return (
            <g key={i}>
              {!removed && (
                <path
                  d={`M${x} 25c0 35 ${next - x} 33 ${next - x} 68h18c0-35 ${x - next}-33 ${x - next}-68Z`}
                  fill={before ? 'var(--blue)' : 'var(--orange)'}
                  fillOpacity={before ? 0.13 : 0.2}
                />
              )}
              <rect
                x={x}
                y={0}
                width={18}
                height={26}
                rx={3}
                fill={removed ? 'var(--rose)' : before ? 'var(--blue)' : 'var(--neutral)'}
              />
              {removed ? (
                <path
                  d={`M${x + 4} 8l10 10m0-10-10 10`}
                  fill="none"
                  stroke="var(--bg-surface)"
                  strokeWidth={2.4}
                />
              ) : (
                <rect
                  x={next}
                  y={92}
                  width={18}
                  height={26}
                  rx={3}
                  fill={before ? 'var(--blue)' : 'var(--orange)'}
                />
              )}
            </g>
          );
        })}
        <rect x={last * 20 + 1} y={92} width={18} height={26} rx={3} fill="var(--purple)" />
      </svg>
      <div className="fig-label cut-after">
        {ru ? 'Следующий ход после правки' : 'Next turn after the cut'} · {number(edit.total)}
      </div>
      <div className="fig-legend cut-key">
        <span className="fig-key">
          {ru ? 'Читаем' : 'Reuse'} <b>{number(edit.read)}</b>
        </span>
        <span className="fig-key orange">
          {ru ? 'Переписываем' : 'Rewrite'} <b>{number(rewritten)}</b>
        </span>
        <span className="fig-key purple">
          {ru ? 'Новый ход' : 'New turn'} <b>{number(HISTORY_STRIDE)}</b>
        </span>
      </div>
      <div className="cut-table" aria-live="polite">
        <div className="fig-label">
          <span>{ru ? 'Действие' : 'Action'}</span>
          <span>{ru ? 'Вход' : 'Input'}</span>
          <span>{ru ? 'Чтение' : 'Read'}</span>
          <span>{ru ? 'Запись' : 'Write'}</span>
          <span>{ru ? 'Цена входа' : 'Input cost'}</span>
        </div>
        {rows.map(([name, item]) => (
          <div key={name}>
            <span>{name}</span>
            <span>{number(item.total)}</span>
            <span>{number(item.read)}</span>
            <span>{number(item.write)}</span>
            <b>{usd(item.usd)}</b>
          </div>
        ))}
      </div>
    </FigureStage>
  );
}
