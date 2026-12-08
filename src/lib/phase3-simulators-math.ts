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

const BASE_PREFIX = 12000;
const NEW_PER_TURN = 1500;
const OUTPUT_PER_TURN = 350;
const PRICE_IN_PER_1M = 3.0;
const PRICE_READ_PER_1M = 0.3; // 0.1x
const PRICE_WRITE_PER_1M = 3.75; // 1.25x
const PRICE_OUT_PER_1M = 15.0;

function runLoopCore(opts: AgentLoopOpts) {
  const turns: AgentTurnResult[] = [];
  let prevTotalInput = 0;
  let totalCostUsd = 0;
  let totalInputAll = 0;
  let totalCachedAll = 0;
  let prefixBreaks = 0;

  for (let t = 1; t <= 15; t++) {
    let totalInput = 0;
    let cachedRead = 0;
    let uncachedWrite = 0;
    let isBreak = false;
    let reason: AgentTurnResult['reason'] = 'warm';

    if (t === 1) {
      totalInput = BASE_PREFIX + NEW_PER_TURN;
      cachedRead = 0;
      uncachedWrite = totalInput;
      reason = 'cold';
    } else if (opts.mcpDrift && (t === 5 || t === 10)) {
      totalInput = prevTotalInput + NEW_PER_TURN;
      cachedRead = 0;
      uncachedWrite = totalInput;
      isBreak = true;
      reason = 'mcp';
      prefixBreaks += 1;
    } else if (opts.ap15EffortToggle && (t === 4 || t === 8 || t === 12)) {
      totalInput = prevTotalInput + NEW_PER_TURN;
      cachedRead = 0;
      uncachedWrite = totalInput;
      isBreak = true;
      reason = 'ap15';
      prefixBreaks += 1;
    } else if (opts.compaction === 'rolling-window' && t >= 7) {
      // Rolling window drops earliest turn -> breaks prefix on every turn 7..15
      totalInput = BASE_PREFIX + 6 * NEW_PER_TURN;
      cachedRead = 0;
      uncachedWrite = totalInput;
      isBreak = true;
      reason = 'rolling';
      prefixBreaks += 1;
    } else if (opts.compaction === 'checkpoint-compact' && t === 9) {
      // Single checkpoint compaction: preserves BASE_PREFIX, rewrites 2,000-tok summary + new turn
      const summaryTokens = 2000;
      cachedRead = BASE_PREFIX;
      uncachedWrite = summaryTokens + NEW_PER_TURN;
      totalInput = cachedRead + uncachedWrite;
      reason = 'compact';
    } else {
      totalInput = prevTotalInput + NEW_PER_TURN;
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
// Widget #6: Honest Cache ROI & Paid-Write Break-Even Calculator
// ============================================================================

export interface HonestRoiOpts {
  inputTokens: number;
  outputTokens: number;
  hitRatePct: number;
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
    hitRatePct,
    priceInPer1M,
    priceOutPer1M,
    writeMult,
    readMult,
    readsPerWrite,
    monthlyReqsK,
  } = opts;

  const nMinReads = writeMult > 1 && readMult < 1 ? Math.ceil((writeMult - 1) / (1 - readMult)) : 0;
  const hitFrac = Math.max(0, Math.min(1, hitRatePct / 100));

  const uncachedInputCost = (inputTokens / 1e6) * priceInPer1M;
  const outputCost = (outputTokens / 1e6) * priceOutPer1M;
  const uncachedReqCost = uncachedInputCost + outputCost;

  const avgCacheableMult = (writeMult + readsPerWrite * readMult) / (1 + readsPerWrite);
  const cachedInputCost =
    ((inputTokens * hitFrac * avgCacheableMult + inputTokens * (1 - hitFrac)) / 1e6) * priceInPer1M;
  const cachedReqCost = cachedInputCost + outputCost;

  const totalSavingsPct = uncachedReqCost > 0 ? ((uncachedReqCost - cachedReqCost) / uncachedReqCost) * 100 : 0;
  const inputSavingsPct = uncachedInputCost > 0 ? ((uncachedInputCost - cachedInputCost) / uncachedInputCost) * 100 : 0;
  const outputSharePct = cachedReqCost > 0 ? (outputCost / cachedReqCost) * 100 : 0;

  const monthlyUncachedUsd = uncachedReqCost * monthlyReqsK * 1000;
  const monthlyCachedUsd = cachedReqCost * monthlyReqsK * 1000;
  const monthlyDeltaUsd = monthlyUncachedUsd - monthlyCachedUsd;
  const writeChurnLoss = writeMult > 1 && readsPerWrite < nMinReads;

  return {
    nMinReads,
    uncachedReqCost,
    cachedReqCost,
    uncachedInputCost,
    cachedInputCost,
    outputCost,
    totalSavingsPct,
    inputSavingsPct,
    outputSharePct,
    monthlyUncachedUsd,
    monthlyCachedUsd,
    monthlyDeltaUsd,
    writeChurnLoss,
  };
}

// ============================================================================
// Widget #7: Fix the Broken Prefix Clinic (Real Byte-Level Diff)
// ============================================================================

export interface ClinicStepInput {
  step: number;
  file: string;
  title_en: string;
  title_ru: string;
  request_a: Record<string, unknown>;
  request_b: Record<string, unknown>;
}

export function analyzeClinicStep(step: ClinicStepInput) {
  const strA = JSON.stringify(step.request_a, null, 2);
  const strB = JSON.stringify(step.request_b, null, 2);
  const minLen = Math.min(strA.length, strB.length);

  let commonPrefixBytes = 0;
  while (commonPrefixBytes < minLen && strA[commonPrefixBytes] === strB[commonPrefixBytes]) {
    commonPrefixBytes += 1;
  }

  const totalBytesA = strA.length;
  const matchPct = totalBytesA > 0 ? Math.round((commonPrefixBytes / totalBytesA) * 100) : 0;

  const linesA = strA.split('\n');
  const linesB = strB.split('\n');
  let firstDiffLineIdx = 0;
  const maxLines = Math.min(linesA.length, linesB.length);
  while (firstDiffLineIdx < maxLines && linesA[firstDiffLineIdx] === linesB[firstDiffLineIdx]) {
    firstDiffLineIdx += 1;
  }

  // Find enclosing top-level JSON key at or before firstDiffLineIdx
  let firstDiffKey = 'root';
  for (let i = Math.min(firstDiffLineIdx, linesA.length - 1); i >= 0; i--) {
    const m = linesA[i].match(/^  "([^"]+)":/);
    if (m) {
      firstDiffKey = m[1];
      break;
    }
  }

  const startLine = Math.max(0, firstDiffLineIdx - 1);
  const endLine = Math.min(maxLines, firstDiffLineIdx + 3);
  const snippetA = linesA.slice(startLine, endLine).join('\n');
  const snippetB = linesB.slice(startLine, endLine).join('\n');

  return {
    commonPrefixBytes,
    totalBytesA,
    matchPct,
    firstDiffLine: firstDiffLineIdx + 1,
    firstDiffKey,
    snippetA,
    snippetB,
  };
}
