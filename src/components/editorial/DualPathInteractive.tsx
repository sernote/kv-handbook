import { useState } from 'react';
import type { Locale } from '@/i18n';
import Hardware from '@/components/figures/Hardware';
import FigureStage, { Choices } from '@/components/figures/FigureStage';
import ScrubControls, { usePlayback } from '@/components/figures/ScrubControls';

type Mode = 'classic' | 'dualpath';

export default function DualPathInteractive({ locale }: { locale: Locale }) {
  const ru = locale === 'ru';
  const [mode, setMode] = useState<Mode>('classic');
  const [step, setStep] = useState(0);
  const { stageRef, playing, toggle, pause } = usePlayback(() => setStep((s) => (s + 1) % 4), 2300);
  const dual = mode === 'dualpath';
  const reads = dual ? ['A', 'B', 'A', 'B'] : ['A', 'A', 'A', 'A'];
  const path = reads[step];
  const request = ru ? 'Запрос' : 'Request';
  return (
    <FigureStage
      locale={locale}
      stageRef={stageRef}
      id="fig-dualpath"
      title={ru ? 'Как KV попадает на prefill-GPU?' : 'How does KV reach the prefill GPU?'}
      tabs={
        <Choices<Mode>
          label={ru ? 'Схема чтения' : 'Read path'}
          value={mode}
          onSelect={(m) => {
            pause();
            setMode(m);
            setStep(m === 'dualpath' ? 1 : 0);
          }}
          items={[
            ['classic', ru ? 'Классический PD' : 'Classic PD'],
            ['dualpath', 'DeepSeek DualPath'],
          ]}
        />
      }
      controls={
        <ScrubControls
          min={0}
          max={3}
          value={step}
          onChange={(s) => {
            pause();
            setStep(s);
          }}
          locale={locale}
          unitLabel={request + ' ' + (step + 1) + ' / 4'}
          isPlaying={playing}
          onTogglePlay={toggle}
        />
      }
      narrative={
        path === 'B' ? (
          ru ? (
            <>
              <b>Путь B.</b> Сетевая карта decode-узла читает KV из хранилища. По RDMA блоки уходят на prefill-GPU.
              Карта хранилища на prefill-узле для этого запроса свободна.
            </>
          ) : (
            <>
              <b>Path B.</b> The decode node reads KV over its storage NIC and forwards it to the prefill GPU via
              RDMA. The prefill node’s storage NIC is free for this request.
            </>
          )
        ) : ru ? (
          <>
            <b>Путь A.</b> Prefill-узел читает KV напрямую через свою сетевую карту.{' '}
            {dual
              ? 'Для следующего чтения планировщик может выбрать другой узел.'
              : 'Все четыре чтения проходят через неё, хотя на decode-узле есть такая же карта.'}
          </>
        ) : (
          <>
            <b>Path A.</b> The prefill node reads KV directly over its own storage NIC.{' '}
            {dual
              ? 'The scheduler can use a different node for the next read.'
              : 'All four reads go through it, leaving the decode node’s storage NIC idle.'}
          </>
        )
      }
      caption={
        ru
          ? 'Показаны четыре запроса. Числа у карт — номера запросов. В примере DualPath чередует пути, в реальной системе выбор зависит от очередей. По числу чтений нельзя определить загрузку сети.'
          : 'Four illustrative requests. Numbers by the NICs identify requests. The example alternates paths, while a live scheduler accounts for queues. Read counts do not measure network utilization.'
      }
    >
      <div className="dual" data-path={path} data-dual={dual}>
        <svg
          key={mode + step + 'w'}
          className="dual-wide"
          viewBox="0 0 1000 400"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <g className="wire-a">
            <path pathLength={1} d="M205 184H261Q280 184 280 162V94Q280 76 300 76H402" />
            <path pathLength={1} d="M592 76H754Q766 76 766 88V162Q766 184 786 184H800" />
          </g>
          <g className="wire-b">
            <path pathLength={1} d="M205 184H261Q280 184 280 206V253Q280 272 300 272H402" />
            <path pathLength={1} d="M592 272H752Q766 272 766 258V203Q766 184 786 184H800" />
          </g>
        </svg>
        <svg
          key={mode + step + 'n'}
          className="dual-narrow"
          viewBox="0 0 400 500"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <g className="wire-a">
            <path pathLength={1} d="M200 119V133H110Q91 133 91 150V172" />
            <path pathLength={1} d="M91 320V354Q91 369 106 369H184Q200 369 200 386V399" />
          </g>
          <g className="wire-b">
            <path pathLength={1} d="M200 119V133H290Q309 133 309 150V172" />
            <path pathLength={1} d="M309 320V354Q309 369 294 369H216Q200 369 200 386V399" />
          </g>
        </svg>
        <div className="dual-origin">
          <Hardware device="nvme" />
          <b>{ru ? 'Хранилище KV' : 'KV store'}</b>
        </div>
        {['A', 'B'].map((p) => (
          <div className={'dual-nic nic-' + p} key={p} data-live={p === path}>
            <Hardware device="nic" />
            <b>
              <span>{p}</span> {p === 'A' ? 'PE' : 'DE'} Storage NIC
            </b>
            <div className="dual-reads">
              {reads.map(
                (assigned, i) =>
                  assigned === p && (
                    <button
                      key={i}
                      type="button"
                      aria-pressed={i === step}
                      aria-label={i + 1 + ' · ' + request + ' · ' + p}
                      onClick={() => {
                        pause();
                        setStep(i);
                      }}
                    >
                      {i + 1}
                    </button>
                  ),
              )}
              {!dual && p === 'B' && <span>{ru ? 'нет чтений' : 'no reads'}</span>}
            </div>
          </div>
        ))}
        <div className="dual-dest">
          <Hardware device="gpu" />
          <b>Prefill GPU</b>
        </div>
        <span className="dual-rdma">RDMA</span>
        <span className="dual-arrow a" />
        <span className="dual-arrow b" />
        <span className="dual-arrow dest" />
      </div>
    </FigureStage>
  );
}
