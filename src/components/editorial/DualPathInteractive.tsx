import { useEffect, useRef, useState } from 'react';
import type { Locale } from '@/i18n';
import FigureStage from '@/components/figures/FigureStage';
import ScrubControls from '@/components/figures/ScrubControls';
import { useAutoPlayOnView } from '@/components/figures/useAutoPlayOnView';

interface Props {
  locale: Locale;
}

type Mode = 'classic' | 'dualpath';

export default function DualPathInteractive({ locale }: Props) {
  const isRu = locale === 'ru';
  const [mode, setMode] = useState<Mode>('classic'); // Start on dramatic PE NIC 100% bottleneck!
  const [packetStep, setPacketStep] = useState<number>(0); // 0..3 -> Req 1..4
  const [flowPhase, setFlowPhase] = useState<number>(0.55); // 0..1 smooth 60fps packet progress
  const [isPlaying, setIsPlaying] = useState(false);
  const stageRef = useRef<HTMLElement | null>(null);

  const { markUserInteracted } = useAutoPlayOnView(stageRef, {
    onAutoState: (shouldPlay) => setIsPlaying(shouldPlay),
  });

  useEffect(() => {
    if (!isPlaying) return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setIsPlaying(false);
      return;
    }

    let rafId = 0;
    let lastTs = performance.now();
    let acc = packetStep + flowPhase;

    const tick = (now: number) => {
      const dt = Math.min(80, Math.max(0, now - lastTs));
      lastTs = now;
      acc = (acc + dt / 1300) % 4;
      const nextStep = Math.floor(acc);
      setPacketStep(nextStep);
      setFlowPhase(acc - nextStep);
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying]);

  const isDual = mode === 'dualpath';
  const reqNum = packetStep + 1;
  const usesPathB = isDual && packetStep % 2 === 1;

  const narrative = isDual
    ? usesPathB
      ? isRu
        ? `Запрос #${reqNum} идёт по Пути B: свободная DE Storage NIC читает KV и перебрасывает его в Prefill по RDMA — обе NIC на 50%.`
        : `Req #${reqNum} takes Path B: idle DE Storage NIC reads KV and relays it to Prefill over RDMA — balancing both NICs at 50%.`
      : isRu
        ? `Запрос #${reqNum} идёт по Пути A напрямую через PE Storage NIC — суммарная полоса чтения удваивается на потоке.`
        : `Req #${reqNum} takes Path A directly through PE Storage NIC — doubling aggregate storage-read bandwidth across the stream.`
    : isRu
      ? `Запрос #${reqNum} встаёт в общую очередь PE Storage NIC (100% затор): GPU ждут загрузку KV, пока DE NIC полностью простаивает (0%).`
      : `Req #${reqNum} queues on the saturated PE Storage NIC (100% bottleneck): prefill GPUs stall waiting for KV while DE NIC sits 0% idle.`;

  return (
    <FigureStage
      id="fig-dualpath"
      stageRef={stageRef}
      title={
        isRu
          ? 'Почему в агентских PD-кластерах забивается Storage NIC prefill-узлов?'
          : 'Why do prefill storage NICs saturate in agentic PD clusters?'
      }
      tabs={
        <>
          <button
            type="button"
            onClick={() => {
              markUserInteracted();
              setIsPlaying(false);
              setMode('classic');
            }}
            className={`cursor-pointer border-b-2 pb-2 font-sans text-xs font-medium transition ${
              !isDual
                ? 'border-[var(--color-drift)] font-semibold text-[var(--color-drift)]'
                : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            {isRu ? 'Классика PD (затор PE NIC 100%)' : 'Classic PD (PE NIC 100% Bottleneck)'}
          </button>
          <button
            type="button"
            onClick={() => {
              markUserInteracted();
              setIsPlaying(false);
              setMode('dualpath');
            }}
            className={`cursor-pointer border-b-2 pb-2 font-sans text-xs font-medium transition ${
              isDual
                ? 'border-[var(--color-hit)] font-semibold text-[var(--text-primary)]'
                : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            {isRu ? 'DeepSeek DualPath (50% / 50%)' : 'DeepSeek DualPath (50% / 50%)'}
          </button>
        </>
      }
      narrative={narrative}
      controls={
        <ScrubControls
          value={packetStep}
          min={0}
          max={3}
          onChange={(v) => {
            markUserInteracted();
            setIsPlaying(false);
            setPacketStep(v);
            setFlowPhase(0.55);
          }}
          isPlaying={isPlaying}
          onTogglePlay={() => {
            markUserInteracted();
            setIsPlaying((p) => !p);
          }}
          onStepPrev={() => {
            markUserInteracted();
            setIsPlaying(false);
            setPacketStep(Math.max(0, packetStep - 1));
            setFlowPhase(0.55);
          }}
          onStepNext={() => {
            markUserInteracted();
            setIsPlaying(false);
            setPacketStep(Math.min(3, packetStep + 1));
            setFlowPhase(0.55);
          }}
          unitLabel={`Req #${reqNum} / 4`}
          locale={locale}
        />
      }
      caption={
        isRu
          ? 'Рисунок 4.2 — Сравнение потока KV-чтений: классическая PD-дизагрегация перегружает PE Storage NIC, а DeepSeek DualPath делит поток между PE NIC и DE NIC → RDMA → PE.'
          : 'Figure 4.2 — KV read-path comparison: classic PD disaggregation saturates PE Storage NICs, while DeepSeek DualPath balances requests across PE NIC and DE NIC → RDMA → PE.'
      }
    >
      <svg
        viewBox="0 0 760 218"
        className="w-full h-auto select-none"
        role="img"
        aria-label={isRu ? 'Поток KV-пакетов в классическом PD и DeepSeek DualPath' : 'KV packet flow in Classic PD vs DeepSeek DualPath'}
      >
        <defs>
          <marker id="dp2-arrow-drift" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto">
            <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="var(--color-drift)" />
          </marker>
          <marker id="dp2-arrow-hit" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto">
            <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="var(--color-hit)" />
          </marker>
          <marker id="dp2-arrow-muted" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto">
            <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="var(--text-muted)" />
          </marker>
        </defs>

        {/* Left: External KV Pool */}
        <rect x={14} y={24} width={146} height={166} rx={8} fill="var(--bg-surface)" stroke="var(--border-strong)" strokeWidth="1.3" />
        <text x={87} y={56} textAnchor="middle" fill="var(--text-primary)" fontSize="11" fontFamily="JetBrains Mono, monospace" fontWeight="700">
          {isRu ? 'Внешний KV-пул' : 'External KV Pool'}
        </text>
        <text x={87} y={74} textAnchor="middle" fill="var(--text-muted)" fontSize="9.5" fontFamily="IBM Plex Sans, sans-serif">
          NVMe / DRAM / 3FS
        </text>
        {/* Micro KV block squares inside pool */}
        {[0, 1, 2, 3].map((i) => {
          const active = i === packetStep;
          return (
            <rect
              key={i}
              x={38 + i * 26}
              y={102}
              width={20}
              height={20}
              rx={3}
              fill={active ? (isDual ? 'var(--color-hit)' : 'var(--color-drift)') : 'var(--bg-subtle)'}
              stroke={active ? 'none' : 'var(--border-strong)'}
              strokeWidth="1"
            />
          );
        })}
        <text x={87} y={148} textAnchor="middle" fill="var(--text-muted)" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
          Req #{reqNum} KV
        </text>

        {/* Top Path: Pool -> PE Storage NIC */}
        <line
          x1={160}
          y1={64}
          x2={274}
          y2={64}
          stroke={!isDual ? 'var(--color-drift)' : !usesPathB ? 'var(--color-hit)' : 'var(--border-strong)'}
          strokeWidth={!isDual ? '2.6' : !usesPathB ? '2.2' : '1.2'}
          className={!isDual || !usesPathB ? 'kv-flow-animated' : undefined}
          markerEnd={!isDual ? 'url(#dp2-arrow-drift)' : !usesPathB ? 'url(#dp2-arrow-hit)' : 'url(#dp2-arrow-muted)'}
        />
        <text
          x={217}
          y={52}
          textAnchor="middle"
          fill={!isDual ? 'var(--color-drift)' : !usesPathB ? 'var(--color-hit)' : 'var(--text-muted)'}
          fontSize="9.5"
          fontFamily="JetBrains Mono, monospace"
          fontWeight="700"
        >
          {isDual ? `Req #${reqNum} → Path A` : isRu ? 'Все → PE NIC' : 'All → PE NIC'}
        </text>

        {/* Bottom Path: Pool -> DE Storage NIC */}
        <line
          x1={160}
          y1={148}
          x2={274}
          y2={148}
          stroke={usesPathB ? 'var(--color-hit)' : 'var(--border-strong)'}
          strokeWidth={usesPathB ? '2.2' : '1.2'}
          strokeDasharray={usesPathB ? undefined : '4 4'}
          className={usesPathB ? 'kv-flow-animated' : undefined}
          opacity={isDual ? 1 : 0.45}
          markerEnd={usesPathB ? 'url(#dp2-arrow-hit)' : undefined}
        />
        <text
          x={217}
          y={166}
          textAnchor="middle"
          fill={usesPathB ? 'var(--color-hit)' : 'var(--text-muted)'}
          fontSize="9.5"
          fontFamily="JetBrains Mono, monospace"
          fontWeight={usesPathB ? '700' : '500'}
        >
          {isDual ? (usesPathB ? `Req #${reqNum} → Path B` : 'Path B ready') : isRu ? 'DE NIC пуст' : 'DE NIC idle'}
        </text>

        {/* Middle Top: Prefill Node (PE) with Embedded NIC Meter */}
        <rect
          x={278}
          y={24}
          width={224}
          height={76}
          rx={8}
          fill="var(--bg-surface)"
          stroke={!isDual ? 'var(--color-drift)' : !usesPathB ? 'var(--color-hit)' : 'var(--border-strong)'}
          strokeWidth={!isDual || !usesPathB ? '1.8' : '1.2'}
        />
        <text x={294} y={47} fill="var(--text-primary)" fontSize="11" fontFamily="JetBrains Mono, monospace" fontWeight="700">
          {isRu ? 'Prefill-узел (PE)' : 'Prefill Node (PE)'}
        </text>
        <text
          x={488}
          y={47}
          textAnchor="end"
          fill={!isDual ? 'var(--color-drift)' : 'var(--color-hit)'}
          fontSize="10"
          fontFamily="JetBrains Mono, monospace"
          fontWeight="700"
        >
          NIC {isDual ? '50%' : '100%'}
        </text>
        {/* PE NIC progress bar */}
        <rect x={294} y={58} width={194} height={8} rx={4} fill="var(--bg-subtle)" />
        <rect
          x={294}
          y={58}
          width={isDual ? 97 : 194}
          height={8}
          rx={4}
          fill={isDual ? 'var(--color-hit)' : 'var(--color-drift)'}
          style={{ transition: 'width 320ms cubic-bezier(0.22, 1, 0.36, 1)' }}
        />
        <text x={294} y={84} fill="var(--text-muted)" fontSize="9.5" fontFamily="IBM Plex Sans, sans-serif">
          {isDual
            ? isRu
              ? 'читает Путь A, принимает Путь B'
              : 'reads Path A, receives Path B'
            : isRu
              ? 'GPU простаивают в ожидании KV'
              : 'GPUs stall waiting for KV reads'}
        </text>

        {/* Middle Bottom: Decode Node (DE) with Embedded NIC Meter */}
        <rect
          x={278}
          y={114}
          width={224}
          height={76}
          rx={8}
          fill="var(--bg-surface)"
          stroke={usesPathB ? 'var(--color-hit)' : 'var(--border-strong)'}
          strokeWidth={usesPathB ? '1.8' : '1.2'}
        />
        <text x={294} y={137} fill="var(--text-primary)" fontSize="11" fontFamily="JetBrains Mono, monospace" fontWeight="700">
          {isRu ? 'Decode-узел (DE)' : 'Decode Node (DE)'}
        </text>
        <text
          x={488}
          y={137}
          textAnchor="end"
          fill={isDual ? 'var(--color-hit)' : 'var(--text-muted)'}
          fontSize="10"
          fontFamily="JetBrains Mono, monospace"
          fontWeight="700"
        >
          NIC {isDual ? '50%' : '0%'}
        </text>
        {/* DE NIC progress bar */}
        <rect x={294} y={148} width={194} height={8} rx={4} fill="var(--bg-subtle)" />
        <rect
          x={294}
          y={148}
          width={isDual ? 97 : 0}
          height={8}
          rx={4}
          fill="var(--color-hit)"
          style={{ transition: 'width 320ms cubic-bezier(0.22, 1, 0.36, 1)' }}
        />
        <text x={294} y={174} fill="var(--text-muted)" fontSize="9.5" fontFamily="IBM Plex Sans, sans-serif">
          {isDual
            ? isRu
              ? 'читает Путь B → переброс в PE'
              : 'reads Path B → relays to PE'
            : isRu
              ? 'сетевая карта хранилища пуста'
              : 'storage NIC completely idle'}
        </text>

        {/* Right: RDMA Compute Fabric */}
        {isDual ? (
          <path
            d="M 502 152 L 548 152 L 548 62 L 508 62"
            fill="none"
            stroke={usesPathB ? 'var(--color-hit)' : 'var(--border-strong)'}
            strokeWidth={usesPathB ? '2.2' : '1.4'}
            className={usesPathB ? 'kv-flow-animated' : undefined}
            markerEnd={usesPathB ? 'url(#dp2-arrow-hit)' : 'url(#dp2-arrow-muted)'}
          />
        ) : (
          <line x1={502} y1={62} x2={566} y2={106} stroke="var(--text-muted)" strokeWidth="1.4" markerEnd="url(#dp2-arrow-muted)" />
        )}

        <rect x={570} y={62} width={176} height={90} rx={8} fill="var(--bg-surface)" stroke={usesPathB ? 'var(--color-hit)' : 'var(--border-strong)'} strokeWidth="1.3" />
        <text x={658} y={92} textAnchor="middle" fill={usesPathB ? 'var(--color-hit)' : 'var(--text-primary)'} fontSize="11" fontFamily="JetBrains Mono, monospace" fontWeight="700">
          RDMA Fabric
        </text>
        <text x={658} y={112} textAnchor="middle" fill="var(--text-secondary)" fontSize="9.5" fontFamily="IBM Plex Sans, sans-serif">
          {isDual ? (isRu ? 'переброс DE → PE' : 'relay DE → PE') : isRu ? 'перенос PE → DE' : 'transfer PE → DE'}
        </text>
        <text x={658} y={132} textAnchor="middle" fill="var(--text-muted)" fontSize="9" fontFamily="JetBrains Mono, monospace">
          InfiniBand / RoCE
        </text>

        {/* Smooth 60fps flying KV packet dot */}
        {(() => {
          const t = flowPhase;
          if (!usesPathB) {
            // Path A: Storage (160,64) -> PE NIC (274,64)
            const x = 160 + (274 - 160) * t;
            return (
              <circle
                cx={x}
                cy={64}
                r={5}
                fill={isDual ? 'var(--color-hit)' : 'var(--color-drift)'}
                stroke="var(--bg-page)"
                strokeWidth="1.5"
              />
            );
          }
          // Path B: leg 1 Storage->DE (0..0.5), leg 2 DE->RDMA->PE (0.5..1.0)
          if (t < 0.5) {
            const u = t * 2;
            const x = 160 + (274 - 160) * u;
            return (
              <circle cx={x} cy={148} r={5} fill="var(--color-hit)" stroke="var(--bg-page)" strokeWidth="1.5" />
            );
          }
          const u = (t - 0.5) * 2;
          // Trace M 502 152 L 548 152 L 548 62 L 508 62
          const seg1 = 46;
          const seg2 = 90;
          const seg3 = 40;
          const dist = u * (seg1 + seg2 + seg3);
          let px = 502;
          let py = 152;
          if (dist <= seg1) {
            px = 502 + dist;
            py = 152;
          } else if (dist <= seg1 + seg2) {
            px = 548;
            py = 152 - (dist - seg1);
          } else {
            px = 548 - (dist - seg1 - seg2);
            py = 62;
          }
          return <circle cx={px} cy={py} r={5} fill="var(--color-hit)" stroke="var(--bg-page)" strokeWidth="1.5" />;
        })()}
      </svg>
    </FigureStage>
  );
}
