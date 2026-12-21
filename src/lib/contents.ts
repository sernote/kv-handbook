import type { Locale } from '@/i18n';

// Compact labels for narrow navigation. The chapter itself always has the full MDX title.
const topics = {
  ru: [
    'Карта кэширования',
    'Память и внимание',
    'Движки инференса',
    'Иерархия памяти',
    'Роутинг и очереди',
    'Провайдеры и API',
    'Агенты и MCP',
    'Риски и экономика',
  ],
  en: [
    'The cache map',
    'Memory & attention',
    'Inference engines',
    'Memory hierarchy',
    'Routing & queues',
    'Providers & APIs',
    'Agents & MCP',
    'Risk & economics',
  ],
};

export function topic(locale: Locale, part: number) {
  return topics[locale][part];
}

export function partId(n: number) {
  return String(n).padStart(2, '0');
}

export const practices = [
  { part: 0, id: 'fig-bill', ru: 'Попадания в кэш и счёт', en: 'Cache hits and the bill' },
  { part: 0, id: 'fig-reuse', ru: 'Шаг, префикс и ответ', en: 'Decode, prefix and response' },
  { part: 0, id: 'fig-planes', ru: 'Пять слоёв кэша', en: 'Five cache layers' },
  { part: 1, id: 'fig-mask', ru: 'Причинная маска', en: 'Causal mask' },
  { part: 1, id: 'fig-heads', ru: 'Память MHA, GQA и MQA', en: 'MHA, GQA and MQA storage' },
  {
    part: 1,
    id: 'exp-e6',
    ru: 'E6 · FP8 KV и порог 832 токена',
    en: 'E6 · FP8 KV and the 832-token threshold',
  },
  { part: 2, id: 'sim-hash', ru: 'Хэши блоков и RadixAttention', en: 'Block hashes and RadixAttention' },
  { part: 2, id: 'exp-e1', ru: 'E1 · Задержка 1K–64K (Blackwell)', en: 'E1 · Latency 1K–64K (Blackwell)' },
  { part: 2, id: 'exp-e7', ru: 'E7 · Помехи prefill на ITL соседей', en: 'E7 · Prefill interference on neighbor ITL' },
  { part: 2, id: 'drylay-timestamp-in-prompt', ru: 'Время в начале промпта', en: 'Timestamp at the start' },
  { part: 3, id: 'sim-roofline', ru: 'Пересчёт или перенос KV', en: 'Recompute or restore KV' },
  { part: 3, id: 'fig-pages', ru: 'MFlashKV · Страницы NVMe', en: 'MFlashKV · NVMe pages' },
  { part: 4, id: 'sim-routing', ru: 'Очереди на репликах', en: 'Replica queues' },
  {
    part: 4,
    id: 'drylay-agent-session-affinity',
    ru: 'Где хранится история агента',
    en: 'Agent session affinity',
  },
  { part: 4, id: 'fig-dualpath', ru: 'Два пути чтения KV', en: 'DualPath KV reads' },
  { part: 5, id: 'sim-providers', ru: 'Сравнение провайдеров', en: 'Provider matrix' },
  { part: 5, id: 'tool-usage-auditor', ru: 'Разбор JSON usage', en: 'Usage JSON inspector' },
  { part: 6, id: 'fig-history', ru: 'Цена удаления 500 токенов', en: 'The cost of deleting 500 tokens' },
  { part: 6, id: 'sim-agent-loop', ru: '15 ходов агента', en: '15 agent turns' },
  { part: 6, id: 'drylay-agent-api-cache', ru: 'Префикс и счёт за API', en: 'Agent prefix and API cost' },
  { part: 7, id: 'sim-roi', ru: 'Калькулятор ROI', en: 'ROI calculator' },
  { part: 7, id: 'drylay-api-vs-gpu-day', ru: 'API или своя GPU', en: 'API vs GPU' },
  { part: 7, id: 'tool-antipatterns', ru: 'Антипаттерны', en: 'Anti-patterns' },
  { part: 7, id: 'sim-clinic', ru: 'Починка префикса', en: 'Prefix clinic' },
  { part: 7, id: 'tool-cache-scorecard', ru: 'Самопроверка', en: 'Cache scorecard' },
];

export interface BookPart {
  partNumber: number;
  title: string;
  chapterSlug: string;
  headings?: { text: string; slug: string }[];
}
