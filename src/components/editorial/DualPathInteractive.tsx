import { useState } from 'react';
import type { Locale } from '@/i18n';

interface Props {
  locale: Locale;
}

type Mode = 'classic' | 'dualpath';

export default function DualPathInteractive({ locale }: Props) {
  const isRu = locale === 'ru';
  const [mode, setMode] = useState<Mode>('dualpath');

  const isDual = mode === 'dualpath';

  return (
    <figure className="wide-breakout my-10">
      <div className="figure-canvas overflow-hidden rounded-xl border border-[var(--border-subtle)] p-4 sm:p-5">
        {/* Top Bar + Mode Switcher */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3.5">
          <div>
            <div className="font-mono text-[11px] font-bold tracking-wider uppercase text-[var(--color-hit)]">
              {isRu ? 'Интерактивная схема · Рисунок 4.2' : 'Interactive Diagram · Figure 4.2'}
            </div>
            <div className="mt-0.5 font-editorial text-lg font-bold text-[var(--text-primary)]">
              {isRu
                ? 'Классическая PD-дизагрегация против DeepSeek DualPath'
                : 'Classic PD Disaggregation vs DeepSeek DualPath'}
            </div>
          </div>

          <div className="inline-flex rounded-lg border border-[var(--border-strong)] bg-[var(--bg-subtle)] p-0.5 font-mono text-xs font-semibold">
            <button
              type="button"
              onClick={() => setMode('classic')}
              className={`cursor-pointer rounded-md px-3 py-1 transition ${
                !isDual
                  ? 'bg-[var(--color-drift-soft)] text-[var(--color-drift)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {isRu ? 'Классика PD (затор)' : 'Classic PD (Bottleneck)'}
            </button>
            <button
              type="button"
              onClick={() => setMode('dualpath')}
              className={`cursor-pointer rounded-md px-3 py-1 transition ${
                isDual
                  ? 'bg-[var(--color-hit-soft)] text-[var(--color-hit)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {isRu ? 'DeepSeek DualPath' : 'DeepSeek DualPath'}
            </button>
          </div>
        </div>

        {/* Live Storage NIC Load Meters */}
        <div className="mb-4 grid gap-3 sm:grid-cols-2 font-mono text-xs tabular-nums">
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="font-semibold text-[var(--text-primary)]">PE Storage NIC (Prefill)</span>
              <span
                className="font-bold"
                style={{ color: isDual ? 'var(--color-hit)' : 'var(--color-drift)' }}
              >
                {isDual ? '50% · BALANCED' : isRu ? '100% · ЗАТОР' : '100% · SATURATED'}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: isDual ? '50%' : '100%',
                  backgroundColor: isDual ? 'var(--color-hit)' : 'var(--color-drift)',
                }}
              />
            </div>
          </div>

          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="font-semibold text-[var(--text-primary)]">DE Storage NIC (Decode)</span>
              <span
                className="font-bold"
                style={{ color: isDual ? 'var(--color-hit)' : 'var(--text-muted)' }}
              >
                {isDual ? '50% · BALANCED' : isRu ? '0% · ПРОСТОЙ' : '0% · IDLE'}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: isDual ? '50%' : '0%',
                  backgroundColor: 'var(--color-hit)',
                }}
              />
            </div>
          </div>
        </div>

        {/* Clean Single-Focus SVG */}
        <svg
          viewBox="0 0 760 190"
          className="w-full h-auto"
          role="img"
          aria-label={isRu ? 'Схема маршрутов чтения KV в PD-кластере' : 'PD cluster KV read path diagram'}
        >
          <defs>
            <marker id="dpi-arrow-drift" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto">
              <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="var(--color-drift)" />
            </marker>
            <marker id="dpi-arrow-hit" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto">
              <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="var(--color-hit)" />
            </marker>
            <marker id="dpi-arrow-muted" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto">
              <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="var(--text-muted)" />
            </marker>
          </defs>

          {/* Left: External KV Pool */}
          <rect x="12" y="20" width="154" height="148" rx="9" fill="var(--bg-surface)" stroke="var(--color-evict)" strokeWidth="1.5" />
          <text x="89" y="72" textAnchor="middle" fill="var(--color-evict)" fontSize="11.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
            {isRu ? 'Внешний KV-пул' : 'External KV Pool'}
          </text>
          <text x="89" y="94" textAnchor="middle" fill="var(--text-secondary)" fontSize="10.5" fontFamily="IBM Plex Sans, sans-serif">
            NVMe / DRAM / 3FS
          </text>
          <text
            x="89"
            y="120"
            textAnchor="middle"
            fill={isDual ? 'var(--color-hit)' : 'var(--color-drift)'}
            fontSize="9.5"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="700"
          >
            {isDual
              ? isRu
                ? 'баланс на потоке'
                : 'stream-balanced'
              : isRu
                ? 'высокий hit rate'
                : 'high agent hit rate'}
          </text>

          {/* Top Arrow: Pool -> PE */}
          <line
            x1="166"
            y1="54"
            x2="282"
            y2="54"
            stroke={isDual ? 'var(--color-hit)' : 'var(--color-drift)'}
            strokeWidth={isDual ? '2.2' : '2.8'}
            className="kv-flow-animated"
            markerEnd={isDual ? 'url(#dpi-arrow-hit)' : 'url(#dpi-arrow-drift)'}
          />
          <text
            x="224"
            y="42"
            textAnchor="middle"
            fill={isDual ? 'var(--color-hit)' : 'var(--color-drift)'}
            fontSize="10"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="700"
          >
            {isDual
              ? isRu
                ? 'Запрос 1 → Путь A'
                : 'Req 1 → Path A'
              : isRu
                ? 'Все запросы → PE'
                : 'All reqs → PE NIC'}
          </text>

          {/* Bottom Arrow: Pool -> DE */}
          <line
            x1="166"
            y1="134"
            x2="282"
            y2="134"
            stroke={isDual ? 'var(--color-hit)' : 'var(--text-muted)'}
            strokeWidth={isDual ? '2.2' : '1.3'}
            strokeDasharray={isDual ? undefined : '4 4'}
            className={isDual ? 'kv-flow-animated' : undefined}
            opacity={isDual ? 1 : 0.45}
            markerEnd={isDual ? 'url(#dpi-arrow-hit)' : undefined}
          />
          <text
            x="224"
            y="153"
            textAnchor="middle"
            fill={isDual ? 'var(--color-hit)' : 'var(--text-muted)'}
            fontSize="9.5"
            fontFamily="JetBrains Mono, monospace"
            fontWeight={isDual ? '700' : '500'}
          >
            {isDual
              ? isRu
                ? 'Запрос 2 → Путь B'
                : 'Req 2 → Path B'
              : isRu
                ? 'DE NIC пуст'
                : 'DE NIC idle'}
          </text>

          {/* Middle Top: Prefill Node */}
          <rect
            x="286"
            y="20"
            width="210"
            height="64"
            rx="8"
            fill={isDual ? 'var(--color-hit-soft)' : 'var(--color-drift-soft)'}
            stroke={isDual ? 'var(--color-hit)' : 'var(--color-drift)'}
            strokeWidth="1.6"
          />
          <text x="391" y="45" textAnchor="middle" fill="var(--text-primary)" fontSize="11.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
            {isRu ? 'Prefill-узел (PE)' : 'Prefill Node (PE)'}
          </text>
          <text
            x="391"
            y="66"
            textAnchor="middle"
            fill={isDual ? 'var(--color-hit)' : 'var(--color-drift)'}
            fontSize="10"
            fontFamily="IBM Plex Sans, sans-serif"
            fontWeight="600"
          >
            {isDual
              ? isRu
                ? 'читает Запрос 1 через PE NIC'
                : 'loads Req 1 via PE NIC'
              : isRu
                ? 'GPU ждут загрузку KV (затор)'
                : 'GPUs stall waiting for KV'}
          </text>

          {/* Middle Bottom: Decode Node */}
          <rect
            x="286"
            y="104"
            width="210"
            height="64"
            rx="8"
            fill={isDual ? 'var(--color-hit-soft)' : 'var(--bg-subtle)'}
            stroke={isDual ? 'var(--color-hit)' : 'var(--border-strong)'}
            strokeWidth="1.5"
          />
          <text x="391" y="129" textAnchor="middle" fill="var(--text-primary)" fontSize="11.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
            {isRu ? 'Decode-узел (DE)' : 'Decode Node (DE)'}
          </text>
          <text
            x="391"
            y="150"
            textAnchor="middle"
            fill={isDual ? 'var(--color-hit)' : 'var(--text-muted)'}
            fontSize="10"
            fontFamily="IBM Plex Sans, sans-serif"
            fontWeight={isDual ? '600' : '400'}
          >
            {isDual
              ? isRu
                ? 'читает Запрос 2 → шлёт в PE'
                : 'loads Req 2 → relays to PE'
              : isRu
                ? 'карта хранилища простаивает'
                : 'storage NIC unused'}
          </text>

          {/* Right: RDMA Fabric */}
          {isDual ? (
            <path
              d="M 496 136 L 546 136 L 546 52 L 502 52"
              fill="none"
              stroke="var(--color-hit)"
              strokeWidth="2.2"
              className="kv-flow-animated"
              markerEnd="url(#dpi-arrow-hit)"
            />
          ) : (
            <line
              x1="496"
              y1="52"
              x2="558"
              y2="94"
              stroke="var(--text-muted)"
              strokeWidth="1.5"
              markerEnd="url(#dpi-arrow-muted)"
            />
          )}

          <rect
            x="562"
            y="50"
            width="186"
            height="88"
            rx="9"
            fill="var(--bg-surface)"
            stroke={isDual ? 'var(--color-hit)' : 'var(--border-strong)'}
            strokeWidth="1.5"
          />
          <text
            x="655"
            y="80"
            textAnchor="middle"
            fill={isDual ? 'var(--color-hit)' : 'var(--text-primary)'}
            fontSize="11"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="700"
          >
            {isDual ? 'RDMA Compute Fabric' : 'RDMA / NIXL'}
          </text>
          <text x="655" y="101" textAnchor="middle" fill="var(--text-secondary)" fontSize="10" fontFamily="IBM Plex Sans, sans-serif">
            {isDual
              ? isRu
                ? 'переброс Запроса 2: DE → PE'
                : 'relays Req 2: DE → PE'
              : isRu
                ? 'перенос KV: PE → DE'
                : 'KV transfer: PE → DE'}
          </text>
          <text x="655" y="121" textAnchor="middle" fill="var(--text-muted)" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
            InfiniBand / RoCE
          </text>
        </svg>

        {/* Bottom Takeaway Strip */}
        <div className="mt-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--text-secondary)]">
          {isDual ? (
            <>
              <strong className="text-[var(--color-hit)]">DualPath: </strong>
              {isRu
                ? 'планировщик выбирает Путь A (PE NIC) или Путь B (DE NIC → RDMA → PE) на каждый запрос, удваивая суммарную полосу чтения KV на потоке.'
                : 'the scheduler picks Path A (PE NIC) or Path B (DE NIC → RDMA → PE) per request, doubling aggregate storage-read bandwidth across the stream.'}
            </>
          ) : (
            <>
              <strong className="text-[var(--color-drift)]">{isRu ? 'Классика PD: ' : 'Classic PD: '}</strong>
              {isRu
                ? 'все агентские запросы с высоким hit rate тянут KV только через PE Storage NIC — prefill-GPU простаивают в ожидании сети, пока DE NIC пустует.'
                : 'all high-hit-rate agent requests pull KV through PE Storage NICs alone — stalling prefill GPUs while decode storage NICs sit idle.'}
            </>
          )}
        </div>
      </div>

      <figcaption className="mt-2.5 font-mono text-xs leading-relaxed text-[var(--text-muted)]">
        {isRu
          ? 'Рисунок 4.2 — Переключайте режим, чтобы увидеть, как DeepSeek DualPath снимает затор на Storage NIC prefill-узлов в агентских нагрузках.'
          : 'Figure 4.2 — Toggle modes to compare the classic prefill storage-NIC bottleneck against DeepSeek DualPath per-request path balancing.'}
      </figcaption>
    </figure>
  );
}
