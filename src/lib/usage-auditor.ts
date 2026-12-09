export type UsageContract =
  | 'openai-chat'
  | 'openai-responses'
  | 'anthropic'
  | 'gemini-generate'
  | 'gemini-interactions'
  | 'deepseek'
  | 'missing-telemetry'
  | 'invalid-json'
  | 'unrecognized';

export interface UsageAuditResult {
  contract: UsageContract;
  denominatorKind: 'inclusive' | 'additive' | 'partition' | 'missing' | 'none';
  providerLabel: string;
  totalInput: number;
  cachedRead: number;
  cacheWrite: number;
  uncachedInput: number;
  hitRatePct: number | null;
  effectiveInputMult: number | null;
  formula: string;
  verdictEn: string;
  verdictRu: string;
}

export interface UsagePreset {
  id: string;
  labelEn: string;
  labelRu: string;
  json: string;
}

export const USAGE_PRESETS: UsagePreset[] = [
  {
    id: 'openai-chat',
    labelEn: 'OpenAI Chat · 89.6%',
    labelRu: 'OpenAI Chat · 89,6%',
    json: JSON.stringify(
      {
        usage: {
          prompt_tokens: 16000,
          completion_tokens: 420,
          prompt_tokens_details: {
            cached_tokens: 14336,
          },
        },
      },
      null,
      2,
    ),
  },
  {
    id: 'anthropic',
    labelEn: 'Anthropic · Write + Read',
    labelRu: 'Anthropic · Запись + Чтение',
    json: JSON.stringify(
      {
        usage: {
          input_tokens: 1200,
          cache_creation_input_tokens: 2400,
          cache_read_input_tokens: 12400,
          output_tokens: 380,
        },
      },
      null,
      2,
    ),
  },
  {
    id: 'gemini',
    labelEn: 'Gemini · Interactions',
    labelRu: 'Gemini · Interactions',
    json: JSON.stringify(
      {
        usage: {
          total_input_tokens: 20000,
          total_cached_tokens: 15000,
          total_output_tokens: 510,
        },
      },
      null,
      2,
    ),
  },
  {
    id: 'stripped',
    labelEn: 'Stripped SDK (null ≠ 0%)',
    labelRu: 'Обрезанный SDK (null ≠ 0%)',
    json: JSON.stringify(
      {
        usage: {
          prompt_tokens: 16000,
          completion_tokens: 350,
          prompt_tokens_details: null,
        },
      },
      null,
      2,
    ),
  },
];

function numOrNull(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null;
}

function asRecord(v: unknown): Record<string, unknown> | null {
  return v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

export function analyzeUsageJson(raw: string): UsageAuditResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {
      contract: 'invalid-json',
      denominatorKind: 'none',
      providerLabel: 'JSON Error',
      totalInput: 0,
      cachedRead: 0,
      cacheWrite: 0,
      uncachedInput: 0,
      hitRatePct: null,
      effectiveInputMult: null,
      formula: 'JSON.parse failed',
      verdictEn: 'Invalid JSON — paste a valid usage object or full API response.',
      verdictRu: 'Некорректный JSON — вставьте валидный объект usage или полный ответ API.',
    };
  }

  const root = asRecord(parsed);
  if (!root) {
    return {
      contract: 'unrecognized',
      denominatorKind: 'none',
      providerLabel: 'Unknown',
      totalInput: 0,
      cachedRead: 0,
      cacheWrite: 0,
      uncachedInput: 0,
      hitRatePct: null,
      effectiveInputMult: null,
      formula: 'Expected a JSON object',
      verdictEn: 'Expected a JSON object containing usage fields.',
      verdictRu: 'Ожидается JSON-объект с полями usage.',
    };
  }

  const u = asRecord(root.usage) ?? asRecord(root.usageMetadata) ?? root;

  // 1. Anthropic Messages API (additive denominator)
  const anthInput = numOrNull(u.input_tokens);
  const anthRead = numOrNull(u.cache_read_input_tokens);
  const anthWrite = numOrNull(u.cache_creation_input_tokens);
  if (anthInput !== null && (anthRead !== null || anthWrite !== null)) {
    const read = anthRead ?? 0;
    const write = anthWrite ?? 0;
    const total = anthInput + read + write;
    const hitPct = total > 0 ? (read / total) * 100 : 0;
    const effMult = total > 0 ? (anthInput * 1.0 + read * 0.1 + write * 1.25) / total : 1;
    return {
      contract: 'anthropic',
      denominatorKind: 'additive',
      providerLabel: 'Anthropic Messages (additive)',
      totalInput: total,
      cachedRead: read,
      cacheWrite: write,
      uncachedInput: anthInput,
      hitRatePct: hitPct,
      effectiveInputMult: effMult,
      formula: `total = ${anthInput} + ${read} + ${write} = ${total}; hit = ${read} / ${total} = ${hitPct.toFixed(1)}%`,
      verdictEn:
        write > 0 && read === 0
          ? 'Cold write turn: you paid the 1.25× write premium — verify subsequent turns read this prefix before TTL expires.'
          : `Additive contract detected: ${hitPct.toFixed(1)}% of total input came from cache (illustrative input cost ${effMult.toFixed(2)}× vs 1.00× uncached).`,
      verdictRu:
        write > 0 && read === 0
          ? 'Холодная запись: вы заплатили наценку 1,25× — проверьте, что следующие ходы читают префикс до истечения TTL.'
          : `Раздельный знаменатель (Anthropic): ${hitPct.toFixed(1).replace('.', ',')}% входа взято из кэша (ориентир цены входа ${effMult.toFixed(2).replace('.', ',')}× против 1,00×).`,
    };
  }

  // 2. DeepSeek (partition)
  const dsHit = numOrNull(u.prompt_cache_hit_tokens);
  const dsMiss = numOrNull(u.prompt_cache_miss_tokens);
  if (dsHit !== null && dsMiss !== null) {
    const total = dsHit + dsMiss;
    const hitPct = total > 0 ? (dsHit / total) * 100 : 0;
    const effMult = total > 0 ? (dsMiss * 1.0 + dsHit * 0.1) / total : 1;
    return {
      contract: 'deepseek',
      denominatorKind: 'partition',
      providerLabel: 'DeepSeek (hit + miss partition)',
      totalInput: total,
      cachedRead: dsHit,
      cacheWrite: 0,
      uncachedInput: dsMiss,
      hitRatePct: hitPct,
      effectiveInputMult: effMult,
      formula: `total = ${dsHit} + ${dsMiss} = ${total}; hit = ${dsHit} / ${total} = ${hitPct.toFixed(1)}%`,
      verdictEn: `DeepSeek partition contract: ${hitPct.toFixed(1)}% cached read (${effMult.toFixed(2)}× illustrative input cost).`,
      verdictRu: `Разбиение DeepSeek (hit + miss): ${hitPct.toFixed(1).replace('.', ',')}% чтения из кэша (ориентир цены входа ${effMult.toFixed(2).replace('.', ',')}×).`,
    };
  }

  // 3. OpenAI Chat Completions (inclusive)
  const oaiPrompt = numOrNull(u.prompt_tokens);
  const oaiChatDetails = asRecord(u.prompt_tokens_details);
  const oaiChatCached = numOrNull(oaiChatDetails?.cached_tokens);
  if (oaiPrompt !== null && oaiChatCached !== null) {
    const write = numOrNull(oaiChatDetails?.cache_write_tokens) ?? 0;
    const uncached = Math.max(0, oaiPrompt - oaiChatCached - write);
    const hitPct = oaiPrompt > 0 ? (oaiChatCached / oaiPrompt) * 100 : 0;
    const effMult = oaiPrompt > 0 ? (uncached * 1.0 + oaiChatCached * 0.1 + write * 1.25) / oaiPrompt : 1;
    return {
      contract: 'openai-chat',
      denominatorKind: 'inclusive',
      providerLabel: 'OpenAI Chat / vLLM (inclusive)',
      totalInput: oaiPrompt,
      cachedRead: oaiChatCached,
      cacheWrite: write,
      uncachedInput: uncached,
      hitRatePct: hitPct,
      effectiveInputMult: effMult,
      formula: `hit = ${oaiChatCached} / ${oaiPrompt} = ${hitPct.toFixed(1)}% (uncached = ${uncached})`,
      verdictEn:
        oaiChatCached === 0
          ? 'Confirmed 0% cache hit (field present and explicitly 0): inspect AP-1/AP-2 prefix drift or 1,024-token threshold.'
          : `Inclusive contract: ${hitPct.toFixed(1)}% of prompt_tokens served from cache (${effMult.toFixed(2)}× illustrative input cost).`,
      verdictRu:
        oaiChatCached === 0
          ? 'Подтверждённый 0% hit (поле пришло и явно равно 0): проверьте AP-1/AP-2 дрейф префикса или порог 1 024 токена.'
          : `Включённый знаменатель: ${hitPct.toFixed(1).replace('.', ',')}% от prompt_tokens взято из кэша (ориентир цены входа ${effMult.toFixed(2).replace('.', ',')}×).`,
    };
  }

  // 4. OpenAI Responses API (inclusive)
  const oaiRespDetails = asRecord(u.input_tokens_details);
  const oaiRespCached = numOrNull(oaiRespDetails?.cached_tokens);
  if (anthInput !== null && oaiRespCached !== null) {
    const write = numOrNull(oaiRespDetails?.cache_write_tokens) ?? 0;
    const uncached = Math.max(0, anthInput - oaiRespCached - write);
    const hitPct = anthInput > 0 ? (oaiRespCached / anthInput) * 100 : 0;
    const effMult = anthInput > 0 ? (uncached * 1.0 + oaiRespCached * 0.1 + write * 1.25) / anthInput : 1;
    return {
      contract: 'openai-responses',
      denominatorKind: 'inclusive',
      providerLabel: 'OpenAI Responses (inclusive)',
      totalInput: anthInput,
      cachedRead: oaiRespCached,
      cacheWrite: write,
      uncachedInput: uncached,
      hitRatePct: hitPct,
      effectiveInputMult: effMult,
      formula: `hit = ${oaiRespCached} / ${anthInput} = ${hitPct.toFixed(1)}% (uncached = ${uncached})`,
      verdictEn: `OpenAI Responses inclusive contract: ${hitPct.toFixed(1)}% cached read (${effMult.toFixed(2)}× illustrative input cost).`,
      verdictRu: `OpenAI Responses (включённый знаменатель): ${hitPct.toFixed(1).replace('.', ',')}% из кэша (ориентир цены входа ${effMult.toFixed(2).replace('.', ',')}×).`,
    };
  }

  // 5. Gemini generateContent (inclusive)
  const gemPrompt = numOrNull(u.promptTokenCount);
  const gemCached = numOrNull(u.cachedContentTokenCount);
  if (gemPrompt !== null && gemCached !== null) {
    const uncached = Math.max(0, gemPrompt - gemCached);
    const hitPct = gemPrompt > 0 ? (gemCached / gemPrompt) * 100 : 0;
    const effMult = gemPrompt > 0 ? (uncached * 1.0 + gemCached * 0.1) / gemPrompt : 1;
    return {
      contract: 'gemini-generate',
      denominatorKind: 'inclusive',
      providerLabel: 'Gemini generateContent (inclusive)',
      totalInput: gemPrompt,
      cachedRead: gemCached,
      cacheWrite: 0,
      uncachedInput: uncached,
      hitRatePct: hitPct,
      effectiveInputMult: effMult,
      formula: `hit = ${gemCached} / ${gemPrompt} = ${hitPct.toFixed(1)}% (uncached = ${uncached})`,
      verdictEn: `Gemini inclusive contract: ${hitPct.toFixed(1)}% cachedContentTokenCount (${effMult.toFixed(2)}× illustrative input cost).`,
      verdictRu: `Gemini (включённый знаменатель): ${hitPct.toFixed(1).replace('.', ',')}% cachedContentTokenCount (ориентир цены входа ${effMult.toFixed(2).replace('.', ',')}×).`,
    };
  }

  // 6. Gemini Interactions API (inclusive)
  const gemIntInput = numOrNull(u.total_input_tokens);
  const gemIntCached = numOrNull(u.total_cached_tokens);
  if (gemIntInput !== null && gemIntCached !== null) {
    const uncached = Math.max(0, gemIntInput - gemIntCached);
    const hitPct = gemIntInput > 0 ? (gemIntCached / gemIntInput) * 100 : 0;
    const effMult = gemIntInput > 0 ? (uncached * 1.0 + gemIntCached * 0.1) / gemIntInput : 1;
    return {
      contract: 'gemini-interactions',
      denominatorKind: 'inclusive',
      providerLabel: 'Gemini Interactions (inclusive)',
      totalInput: gemIntInput,
      cachedRead: gemIntCached,
      cacheWrite: 0,
      uncachedInput: uncached,
      hitRatePct: hitPct,
      effectiveInputMult: effMult,
      formula: `hit = ${gemIntCached} / ${gemIntInput} = ${hitPct.toFixed(1)}% (uncached = ${uncached})`,
      verdictEn: `Gemini Interactions inclusive contract: ${hitPct.toFixed(1)}% total_cached_tokens (${effMult.toFixed(2)}× illustrative input cost).`,
      verdictRu: `Gemini Interactions (включённый знаменатель): ${hitPct.toFixed(1).replace('.', ',')}% total_cached_tokens (ориентир цены входа ${effMult.toFixed(2).replace('.', ',')}×).`,
    };
  }

  // 7. Missing / stripped telemetry (total input exists, cache breakdown is null or absent)
  const anyTotal = oaiPrompt ?? anthInput ?? gemPrompt ?? gemIntInput;
  if (anyTotal !== null) {
    return {
      contract: 'missing-telemetry',
      denominatorKind: 'missing',
      providerLabel: 'Missing Cache Telemetry',
      totalInput: anyTotal,
      cachedRead: 0,
      cacheWrite: 0,
      uncachedInput: anyTotal,
      hitRatePct: null,
      effectiveInputMult: null,
      formula: `total = ${anyTotal}, cached field = null / omitted → DO NOT coerce to 0%`,
      verdictEn: 'Telemetry missing — NOT a 0% cache hit! Your SDK or proxy stripped nested cache fields; fix logging before auditing.',
      verdictRu: 'Телеметрия потеряна — это НЕ 0% hit! SDK или прокси обрезал вложенные поля кэша; сначала почините логирование.',
    };
  }

  return {
    contract: 'unrecognized',
    denominatorKind: 'none',
    providerLabel: 'Unrecognized Schema',
    totalInput: 0,
    cachedRead: 0,
    cacheWrite: 0,
    uncachedInput: 0,
    hitRatePct: null,
    effectiveInputMult: null,
    formula: 'No known token counter keys found',
    verdictEn: 'No recognized OpenAI, Anthropic, Gemini, or DeepSeek usage keys found.',
    verdictRu: 'Не найдены знакомые ключи usage (OpenAI, Anthropic, Gemini или DeepSeek).',
  };
}
