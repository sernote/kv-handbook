import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import type { Locale } from '@/i18n';
import FigureStage, { Choices } from './FigureStage';

export default function PagePacking({ locale }: { locale: Locale }) {
  const ru = locale === 'ru';
  const [offset, setOffset] = useState(0);
  const bytes = ru ? 'Б' : 'B';
  const split = offset !== 0;
  return (
    <FigureStage
      id="fig-pages"
      locale={locale}
      title={ru ? 'Как 16 токенов помещаются на одну страницу?' : 'How do 16 tokens fit in one page?'}
      tabs={
        <Choices
          value={offset}
          label={ru ? 'Смещение блока' : 'Block offset'}
          onSelect={setOffset}
          items={[
            [0, ru ? 'По границе' : 'Aligned'],
            [1, '+256 ' + bytes],
            [8, ru ? '+2 КиБ' : '+2 KiB'],
            [15, '+3 840 ' + bytes],
          ]}
        />
      }
      narrative={
        split ? (
          ru ? (
            <>
              На второй странице тоже есть данные блока (<b>{offset} из 16</b> токенов). Чтобы получить 4 КиБ
              данных, придётся прочитать <b>8 КиБ</b>.
            </>
          ) : (
            <>
              The next page holds <b>{offset} of the 16</b> tokens. Fetching 4 KiB of data now requires reading{' '}
              <b>8 KiB</b>.
            </>
          )
        ) : ru ? (
          <>
            Блок начинается на границе страницы и занимает её целиком. Одно чтение даёт ровно <b>4 КиБ</b> нужных
            данных.
          </>
        ) : (
          <>
            The block starts at a page boundary and fills the page. One read returns exactly <b>4 KiB</b> of useful
            data.
          </>
        )
      }
      caption={
        ru
          ? 'Формат MFlashKV для одного слоя. Мелкая ячейка — один байт, квадрат с номером — один токен. Для сравнения считаем, что накопитель читает целые страницы по 4 КиБ. Смещение условное.'
          : 'MFlashKV layout for one layer. One small cell per byte, one numbered square per token. This example assumes full 4 KiB page reads and uses hypothetical offsets.'
      }
    >
      <div className="page-packing">
        <div className="packing-vector">
          <div className="fig-label">{ru ? 'Один токен' : 'One token'} · FP8</div>
          <div className="packing-cells" aria-hidden="true">
            {Array.from({ length: 256 }, (_, i) => (
              <i key={i} />
            ))}
          </div>
          <div className="fig-legend">
            <span className="fig-key purple">RoPE · 64 {bytes}</span>
            <span className="fig-key">Value · 192 {bytes}</span>
          </div>
        </div>
        <span className="packing-times">
          × 16 <ArrowRight size={22} />
        </span>
        {[0, 1].map((page) => {
          const tokens = page ? offset : 16 - offset;
          return (
            <div key={page} className="packing-page" data-active={!!tokens}>
              <div className="fig-label">
                {ru ? 'Страница' : 'Page'} {page ? 'B' : 'A'} · {ru ? '4 КиБ' : '4 KiB'}
              </div>
              <div className="packing-block" aria-hidden="true">
                {Array.from({ length: 16 }, (_, i) => {
                  const n = page * 16 + i - offset + 1;
                  return (
                    <span key={i} data-filled={n > 0 && n <= 16}>
                      {n > 0 && n <= 16 && n}
                    </span>
                  );
                })}
              </div>
              <div className="packing-count">
                {tokens ? (
                  <>
                    <b>
                      {tokens} × 256 {bytes}
                    </b>
                    <br />
                    {ru ? 'читаем 4 КиБ' : 'read 4 KiB'}
                  </>
                ) : (
                  <>
                    {ru ? 'Нет данных блока' : 'No block data'}
                    <br />
                    {ru ? 'пропускаем' : 'skip'}
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </FigureStage>
  );
}
