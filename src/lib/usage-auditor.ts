export type UsageContract =
  | 'openai-chat'
  | 'openai-responses'
  | 'anthropic'
  | 'gemini-generate'
  | 'gemini-interactions'
  | 'deepseek'
  | 'missing-telemetry'
  | 'invalid-json'
  | 'invalid-counters'
  | 'unrecognized';

export interface UsageAuditResult {
  status: 'valid' | 'invalid' | 'unknown' | 'undefined';
  contract: UsageContract;
  denominatorKind: 'inclusive' | 'additive' | 'partition' | 'missing' | 'none';
  providerLabel: string;
  totalInput: number | null;
  cachedRead: number | null;
  cacheWrite: number | null;
  uncachedInput: number | null;
  hitRatePct: number | null;
  effectiveInputMult: number | null;
  formula: string;
  verdictEn: string;
  verdictRu: string;
}

export interface UsageRates {
  read: number;
  write: number;
  write5m: number;
  write1h: number;
}

// Illustrative multipliers from the chapter, applied only when the reader requests a cost scenario.
export const EXAMPLE_RATES: UsageRates = { read: 0.1, write: 1.25, write5m: 1.25, write1h: 2 };

export const USAGE_PRESETS = [
  {
    id: 'openai-chat',
    label: 'OpenAI Chat',
    usage: { prompt_tokens: 16000, prompt_tokens_details: { cached_tokens: 14336 } },
  },
  {
    id: 'openai-responses',
    label: 'Responses',
    usage: { input_tokens: 16000, input_tokens_details: { cached_tokens: 12000, cache_write_tokens: 2500 } },
  },
  {
    id: 'anthropic',
    label: 'Anthropic',
    usage: { input_tokens: 1200, cache_creation_input_tokens: 2400, cache_read_input_tokens: 12400 },
  },
  { id: 'gemini', label: 'Gemini', usage: { total_input_tokens: 20000, total_cached_tokens: 15000 } },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    usage: { prompt_tokens: 16000, prompt_cache_hit_tokens: 12000, prompt_cache_miss_tokens: 4000 },
  },
  { id: 'stripped', label: 'null', usage: { prompt_tokens: 16000, prompt_tokens_details: null } },
  { id: 'zero', label: '0%', usage: { prompt_tokens: 16000, prompt_tokens_details: { cached_tokens: 0 } } },
].map(({ id, label, usage }) => ({ id, label, json: JSON.stringify({ usage }, null, 2) }));

function record(v: unknown): Record<string, unknown> | null {
  return v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

function count(v: unknown): v is number {
  return typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
}

const problem = (
  contract: 'missing-telemetry' | 'invalid-json' | 'invalid-counters' | 'unrecognized',
  verdictRu: string,
  verdictEn: string,
  totalInput: number | null = null,
): UsageAuditResult => ({
  status: contract.startsWith('invalid') ? 'invalid' : 'unknown',
  contract,
  denominatorKind: contract === 'missing-telemetry' ? 'missing' : 'none',
  providerLabel: '—',
  totalInput,
  cachedRead: null,
  cacheWrite: null,
  uncachedInput: null,
  hitRatePct: null,
  effectiveInputMult: null,
  formula: '—',
  verdictRu,
  verdictEn,
});

const missing = (total: number | null = null) =>
  problem(
    'missing-telemetry',
    'Не хватает счётчиков. Проверьте исходный ответ и передачу полей через SDK или прокси. Для вывода о нулевом чтении нужен явный 0.',
    'Some counters are missing. Check the original response and how the SDK or proxy forwards fields. A confirmed zero needs an explicit 0.',
    total,
  );
const conflict = () =>
  problem(
    'invalid-counters',
    'Счётчики противоречат друг другу. Проверьте общий вход и сумму его частей.',
    'The counters disagree. Check the input total against its parts.',
  );
const malformed = () =>
  problem(
    'invalid-counters',
    'Число токенов должно быть целым, неотрицательным и представимым без потери точности.',
    'Token counts must be nonnegative, safe integers.',
  );
const unknown = () =>
  problem(
    'unrecognized',
    'Нужен объект usage или usageMetadata с известными полями входа.',
    'Provide a usage or usageMetadata object with recognized input counters.',
  );

export function analyzeUsageJson(raw: string, rates?: UsageRates): UsageAuditResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return problem('invalid-json', 'Проверьте синтаксис JSON.', 'Check the JSON syntax.');
  }
  const root = record(parsed);
  if (!root) return unknown();
  const u = record(root.usage) ?? record(root.usageMetadata) ?? root;
  const bad = (...fields: unknown[]) => fields.some((n) => n != null && !count(n));

  function result(
    contract: UsageContract,
    providerLabel: string,
    kind: 'inclusive' | 'partition' | 'additive',
    total: number,
    read: number,
    write: number,
    writeCost?: number,
  ): UsageAuditResult {
    if (!count(total) || read + write > total) return conflict();
    const plain = total - read - write;
    const hit = total ? (read / total) * 100 : null;
    const effective =
      rates && total ? (plain + read * rates.read + (writeCost ?? write * rates.write)) / total : null;
    const [ru, en] =
      total === 0
        ? [
            'Вход пуст. При нулевом знаменателе доля чтений не определена.',
            'With no input tokens, the read fraction is undefined.',
          ]
        : read === 0
          ? [
              'В счётчике чтения явно указан ноль. Проверьте, был ли префикс уже записан и совпал ли он в следующем запросе.',
              'The read counter explicitly reports zero. Check whether the prefix was written and matched on the next request.',
            ]
          : kind === 'additive'
            ? [
                'В input_tokens указана только обычная часть входа. Для полного входа прибавляем чтение и запись.',
                'input_tokens counts only regular input. Add cache reads and writes to get the whole input.',
              ]
            : kind === 'partition'
              ? [
                  'Сумма попаданий и промахов даёт полный вход. На неё делим число токенов, прочитанных из кэша.',
                  'Hits plus misses make up the total input. Divide cached tokens by this sum.',
                ]
              : [
                  'Чтения уже входят в общее число токенов. Если прибавить их ещё раз, знаменатель окажется завышенным.',
                  'The input total already includes cached reads. Adding them again inflates the denominator.',
                ];
    return {
      status: total ? 'valid' : 'undefined',
      contract,
      providerLabel,
      denominatorKind: kind,
      totalInput: total,
      cachedRead: read,
      cacheWrite: write,
      uncachedInput: plain,
      hitRatePct: hit,
      effectiveInputMult: effective,
      formula: hit === null ? '—' : `${read} / ${total} = ${hit.toFixed(1)}%`,
      verdictRu: ru,
      verdictEn: en,
    };
  }

  if ('cache_read_input_tokens' in u || 'cache_creation_input_tokens' in u || 'cache_creation' in u) {
    const { input_tokens: plain, cache_read_input_tokens: read, cache_creation_input_tokens: write } = u;
    if (bad(plain, read, write)) return malformed();
    // An absent additive bucket also makes the whole denominator unknown.
    if (!count(plain) || !count(read) || !count(write)) return missing();
    const ttl = record(u.cache_creation);
    let writeCost: number | undefined;
    if (ttl && ('ephemeral_5m_input_tokens' in ttl || 'ephemeral_1h_input_tokens' in ttl)) {
      const short = ttl.ephemeral_5m_input_tokens;
      const long = ttl.ephemeral_1h_input_tokens;
      if (bad(short, long)) return malformed();
      if (count(short) && count(long)) {
        if (short + long !== write) return conflict();
        if (rates) writeCost = short * rates.write5m + long * rates.write1h;
      } else {
        // The aggregate remains valid, but a partial TTL breakdown cannot price it.
        if ((count(short) && short > write) || (count(long) && long > write)) return conflict();
        return {
          ...result('anthropic', 'Anthropic Messages', 'additive', plain + read + write, read, write),
          effectiveInputMult: null,
        };
      }
    }
    return result('anthropic', 'Anthropic Messages', 'additive', plain + read + write, read, write, writeCost);
  }
  if ('prompt_cache_hit_tokens' in u || 'prompt_cache_miss_tokens' in u) {
    const { prompt_cache_hit_tokens: read, prompt_cache_miss_tokens: miss, prompt_tokens: total } = u;
    if (bad(read, miss, total)) return malformed();
    if (!count(read) || !count(miss)) return missing(count(total) ? total : null);
    if (count(total) && total !== read + miss) return conflict();
    const nested = record(u.prompt_tokens_details)?.cached_tokens;
    if (nested != null && nested !== read) return conflict();
    return result('deepseek', 'DeepSeek', 'partition', read + miss, read, 0);
  }

  function inclusive(contract: UsageContract, name: string, total: unknown, read: unknown, write: unknown) {
    if (bad(total, read, write)) return malformed();
    if (!count(total)) return missing();
    if ((count(write) && write > total) || (count(read) && read > total)) return conflict();
    if (!count(read) || !count(write)) return missing(total);
    return result(contract, name, 'inclusive', total, read, write);
  }
  const chat = record(u.prompt_tokens_details);
  if ('prompt_tokens' in u || chat)
    return inclusive(
      'openai-chat',
      'OpenAI Chat / vLLM',
      u.prompt_tokens,
      chat?.cached_tokens,
      chat && 'cache_write_tokens' in chat ? chat.cache_write_tokens : 0,
    );
  const responses = record(u.input_tokens_details);
  if ('input_tokens' in u || responses)
    return inclusive(
      'openai-responses',
      'OpenAI Responses',
      u.input_tokens,
      responses?.cached_tokens,
      responses && 'cache_write_tokens' in responses ? responses.cache_write_tokens : 0,
    );
  if ('promptTokenCount' in u || 'cachedContentTokenCount' in u) {
    return inclusive(
      'gemini-generate',
      'Gemini generateContent',
      u.promptTokenCount,
      u.cachedContentTokenCount,
      0,
    );
  }
  if ('total_input_tokens' in u || 'total_cached_tokens' in u) {
    return inclusive('gemini-interactions', 'Gemini Interactions', u.total_input_tokens, u.total_cached_tokens, 0);
  }
  return unknown();
}
