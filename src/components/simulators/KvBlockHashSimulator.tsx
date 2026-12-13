import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import type { Locale } from '@/i18n';
import FigureStage, { Choices, Settings } from '@/components/figures/FigureStage';
import ScrubControls, { usePlayback } from '@/components/figures/ScrubControls';
import TokenRibbon from '@/components/figures/TokenRibbon';

type SegmentId = 'system' | 'tools' | 'context' | 'user';
const BASE_TOKENS: { text: string; segment: SegmentId }[] = [
  { text: '<|sys|>', segment: 'system' },
  { text: 'You', segment: 'system' },
  { text: 'are', segment: 'system' },
  { text: 'a', segment: 'system' },
  { text: 'senior', segment: 'system' },
  { text: 'code', segment: 'system' },
  { text: 'audit', segment: 'system' },
  { text: 'agent.', segment: 'system' },
  { text: 'Follow', segment: 'system' },
  { text: 'strict', segment: 'system' },
  { text: 'JSON', segment: 'system' },
  { text: 'rules', segment: 'system' },
  { text: 'and', segment: 'system' },
  { text: 'cite', segment: 'system' },
  { text: 'line', segment: 'system' },
  { text: 'numbers.', segment: 'system' },
  { text: '<|tools|>', segment: 'tools' },
  { text: 'read_file', segment: 'tools' },
  { text: '(path,', segment: 'tools' },
  { text: 'start,', segment: 'tools' },
  { text: 'end)', segment: 'tools' },
  { text: 'grep_code', segment: 'tools' },
  { text: '(query,', segment: 'tools' },
  { text: 'glob)', segment: 'tools' },
  { text: 'run_test', segment: 'tools' },
  { text: '(suite,', segment: 'tools' },
  { text: 'timeout)', segment: 'tools' },
  { text: 'git_diff', segment: 'tools' },
  { text: '(base,', segment: 'tools' },
  { text: 'head)', segment: 'tools' },
  { text: 'lint_json', segment: 'tools' },
  { text: '(schema)', segment: 'tools' },
  { text: 'check_kv', segment: 'tools' },
  { text: '(trace,', segment: 'tools' },
  { text: 'plane)', segment: 'tools' },
  { text: 'emit_fix', segment: 'tools' },
  { text: '(patch,', segment: 'tools' },
  { text: 'verify)', segment: 'tools' },
  { text: '<|/tools|>', segment: 'tools' },
  { text: '↵', segment: 'tools' },
  { text: '<|ctx|>', segment: 'context' },
  { text: 'Repo:', segment: 'context' },
  { text: 'kv-cache', segment: 'context' },
  { text: 'engine', segment: 'context' },
  { text: 'v1.4', segment: 'context' },
  { text: 'module:', segment: 'context' },
  { text: 'scheduler', segment: 'context' },
  { text: 'block', segment: 'context' },
  { text: 'manager', segment: 'context' },
  { text: 'with', segment: 'context' },
  { text: 'LRU', segment: 'context' },
  { text: 'free', segment: 'context' },
  { text: 'queue', segment: 'context' },
  { text: 'enabled.', segment: 'context' },
  { text: '<|/ctx|>', segment: 'context' },
  { text: '↵', segment: 'context' },
  { text: '<|user|>', segment: 'user' },
  { text: 'Audit', segment: 'user' },
  { text: 'prefix', segment: 'user' },
  { text: 'drift', segment: 'user' },
  { text: 'in', segment: 'user' },
  { text: 'turn', segment: 'user' },
  { text: '#14', segment: 'user' },
  { text: 'now.', segment: 'user' },
];

function fnv1aHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0').slice(0, 6);
}

const count = BASE_TOKENS.length;
const stops = [3, 15, 16, 21, 29, 32, 48, 58];
const segments = ['system', 'tools', 'context', 'user'].map((name, idx) => ({
  name,
  short: ['sys', 'tools', 'ctx', 'usr'][idx],
  size: BASE_TOKENS.filter((t) => t.segment === name).length,
}));
const replacements: Record<number, string> = { 3: '2026-12-08T16:45Z', 21: 'git_diff*', 29: 'head)␣' };

function hashChain(size: number, edit: number, next: string, tenant: string) {
  let hash = 'root:' + tenant;
  return Array.from({ length: count / size }, (_, i) => {
    const start = i * size;
    const tokens = BASE_TOKENS.slice(start, start + size).map((t, j) => (start + j === edit ? next : t.text));
    hash = fnv1aHex(hash + '::' + tokens.join('|'));
    return hash;
  });
}

export default function KvBlockHashSimulator({ locale }: { locale: Locale }) {
  const ru = locale === 'ru';
  const [block, setBlock] = useState(16);
  const [page, setPage] = useState(1);
  const [edit, setEdit] = useState(15);
  const [inspected, inspect] = useState(0);
  const [open, setOpen] = useState(false);
  const salt = edit === -1;
  const matched = salt ? 0 : edit;
  const vllm = Math.floor(matched / block) * block;
  const radix = Math.floor(matched / page) * page;
  const old = BASE_TOKENS[matched].text;
  const next = replacements[matched] ?? old + '*';
  const tenant = salt ? 'tenant_b' : 'tenant_a';
  const original = hashChain(block, -1, '', 'tenant_a');
  const changed = hashChain(block, edit, next, tenant);

  function update(index: number) {
    setEdit(index);
    inspect(Math.floor(Math.max(0, index) / block));
  }
  const play = usePlayback(() => update(stops.find((i) => i > edit) ?? stops[0]));
  function choose(index: number) {
    play.pause();
    update(index);
  }

  const narrative = salt
    ? ru
      ? 'Оба запроса совпадают целиком. Разные cache_salt разделяют кэш, поэтому общий префикс для повторного использования пуст.'
      : 'The requests are identical. Different cache_salt values isolate the two tenants, so neither can reuse the other’s prefix.'
    : ru
      ? `В B${vllm / block} изменился токен № ${edit}. ${
          edit === 15 && block === 16
            ? 'Перенесите правку на № 16. Тогда весь B0 совпадёт.'
            : `Движок vLLM берёт ${vllm} из ${count} токенов, SGLang с шагом ${page} — ${radix}.`
        }`
      : `Token #${edit} changes in B${vllm / block}. ${
          edit === 15 && block === 16
            ? 'Move the edit to #16 to reuse all of B0.'
            : `vLLM reuses ${vllm} of ${count} tokens. SGLang with page size ${page} reuses ${radix}.`
        }`;
  const branch = (radix * 100) / count;
  return (
    <FigureStage
      locale={locale}
      id="sim-hash"
      stageRef={play.stageRef}
      title={
        ru ? 'Сколько токенов можно взять из кэша после правки?' : 'How much of the prefix survives one edit?'
      }
      settingsToggle={
        <Settings
          open={open}
          onClick={() => {
            play.pause();
            setOpen(!open);
          }}
        >
          {ru ? `Блок ${block} · Страница ${page}` : `Block ${block} · Page ${page}`}
        </Settings>
      }
      settingsDrawer={
        open && (
          <div className="lab-options">
            <div className="option">
              vLLM block_size
              <Choices
                value={block}
                label="vLLM block_size"
                items={[
                  [8, '8'],
                  [16, '16'],
                  [32, '32'],
                ]}
                onSelect={(n) => {
                  play.pause();
                  setBlock(n);
                  inspect(Math.floor(matched / n));
                }}
              />
            </div>
            <div className="option">
              SGLang page_size
              <Choices
                value={page}
                label="SGLang page_size"
                items={[
                  [1, '1'],
                  [16, '16'],
                ]}
                onSelect={(n) => {
                  play.pause();
                  setPage(n);
                }}
              />
            </div>
          </div>
        )
      }
      tabs={
        <Choices
          value={edit}
          label={ru ? 'Позиция изменения' : 'Edit position'}
          onSelect={choose}
          items={[
            [15, ru ? 'Граница #15' : 'Boundary #15'],
            [16, '#16'],
            [3, 'AP-1 · Timestamp'],
            [21, 'AP-2 · Tools'],
            [29, 'AP-3 · BPE'],
            [58, ru ? 'Хвост' : 'Suffix'],
            [-1, 'cache_salt'],
          ]}
        />
      }
      narrative={narrative}
      controls={
        !salt && (
          <ScrubControls
            value={edit}
            min={0}
            max={count - 1}
            unitLabel={`${ru ? 'Токен' : 'Token'} #${edit} / ${count - 1}`}
            onTogglePlay={play.toggle}
            isPlaying={play.playing}
            onChange={choose}
            locale={locale}
          />
        )
      }
      caption={
        ru
          ? 'Учебная модель. Токены пронумерованы с нуля. Перетащите маркер или выберите блок, чтобы сравнить хэши A и B. Хэши сокращены для наглядности.'
          : 'Illustrative model with zero-based positions. Drag the marker or select a block to inspect hashes A and B. Hashes are shortened for display.'
      }
    >
      <div className="hash-lab">
        <div className="token-edit">
          <b>{salt ? 'cache_salt' : '#' + edit}</b>
          <span>{salt ? 'tenant_a' : old}</span>
          <ArrowRight size={15} />
          <strong>{salt ? tenant : next}</strong>
        </div>
        <div className="token-source">
          <div className="token-parts" aria-hidden="true">
            {segments.map(({ name, short, size }) => (
              <span key={name} style={{ flex: size }}>
                <span>{name}</span>
                <small>{short}</small>
              </span>
            ))}
          </div>
          <span className="ribbon-label">A</span>
          <TokenRibbon count={count} />
          <span className="ribbon-label">B</span>
          <TokenRibbon count={count} edit={edit} onChange={choose} />
        </div>
        <div className="hash-summary">
          <strong>
            vLLM{' '}
            <span>
              · {ru ? 'блоки' : 'blocks'} × {block}
            </span>
          </strong>
          <b>
            {vllm} / {count}
          </b>
        </div>
        <div className="hash-blocks" role="group" aria-label={ru ? 'Цепочка хэшей' : 'Hash chain'}>
          {original.map((_, i) => {
            const hit = (i + 1) * block <= vllm;
            const first = i * block === vllm;
            const status = hit ? 'HIT' : first ? 'Δ' : 'MISS';
            return (
              <button
                type="button"
                key={i}
                data-result={status}
                aria-pressed={inspected === i}
                aria-label={`B${i} ${status}${first ? (ru ? ' · первое расхождение' : ' · first mismatch') : ''}`}
                onClick={() => {
                  play.pause();
                  inspect(i);
                }}
              >
                <b>B{i}</b> <span>{status}</span>
              </button>
            );
          })}
        </div>
        <div className="hash-detail" aria-live={play.playing ? 'off' : 'polite'}>
          <span>
            B{inspected} [{inspected * block}–{(inspected + 1) * block - 1}]
          </span>
          <span>
            H{inspected} = hash({inspected === 0 ? tenant : 'H' + (inspected - 1)}, T{inspected})
          </span>
          <span>
            A {original[inspected]} {original[inspected] === changed[inspected] ? '=' : '≠'} B {changed[inspected]}
          </span>
        </div>
        <div className="hash-summary">
          <strong>
            SGLang{' '}
            <span>
              · {ru ? 'страницы' : 'pages'} × {page}
            </span>
          </strong>
          <b>
            {radix} / {count}
          </b>
        </div>
        <div className="radix" aria-hidden="true">
          <i style={{ width: branch + '%' }} />
          <span>
            <i />
            <i />
          </span>
          <div>
            A<br />B
          </div>
        </div>
        <div className="fig-legend">
          <span className="fig-key">{ru ? 'Общее начало' : 'Shared prefix'}</span>
          <span className="fig-key rose">{ru ? 'Первая правка' : 'First edit'}</span>
          <span className="fig-key orange">{ru ? 'Пересчёт B' : 'Recompute B'}</span>
        </div>
      </div>
    </FigureStage>
  );
}
