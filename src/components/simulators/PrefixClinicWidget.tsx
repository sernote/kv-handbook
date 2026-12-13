import { useMemo, useState } from 'react';
import type { Locale } from '@/i18n';
import clinicData from '@/data/clinic-responses-demo.json';
import { analyzeClinicStep } from '@/lib/phase3-simulators-math';
import FigureStage from '@/components/figures/FigureStage';
import ScrubControls, { usePlayback } from '@/components/figures/ScrubControls';

function Diff({ line, column }: { line: string; column: number }) {
  const start = Math.max(0, column - 18);
  const end = column + 19;
  return (
    <code dir="ltr">
      {start > 0 && '…'}
      {line.slice(start, column)}
      <mark>{line[column] ?? '↵'}</mark>
      {line.slice(column + 1, end)}
      {line.length > end && '…'}
    </code>
  );
}

export default function PrefixClinicWidget({ locale }: { locale: Locale }) {
  const ru = locale === 'ru';
  const [index, setIndex] = useState(0);
  const { steps } = clinicData;
  const analyses = useMemo(() => steps.map(analyzeClinicStep), []);
  const { stageRef, playing, pause, toggle } = usePlayback(() => setIndex((i) => (i + 1) % steps.length), 4000);
  const select = (i: number) => {
    pause();
    setIndex(i);
  };
  const fmt = (v: number) => v.toLocaleString(locale);
  const a = analyses[index];
  const labels = ru
    ? ['Исходный JSON', 'Метаданные в конец', 'Порядок tools', 'Набор tools', 'Схема без ID', 'Общий ключ']
    : ['Original JSON', 'Metadata last', 'Tool order', 'Tool set', 'Schema without ID', 'Shared key'];
  const notes = ru
    ? [
        'Время и request_id меняются в начале instructions. Вынесем их в конец input, после общей части.',
        'Теперь инструкции совпадают. Следующее различие в порядке инструментов. Отсортируем tools по имени.',
        'В запросе B нет пятого инструмента write_report. Оставим список стабильным, а права проверим при вызове.',
        'Инструменты совпали. В схему text.format.schema попал request_id. Уберём его из const.',
        'Схема совпадает. В ключ маршрутизации попал номер запроса. Выберем общий ключ для этого сценария внутри одного тенанта.',
        'Внутри одного тенанта теперь различается только input. Фактическое чтение кэша проверяем по usage провайдера.',
      ]
    : [
        'The timestamp and request_id change at the start of instructions. Move them into input after the shared text.',
        'The instructions now match. The tool order differs. Sort tools by name.',
        'Request B lacks the fifth tool, write_report. Keep the list stable and check permissions when calling the tool.',
        'The tool sets now match. The request ID appears in text.format.schema. Remove it from const.',
        'The schemas match. A request ID is still part of the routing key. Use a common key for this workload within the same tenant.',
        'Only input differs within this tenant. Check provider usage counters for actual cache reads.',
      ];
  const bytes = ru ? 'Б' : 'B';
  const line = ru ? 'строка' : 'line';
  return (
    <FigureStage
      id="sim-clinic"
      locale={locale}
      stageRef={stageRef}
      title={ru ? 'Где впервые расходятся два запроса?' : 'Where do the two requests first diverge?'}
      settingsToggle={
        <span className="fig-caption">
          {clinicData.endpoint} · {clinicData.model}
        </span>
      }
      controls={
        <ScrubControls
          value={index}
          min={0}
          max={steps.length - 1}
          onChange={select}
          locale={locale}
          isPlaying={playing}
          onTogglePlay={toggle}
          unitLabel={(ru ? 'Шаг ' : 'Step ') + index + ' / ' + (steps.length - 1)}
        />
      }
      narrative={notes[index]}
      caption={
        ru
          ? 'Сравниваем две записи JSON в UTF-8 с отступом в два пробела. Процент — доля байтов запроса A до первого расхождения. Этот тест помогает найти изменения при сборке запроса. Доля токенов из кэша может быть другой.'
          : 'Two UTF-8 JSON examples serialized with two-space indentation. The percentage is the share of request A bytes before the first difference. This tests request stability. The actual token cache fraction may differ.'
      }
    >
      <div className="fix-steps">
        <div className="fig-label">
          <span>{ru ? 'Изменение' : 'Change'}</span>
          <span>{ru ? 'Общее начало' : 'Common prefix'}</span>
          <span>UTF-8</span>
          <span>%</span>
        </div>
        {analyses.map((item, i) => (
          <button type="button" aria-pressed={i === index} key={steps[i].file} onClick={() => select(i)}>
            <span>
              <b>{'0' + i}</b>
              {labels[i]}
            </span>
            <span className="fix-track" aria-hidden="true">
              <i style={{ width: (100 * item.commonPrefixBytes) / item.totalBytesA + '%' }} />
            </span>
            <span>
              {fmt(item.commonPrefixBytes)} {bytes}
            </span>
            <span>{item.matchPct}%</span>
          </button>
        ))}
      </div>
      <div className="fix-source">
        <div className="fix-head">
          <b>{a.firstDiffKey}</b>
          <span>
            {line} {a.firstDiffLine} · {ru ? 'байт' : 'byte'} {fmt(a.commonPrefixBytes + 1)}
          </span>
        </div>
        {[a.snippetLinesA, a.snippetLinesB].map((lines, i) => (
          <div className="fix-diff" key={i}>
            <b>{i === 0 ? 'A' : 'B'}</b>
            <Diff line={lines[a.diffLineIdxInSnippet]} column={a.diffCharCol} />
          </div>
        ))}
        <details
          className="fix-context"
          onToggle={(e) => {
            if (e.currentTarget.open) pause();
          }}
        >
          <summary>{ru ? 'Показать соседние строки' : 'Show surrounding lines'}</summary>
          <div>
            {[a.snippetLinesA, a.snippetLinesB].map((lines, i) => (
              <div key={i}>
                <b>
                  {ru ? 'Запрос ' : 'Request '}
                  {i === 0 ? 'A' : 'B'} · {fmt(i === 0 ? a.totalBytesA : a.totalBytesB)} {bytes}
                </b>
                {lines.map((s, j) => (
                  <div key={j} data-diff={j === a.diffLineIdxInSnippet}>
                    <span>{a.startLine + j}</span>
                    <code>{s.length > 150 ? s.slice(0, 150) + '…' : s}</code>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </details>
      </div>
    </FigureStage>
  );
}
