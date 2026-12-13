// ============================================================================
// Widget #5: 15-Turn Agent Loop & Compaction Timeline
// ============================================================================

export type CompactionPolicy = 'append-only' | 'rolling-window' | 'checkpoint-compact';

export interface AgentLoopOpts {
  mcpDrift: boolean;
  ap15EffortToggle: boolean;
  compaction: CompactionPolicy;
}

export interface AgentTurnResult {
  turn: number;
  totalInput: number;
  cachedRead: number;
  uncachedWrite: number;
  output: number;
  turnCostUsd: number;
  isBreak: boolean;
  reason: 'cold' | 'warm' | 'mcp' | 'ap15' | 'rolling' | 'compact';
}

export const BASE_PREFIX = 12000;
export const NEW_PER_TURN = 1500;
export const OUTPUT_PER_TURN = 350;
export const SUMMARY_TOKENS = 2000;
export const SUMMARY_PROMPT_TOKENS = 500;
export const PRICE_IN_PER_1M = 3.0;
export const PRICE_READ_PER_1M = 0.3; // 0.1x
export const PRICE_WRITE_PER_1M = 3.75; // 1.25x
export const PRICE_OUT_PER_1M = 15.0;

// A single next turn, with and without deleting one slice of the previous request.
// Slices are a visual ruler. They are independent of any engine's cache block size.
export const HISTORY_SLICES = 40;
export const HISTORY_STRIDE = 500;
export function compareHistoryCut(index: number) {
  const prefix = Math.min(HISTORY_SLICES - 1, Math.max(0, Math.trunc(index))) * HISTORY_STRIDE;
  const previous = HISTORY_SLICES * HISTORY_STRIDE;
  const rewritten = previous - HISTORY_STRIDE - prefix;
  const cost = (read: number, write: number) => ({
    read, write, total: read + write,
    usd: (read * PRICE_READ_PER_1M + write * PRICE_WRITE_PER_1M) / 1e6,
  });
  return {
    previous, rewritten,
    append: cost(previous, HISTORY_STRIDE),
    edit: cost(prefix, rewritten + HISTORY_STRIDE),
  };
}

function runLoopCore(opts: AgentLoopOpts) {
  const turns: AgentTurnResult[] = [];
  let prevTotalInput = 0;
  let totalCostUsd = 0;
  let summaryCallCostUsd = 0;
  let totalInputAll = 0;
  let totalCachedAll = 0;
  let prefixBreaks = 0;

  for (let t = 1; t <= 15; t++) {
    // 1. History construction (decoupled from cache invalidation)
    let totalInput = 0;
    let historyShifted = false;
    let didCompact = false;

    if (t === 1) {
      totalInput = BASE_PREFIX + NEW_PER_TURN;
    } else if (opts.compaction === 'rolling-window' && t >= 7) {
      totalInput = BASE_PREFIX + 6 * NEW_PER_TURN;
      historyShifted = true;
    } else if (opts.compaction === 'checkpoint-compact' && t === 9) {
      totalInput = BASE_PREFIX + SUMMARY_TOKENS + NEW_PER_TURN;
      didCompact = true;
    } else {
      totalInput = prevTotalInput + NEW_PER_TURN;
    }

    // 2. Cache reuse boundary (first changed token)
    let cachedRead = 0;
    let uncachedWrite = 0;
    let isBreak = false;
    let reason: AgentTurnResult['reason'] = 'warm';

    if (t === 1) {
      cachedRead = 0;
      uncachedWrite = totalInput;
      reason = 'cold';
    } else if (opts.mcpDrift && (t === 5 || t === 10)) {
      cachedRead = 0;
      uncachedWrite = totalInput;
      isBreak = true;
      reason = 'mcp';
      prefixBreaks += 1;
    } else if (opts.ap15EffortToggle && (t === 4 || t === 8 || t === 12)) {
      cachedRead = 0;
      uncachedWrite = totalInput;
      isBreak = true;
      reason = 'ap15';
      prefixBreaks += 1;
    } else if (historyShifted) {
      // Static BASE_PREFIX stays warm; dropping oldest history turn invalidates the 9K suffix after BASE_PREFIX
      cachedRead = BASE_PREFIX;
      uncachedWrite = totalInput - BASE_PREFIX;
      isBreak = true;
      reason = 'rolling';
      prefixBreaks += 1;
    } else if (didCompact) {
      // Explicitly bill the warm summarization call run right before turn 9
      summaryCallCostUsd =
        (prevTotalInput / 1e6) * PRICE_READ_PER_1M +
        (SUMMARY_PROMPT_TOKENS / 1e6) * PRICE_WRITE_PER_1M +
        (SUMMARY_TOKENS / 1e6) * PRICE_OUT_PER_1M;
      totalCostUsd += summaryCallCostUsd;

      // Turn 9 reads BASE_PREFIX from cache and writes summary + new turn
      cachedRead = BASE_PREFIX;
      uncachedWrite = SUMMARY_TOKENS + NEW_PER_TURN;
      reason = 'compact';
    } else {
      cachedRead = prevTotalInput;
      uncachedWrite = NEW_PER_TURN;
      reason = 'warm';
    }

    const turnCostUsd =
      (cachedRead / 1e6) * PRICE_READ_PER_1M +
      (uncachedWrite / 1e6) * PRICE_WRITE_PER_1M +
      (OUTPUT_PER_TURN / 1e6) * PRICE_OUT_PER_1M;

    totalCostUsd += turnCostUsd;
    totalInputAll += totalInput;
    totalCachedAll += cachedRead;
    prevTotalInput = totalInput;

    turns.push({
      turn: t,
      totalInput,
      cachedRead,
      uncachedWrite,
      output: OUTPUT_PER_TURN,
      turnCostUsd,
      isBreak,
      reason,
    });
  }

  return {
    turns,
    totalCostUsd,
    summaryCallCostUsd,
    effectiveHitPct: Math.round((totalCachedAll / totalInputAll) * 100),
    prefixBreaks,
  };
}

export function simulateAgentLoop(opts: AgentLoopOpts) {
  const res = runLoopCore(opts);
  const clean = runLoopCore({ mcpDrift: false, ap15EffortToggle: false, compaction: 'append-only' });
  const costMultiplier = res.totalCostUsd / clean.totalCostUsd;
  return {
    ...res,
    cleanBaselineCostUsd: clean.totalCostUsd,
    costMultiplier,
  };
}

// ============================================================================
// Widget #6: Managed API Token ROI & Paid-Write Break-Even Calculator
// ============================================================================

export interface HonestRoiOpts {
  inputTokens: number;
  outputTokens: number;
  cacheablePrefixPct: number;
  priceInPer1M: number;
  priceOutPer1M: number;
  writeMult: number;
  readMult: number;
  readsPerWrite: number;
  monthlyReqsK: number;
}

export function calcHonestRoi(opts: HonestRoiOpts) {
  const {
    inputTokens,
    outputTokens,
    cacheablePrefixPct,
    priceInPer1M,
    priceOutPer1M,
    writeMult,
    readMult,
    readsPerWrite,
    monthlyReqsK,
  } = opts;

  const safeR = Math.max(0, readsPerWrite);
  const nMinReads = writeMult > 1 && readMult < 1 ? Math.ceil((writeMult - 1) / (1 - readMult)) : 0;
  const cacheableFrac = Math.max(0, Math.min(1, cacheablePrefixPct / 100));

  const uncachedInputCost = (inputTokens / 1e6) * priceInPer1M;
  const outputCost = (outputTokens / 1e6) * priceOutPer1M;
  const uncachedReqCost = uncachedInputCost + outputCost;

  // Explicit per-request average token cohort ledger
  const ordinaryInputTokens = inputTokens * (1 - cacheableFrac);
  const writtenInputTokens = inputTokens * cacheableFrac * (1 / (1 + safeR));
  const readInputTokens = inputTokens * cacheableFrac * (safeR / (1 + safeR));
  const observedReadSharePct = inputTokens > 0 ? (readInputTokens / inputTokens) * 100 : 0;

  const ordinaryInputCost = (ordinaryInputTokens / 1e6) * priceInPer1M;
  const writtenInputCost = (writtenInputTokens / 1e6) * priceInPer1M * writeMult;
  const readInputCost = (readInputTokens / 1e6) * priceInPer1M * readMult;
  const cachedInputCost = ordinaryInputCost + writtenInputCost + readInputCost;
  const cachedReqCost = cachedInputCost + outputCost;

  const totalSavingsPct = uncachedReqCost > 0 ? ((uncachedReqCost - cachedReqCost) / uncachedReqCost) * 100 : 0;
  const inputSavingsPct = uncachedInputCost > 0 ? ((uncachedInputCost - cachedInputCost) / uncachedInputCost) * 100 : 0;
  const maxPossibleSavingsPct = uncachedReqCost > 0 ? (uncachedInputCost / uncachedReqCost) * 100 : 0;
  const outputShareAfterCachePct = cachedReqCost > 0 ? (outputCost / cachedReqCost) * 100 : 0;

  const monthlyUncachedUsd = uncachedReqCost * monthlyReqsK * 1000;
  const monthlyCachedUsd = cachedReqCost * monthlyReqsK * 1000;
  const monthlyDeltaUsd = monthlyUncachedUsd - monthlyCachedUsd;
  const writeChurnLoss = writeMult > 1 && safeR < nMinReads;

  return {
    nMinReads,
    ordinaryInputTokens,
    writtenInputTokens,
    readInputTokens,
    observedReadSharePct,
    ordinaryInputCost,
    writtenInputCost,
    readInputCost,
    uncachedReqCost,
    cachedReqCost,
    uncachedInputCost,
    cachedInputCost,
    outputCost,
    totalSavingsPct,
    inputSavingsPct,
    maxPossibleSavingsPct,
    outputShareAfterCachePct,
    outputSharePct: outputShareAfterCachePct,
    monthlyUncachedUsd,
    monthlyCachedUsd,
    monthlyDeltaUsd,
    writeChurnLoss,
  };
}

// ============================================================================
// Widget #7: Fix the Broken Prefix Clinic (True UTF-8 Byte-Level Diff)
// ============================================================================

export interface ClinicStepInput {
  step: number;
  file: string;
  title_en: string;
  title_ru: string;
  note_en?: string;
  note_ru?: string;
  request_a: Record<string, unknown>;
  request_b: Record<string, unknown>;
}

const utf8Encoder = new TextEncoder();

export function analyzeClinicStep(step: ClinicStepInput) {
  const strA = JSON.stringify(step.request_a, null, 2);
  const strB = JSON.stringify(step.request_b, null, 2);

  const bytesA = utf8Encoder.encode(strA);
  const bytesB = utf8Encoder.encode(strB);
  const minByteLen = Math.min(bytesA.length, bytesB.length);

  let commonPrefixBytes = 0;
  while (commonPrefixBytes < minByteLen && bytesA[commonPrefixBytes] === bytesB[commonPrefixBytes]) {
    commonPrefixBytes += 1;
  }

  const totalBytesA = bytesA.length;
  const totalBytesB = bytesB.length;
  const matchPct = totalBytesA > 0 ? Math.round((commonPrefixBytes / totalBytesA) * 100) : 0;
  const identical = strA === strB;

  const linesA = strA.split('\n');
  const linesB = strB.split('\n');
  let firstDiffLineIdx = 0;
  const maxLines = Math.min(linesA.length, linesB.length);
  while (firstDiffLineIdx < maxLines && linesA[firstDiffLineIdx] === linesB[firstDiffLineIdx]) {
    firstDiffLineIdx += 1;
  }

  // Find enclosing top-level JSON key at or before firstDiffLineIdx
  let firstDiffKey: string | null = null;
  if (!identical) {
    firstDiffKey = 'root';
    for (let i = Math.min(firstDiffLineIdx, linesA.length - 1); i >= 0; i--) {
      const m = linesA[i].match(/^  "([^"]+)":/);
      if (m) {
        firstDiffKey = m[1];
        break;
      }
    }
  }

  // Check whether EVERY non-'input' top-level key matches in order and value
  const keysA = Object.keys(step.request_a);
  const keysB = Object.keys(step.request_b);
  const nonInputKeysA = keysA.filter((k) => k !== 'input');
  const nonInputKeysB = keysB.filter((k) => k !== 'input');
  const allNonInputMatch =
    nonInputKeysA.length === nonInputKeysB.length &&
    nonInputKeysA.every(
      (k, idx) => k === nonInputKeysB[idx] && JSON.stringify(step.request_a[k]) === JSON.stringify(step.request_b[k]),
    );
  const inputDiffers = JSON.stringify(step.request_a.input) !== JSON.stringify(step.request_b.input);
  const differsOnlyInInput = !identical && allNonInputMatch && inputDiffers;

  const startLine = identical ? 0 : Math.max(0, firstDiffLineIdx - 1);
  const endLine = identical ? Math.min(linesA.length, 4) : Math.min(Math.max(linesA.length, linesB.length), firstDiffLineIdx + 3);
  const snippetLinesA = linesA.slice(startLine, endLine);
  const snippetLinesB = linesB.slice(startLine, endLine);
  const diffLineIdxInSnippet = identical ? -1 : firstDiffLineIdx - startLine;

  let diffCharCol = 0;
  if (!identical) {
    const la = linesA[firstDiffLineIdx] ?? '';
    const lb = linesB[firstDiffLineIdx] ?? '';
    while (diffCharCol < Math.min(la.length, lb.length) && la[diffCharCol] === lb[diffCharCol]) {
      diffCharCol += 1;
    }
  }

  return {
    commonPrefixBytes,
    totalBytesA,
    totalBytesB,
    matchPct,
    identical,
    differsOnlyInInput,
    firstDiffLine: identical ? null : firstDiffLineIdx + 1,
    firstDiffKey,
    startLine: startLine + 1,
    snippetLinesA,
    snippetLinesB,
    diffLineIdxInSnippet,
    diffCharCol,
    snippetA: snippetLinesA.join('\n'),
    snippetB: snippetLinesB.join('\n'),
  };
}
