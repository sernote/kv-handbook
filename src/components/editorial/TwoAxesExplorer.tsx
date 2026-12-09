import { useEffect, useRef, useState } from 'react';
import type { Locale } from '@/i18n';
import FigureStage from '@/components/figures/FigureStage';
import ScrubControls from '@/components/figures/ScrubControls';
import { useAutoPlayOnView } from '@/components/figures/useAutoPlayOnView';

interface Props {
  locale: Locale;
}

type StepId = 0 | 1 | 2 | 3 | 4 | 5;

const STEP_DURATION_MS = 2900;

export default function TwoAxesExplorer({ locale }: Props) {
  const isRu = locale === 'ru';
  const [step, setStep] = useState<StepId>(2); // Start on dramatic Prefix Column reuse!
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
    const timer = window.setInterval(() => {
      setStep((prev) => (((prev + 1) % 6) as StepId));
    }, STEP_DURATION_MS);
    return () => window.clearInterval(timer);
  }, [isPlaying]);

  const selectStep = (next: StepId) => {
    markUserInteracted();
    setIsPlaying(false);
    setStep(next);
  };

  const tabs: { id: StepId; code: string; label: string }[] = [
    { id: 0, code: '0.1', label: isRu ? 'Prefill' : 'Prefill' },
    { id: 1, code: '0.2', label: isRu ? 'KV-память' : 'KV Memory' },
    { id: 2, code: '0.3', label: isRu ? 'Колонка префикса' : 'Prefix Column' },
    { id: 3, code: '0.4', label: isRu ? 'Выгрузка и кластер' : 'Offload & Cluster' },
    { id: 4, code: '0.5', label: isRu ? 'Срез Decode' : 'Decode Cut' },
    { id: 5, code: '0.6', label: isRu ? '5 плоскостей' : '5 Planes' },
  ];

  const narratives: Record<StepId, { ru: string; en: string; part: string; partHref: string; metaRu: string; metaEn: string }> = {
    0: {
      ru: 'Запрос #1 заходит в Prefill: все токены префикса проходят через веса модели и строят ключи и значения.',
      en: 'Request #1 enters Prefill: every prefix token passes through model weights to compute K/V projections.',
      part: '1',
      partHref: '#part-1',
      metaRu: 'Ось 1 (→) · Prefill compute-bound',
      metaEn: 'Axis 1 (→) · Prefill compute-bound',
    },
    1: {
      ru: 'Вычисленные блоки KV ложатся в HBM: архитектура внимания (GQA, MLA, Hybrid, FP4) задаёт объём кэша на токен.',
      en: 'Computed KV blocks land in GPU HBM: attention architecture (GQA, MLA, Hybrid, FP4) sets bytes per token.',
      part: '1',
      partHref: '#part-1',
      metaRu: 'Ось 1 (→) · 188 KiB → 0,87 KiB/ток',
      metaEn: 'Axis 1 (→) · 188 KiB → 0.87 KiB/tok',
    },
    2: {
      ru: 'Ось 2 (↓): запросы #2 и #3 с тем же префиксом попадают в готовую колонку KV и считают только новый хвост.',
      en: 'Axis 2 (↓): Requests #2 and #3 with the same prefix hit the warm KV column and compute only their new suffix.',
      part: '2',
      partHref: '#part-2',
      metaRu: 'Ось 2 (↓) · vLLM APC · SGLang Radix',
      metaEn: 'Axis 2 (↓) · vLLM APC · SGLang Radix',
    },
    3: {
      ru: 'Вытесненные из HBM блоки уходят в DRAM, 4 KiB NVMe или RDMA, а cache-aware роутер ведёт запросы к тёплым репликам.',
      en: 'Evicted HBM blocks spill to DRAM, 4 KiB NVMe, or RDMA while a cache-aware router steers traffic to warm replicas.',
      part: '3',
      partHref: '#part-3',
      metaRu: 'Выгрузка и кластер · Roofline · DualPath',
      metaEn: 'Offload & Cluster · Roofline · DualPath',
    },
    4: {
      ru: 'Перед Decode проходит жёсткая граница: всё слева возвращает KV-тензоры и запускает генерацию, всё справа пропускает модель.',
      en: 'A hard boundary sits right before Decode: everything left returns KV tensors and runs generation; right skips the model.',
      part: '5',
      partHref: '#part-5',
      metaRu: 'Граница: KV/Prefix ≠ Response Cache',
      metaEn: 'Boundary: KV/Prefix ≠ Response Cache',
    },
    5: {
      ru: 'Пять плоскостей кэша: engine_kv, external_kv и provider_prompt экономят prefill; gateway и semantic отдают готовый ответ.',
      en: 'Five cache planes: engine_kv, external_kv, and provider_prompt skip prefill; gateway and semantic return finished text.',
      part: '5',
      partHref: '#part-5',
      metaRu: '5 плоскостей · Части 0 → 7',
      metaEn: '5 Planes · Parts 0 → 7',
    },
  };

  const cur = narratives[step];

  // MoE-style accumulating opacity: future steps hidden (0.08), past steps dimmed (0.24), active step crisp (1.0)
  const layerOpacity = (layerIdx: StepId) => {
    if (step === layerIdx) return 1;
    if (step > layerIdx) return 0.24;
    return 0.08;
  };

  return (
    <FigureStage
      id="fig-two-axes"
      stageRef={stageRef}
      title={
        isRu
          ? 'Карта книги: как один запрос проходит через KV-память, префикс-кэш и 5 плоскостей?'
          : 'Handbook at a glance: how one request travels through KV memory, prefix reuse, and 5 cache planes?'
      }
      tabs={
        <div role="tablist" className="contents">
          {tabs.map((t) => {
            const active = step === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => selectStep(t.id)}
                className={`cursor-pointer border-b-2 pb-2 font-sans text-xs transition ${
                  active
                    ? 'border-[var(--color-hit)] font-semibold text-[var(--text-primary)]'
                    : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span className="mr-1 font-mono text-[11px] opacity-75">{t.code}</span>
                {t.label}
              </button>
            );
          })}
        </div>
      }
      inspector={
        <>
          <span>{isRu ? cur.metaRu : cur.metaEn}</span>
          <a href={cur.partHref} className="font-semibold text-[var(--color-hit)] hover:underline">
            {isRu ? `Перейти к Части ${cur.part} →` : `Jump to Part ${cur.part} →`}
          </a>
        </>
      }
      narrative={isRu ? cur.ru : cur.en}
      controls={
        <ScrubControls
          value={step}
          min={0}
          max={5}
          onChange={(v) => selectStep(v as StepId)}
          isPlaying={isPlaying}
          onTogglePlay={() => {
            markUserInteracted();
            setIsPlaying((p) => !p);
          }}
          onStepPrev={() => selectStep(Math.max(0, step - 1) as StepId)}
          onStepNext={() => selectStep(Math.min(5, step + 1) as StepId)}
          unitLabel={`0.${step + 1} / 0.6`}
          locale={locale}
        />
      }
      caption={
        isRu
          ? 'Рисунок 0.1 — Нарастающая карта книги: от prefill одного запроса (Ось 1) к общей колонке префикса (Ось 2), выгрузке на внешние уровни и границе 5 плоскостей.'
          : 'Figure 0.1 — Accumulating handbook map: from single-request prefill (Axis 1) to shared prefix columns (Axis 2), external offload, and the 5-plane decode boundary.'
      }
    >
      <svg
        viewBox="0 0 760 296"
        className="w-full h-auto select-none"
        role="img"
        aria-label={isRu ? 'Нарастающая карта двух осей и пяти плоскостей кэша' : 'Accumulating map of two axes and five cache planes'}
      >
        {/* Subtle Axis Guides */}
        <text x={24} y={20} fill="var(--text-muted)" fontSize="9.5" fontFamily="JetBrains Mono, monospace" letterSpacing="0.06em">
          {isRu ? 'ОСЬ 1 (→) · ВНУТРИ ЗАПРОСА' : 'AXIS 1 (→) · WITHIN ONE REQUEST'}
        </text>
        <text x={556} y={20} fill="var(--text-muted)" fontSize="9.5" fontFamily="JetBrains Mono, monospace" letterSpacing="0.06em">
          {isRu ? 'ДЕКОДИНГ И ОТВЕТ' : 'DECODE & RESPONSE'}
        </text>

        {/* LAYER 0.1: Prefill (Request #1) */}
        <g style={{ opacity: layerOpacity(0), transition: 'opacity 300ms ease' }}>
          <rect
            x={24}
            y={42}
            width={132}
            height={52}
            rx={7}
            fill="var(--bg-surface)"
            stroke={step === 0 ? 'var(--color-write)' : 'var(--border-strong)'}
            strokeWidth={step === 0 ? '1.8' : '1.1'}
          />
          <text x={90} y={64} textAnchor="middle" fill="var(--text-primary)" fontSize="11" fontFamily="JetBrains Mono, monospace" fontWeight="700">
            Prefill (Req #1)
          </text>
          <text x={90} y={81} textAnchor="middle" fill="var(--text-muted)" fontSize="9" fontFamily="IBM Plex Sans, sans-serif">
            SYS · TOOLS · USER
          </text>
          <line x1={156} y1={68} x2={198} y2={68} stroke={step === 0 ? 'var(--color-write)' : 'var(--border-strong)'} strokeWidth="1.6" />
          {step === 0 && (
            isPlaying ? (
              <circle r={4.2} fill="var(--color-write)">
                <animateMotion dur="1.3s" repeatCount="indefinite" calcMode="spline" keyTimes="0;1" keySplines="0.4 0 0.2 1" path="M 158 68 L 196 68" />
                <animate attributeName="opacity" values="0;1;1;0" keyTimes="0;0.15;0.85;1" dur="1.3s" repeatCount="indefinite" />
              </circle>
            ) : (
              <circle cx={177} cy={68} r={4.2} fill="var(--color-write)" />
            )
          )}
        </g>

        {/* LAYER 0.2: KV Memory in HBM */}
        <g style={{ opacity: layerOpacity(1), transition: 'opacity 300ms ease' }}>
          <rect
            x={200}
            y={36}
            width={186}
            height={64}
            rx={7}
            fill={step === 1 ? 'var(--color-hit-soft)' : 'var(--bg-surface)'}
            stroke={step === 1 ? 'var(--color-hit)' : 'var(--border-strong)'}
            strokeWidth={step === 1 ? '1.8' : '1.1'}
          />
          <text x={293} y={56} textAnchor="middle" fill="var(--text-primary)" fontSize="11" fontFamily="JetBrains Mono, monospace" fontWeight="700">
            GPU HBM · KV Blocks
          </text>
          {/* 4 micro KV blocks */}
          {[0, 1, 2, 3].map((i) => (
            <rect
              key={i}
              x={218 + i * 39}
              y={66}
              width={32}
              height={16}
              rx={3}
              fill={step === 1 ? 'var(--color-hit)' : 'var(--bg-subtle)'}
              opacity={step === 1 ? 0.55 + i * 0.14 : 1}
              stroke="var(--border-strong)"
              strokeWidth="0.8"
            />
          ))}
          <text x={293} y={95} textAnchor="middle" fill="var(--text-muted)" fontSize="8.5" fontFamily="JetBrains Mono, monospace">
            GQA → MLA → Hybrid → FP4
          </text>
        </g>

        {/* LAYER 0.3: Axis 2 Vertical Shared Prefix Column (Req #2 & #3) */}
        <g style={{ opacity: layerOpacity(2), transition: 'opacity 300ms ease' }}>
          {/* Vertical shared prefix highlight */}
          <rect
            x={208}
            y={104}
            width={118}
            height={88}
            rx={6}
            fill="var(--color-hit-soft)"
            stroke={step === 2 ? 'var(--color-hit)' : 'var(--border-strong)'}
            strokeDasharray="4 3"
            strokeWidth={step === 2 ? '1.6' : '1'}
          />
          {[0, 1].map((row) => {
            const ry = 114 + row * 40;
            return (
              <g key={row}>
                <text x={24} y={ry + 17} fill="var(--text-muted)" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                  Req #{row + 2}
                </text>
                <line x1={72} y1={ry + 14} x2={206} y2={ry + 14} stroke={step === 2 ? 'var(--color-hit)' : 'var(--border-strong)'} strokeWidth="1.4" />
                <rect x={216} y={ry + 3} width={102} height={22} rx={4} fill="var(--color-hit)" opacity={step === 2 ? 0.9 : 0.45} />
                <text x={267} y={ry + 17} textAnchor="middle" fill="var(--bg-page)" fontSize="9" fontFamily="JetBrains Mono, monospace" fontWeight="700">
                  PREFIX HIT
                </text>
                <rect x={332} y={ry + 3} width={54} height={22} rx={4} fill="var(--bg-surface)" stroke="var(--color-write)" strokeWidth="1.3" />
                <text x={359} y={ry + 17} textAnchor="middle" fill="var(--color-write)" fontSize="8.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
                  NEW
                </text>
                {step === 2 && (
                  isPlaying ? (
                    <circle r={3.8} fill="var(--color-hit)">
                      <animateMotion
                        dur="1.45s"
                        begin={row === 0 ? '0s' : '0.45s'}
                        repeatCount="indefinite"
                        calcMode="spline"
                        keyTimes="0;1"
                        keySplines="0.4 0 0.2 1"
                        path={`M 76 ${ry + 14} L 204 ${ry + 14}`}
                      />
                      <animate
                        attributeName="opacity"
                        values="0;1;1;0"
                        keyTimes="0;0.14;0.86;1"
                        dur="1.45s"
                        begin={row === 0 ? '0s' : '0.45s'}
                        repeatCount="indefinite"
                      />
                    </circle>
                  ) : (
                    <circle cx={140} cy={ry + 14} r={3.8} fill="var(--color-hit)" />
                  )
                )}
              </g>
            );
          })}
          <text x={24} y={208} fill="var(--color-hit)" fontSize="9" fontFamily="JetBrains Mono, monospace" fontWeight="600">
            {isRu ? 'ОСЬ 2 (↓) · ОБЩАЯ КОЛОНКА ПРЕФИКСА' : 'AXIS 2 (↓) · SHARED PREFIX COLUMN'}
          </text>
        </g>

        {/* LAYER 0.4: Offload & Cluster (DRAM / NVMe / RDMA Router) */}
        <g style={{ opacity: layerOpacity(3), transition: 'opacity 300ms ease' }}>
          <path
            d="M 293 196 L 293 224 L 418 224"
            fill="none"
            stroke={step === 3 ? 'var(--color-evict)' : 'var(--border-strong)'}
            strokeWidth={step === 3 ? '1.8' : '1.1'}
            strokeDasharray="4 3"
          />
          <rect
            x={420}
            y={198}
            width={118}
            height={52}
            rx={7}
            fill="var(--bg-surface)"
            stroke={step === 3 ? 'var(--color-evict)' : 'var(--border-strong)'}
            strokeWidth={step === 3 ? '1.8' : '1.1'}
          />
          <text x={479} y={220} textAnchor="middle" fill="var(--text-primary)" fontSize="10.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
            DRAM · NVMe
          </text>
          <text x={479} y={237} textAnchor="middle" fill="var(--text-muted)" fontSize="8.5" fontFamily="JetBrains Mono, monospace">
            RDMA · Router
          </text>
          {step === 3 && (
            isPlaying ? (
              <circle r={4} fill="var(--color-evict)">
                <animateMotion dur="1.5s" repeatCount="indefinite" calcMode="spline" keyTimes="0;1" keySplines="0.4 0 0.2 1" path="M 293 196 L 293 224 L 418 224" />
                <animate attributeName="opacity" values="0;1;1;0" keyTimes="0;0.12;0.88;1" dur="1.5s" repeatCount="indefinite" />
              </circle>
            ) : (
              <circle cx={355} cy={224} r={4} fill="var(--color-evict)" />
            )
          )}
        </g>

        {/* LAYER 0.5: Hard Decode Cut Boundary */}
        <g style={{ opacity: layerOpacity(4), transition: 'opacity 300ms ease' }}>
          <line
            x1={554}
            y1={30}
            x2={554}
            y2={266}
            stroke={step === 4 ? 'var(--color-drift)' : 'var(--border-strong)'}
            strokeWidth={step === 4 ? '2' : '1.2'}
            strokeDasharray="6 4"
          />
          <line x1={386} y1={68} x2={578} y2={68} stroke={step === 4 ? 'var(--color-hit)' : 'var(--border-strong)'} strokeWidth="1.6" />
          <rect
            x={580}
            y={42}
            width={156}
            height={52}
            rx={7}
            fill="var(--bg-surface)"
            stroke={step === 4 ? 'var(--color-drift)' : 'var(--border-strong)'}
            strokeWidth={step === 4 ? '1.8' : '1.1'}
          />
          <text x={658} y={64} textAnchor="middle" fill="var(--text-primary)" fontSize="11" fontFamily="JetBrains Mono, monospace" fontWeight="700">
            Decode → Tokens
          </text>
          <text x={658} y={81} textAnchor="middle" fill="var(--text-muted)" fontSize="9" fontFamily="IBM Plex Sans, sans-serif">
            {isRu ? 'bandwidth-bound' : 'bandwidth-bound'}
          </text>
          {step === 4 && (
            isPlaying ? (
              <circle r={4.2} fill="var(--color-drift)">
                <animateMotion dur="1.5s" repeatCount="indefinite" calcMode="spline" keyTimes="0;1" keySplines="0.4 0 0.2 1" path="M 390 68 L 576 68" />
                <animate attributeName="opacity" values="0;1;1;0" keyTimes="0;0.12;0.88;1" dur="1.5s" repeatCount="indefinite" />
              </circle>
            ) : (
              <circle cx={483} cy={68} r={4.2} fill="var(--color-drift)" />
            )
          )}
        </g>

        {/* LAYER 0.6: Five Cache Planes Strip */}
        <g style={{ opacity: layerOpacity(5), transition: 'opacity 300ms ease' }}>
          {/* Left of Decode cut: 3 KV/Prefix planes */}
          {[
            { x: 24, label: 'engine_kv', sub: 'vLLM · SGLang' },
            { x: 196, label: 'external_kv', sub: 'NVMe · Mooncake' },
            { x: 368, label: 'provider_prompt', sub: 'OpenAI · Claude' },
          ].map((p) => (
            <g key={p.label}>
              <rect
                x={p.x}
                y={254}
                width={162}
                height={34}
                rx={5}
                fill={step === 5 ? 'var(--color-hit-soft)' : 'var(--bg-surface)'}
                stroke={step === 5 ? 'var(--color-hit)' : 'var(--border-strong)'}
                strokeWidth={step === 5 ? '1.5' : '1'}
              />
              <text x={p.x + 81} y={269} textAnchor="middle" fill="var(--text-primary)" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
                {p.label}
              </text>
              <text x={p.x + 81} y={282} textAnchor="middle" fill="var(--text-muted)" fontSize="8" fontFamily="IBM Plex Sans, sans-serif">
                {p.sub}
              </text>
            </g>
          ))}

          {/* Right of Decode cut: 2 Response planes */}
          <rect
            x={570}
            y={254}
            width={166}
            height={34}
            rx={5}
            fill="var(--bg-surface)"
            stroke={step === 5 ? 'var(--color-drift)' : 'var(--border-strong)'}
            strokeWidth={step === 5 ? '1.5' : '1'}
            strokeDasharray="4 2"
          />
          <text x={653} y={269} textAnchor="middle" fill="var(--text-primary)" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
            gateway · semantic
          </text>
          <text x={653} y={282} textAnchor="middle" fill="var(--text-muted)" fontSize="8" fontFamily="IBM Plex Sans, sans-serif">
            {isRu ? 'готовый ответ (без LLM)' : 'cached text (skips LLM)'}
          </text>
        </g>
      </svg>
    </FigureStage>
  );
}
