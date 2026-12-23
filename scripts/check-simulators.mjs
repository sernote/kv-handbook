#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createJiti } from 'jiti';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const src = createJiti(import.meta.url, {
  jsx: { runtime: 'automatic' },
  alias: { '@': path.join(ROOT, 'src') },
  fsCache: false,
});
const mod = await src.import('../src/lib/simulators-math.ts');

const errors = [];
function assert(cond, msg) {
  if (!cond) errors.push(msg);
}

// Check the rendered labels as well as the math. Percentages alone cannot detect
// a mismatch between a per-million price and a per-request cost.
const { default: BillComparison } = await src.import('../src/components/charts/BillComparison.tsx');
for (const locale of ['en', 'ru']) {
  const figure = renderToStaticMarkup(createElement(BillComparison, { locale }));
  for (const amount of ['0.018', '0.01152', '0.00648']) {
    const expected = '$' + (locale === 'ru' ? amount.replace('.', ',') : amount);
    assert(figure.includes(expected), `Chapter 0 cost chart must show ${expected} in ${locale}.`);
  }
  assert(figure.includes('−36%'), 'Chapter 0 must show a 36% saving for 1,000 output tokens.');
}

// 1. Roofline Simulator checks
const ex1 = mod.calcRoofline('h100', 'qwen3-8b-bf16', 'object-s3', 16384, 6);
assert(!ex1.offloadWins, `Roofline Ex1 (H100 + Qwen3-8B + S3 @ 16K): expected recompute to win, got recompute=${ex1.recomputeMs.toFixed(1)}ms vs restore=${ex1.restoreMs.toFixed(1)}ms`);

const ex2 = mod.calcRoofline('h100', 'kimi-k31-pro', 'dram-pcie', 32768, 6);
assert(ex2.offloadWins, `Roofline Ex2 (H100 + Kimi-K3.1-Pro + DRAM @ 32K): expected offload to win`);

const ex3zero = mod.calcRoofline('h100', 'kimi-k31-pro', 'dram-pcie', 32768, 0);
assert(
  ex3zero.amortizedNetSavingsMs < 0 && Math.abs(ex3zero.amortizedNetSavingsMs + ex3zero.writeMs) < 1e-6,
  `Roofline R=0: expected netSavings == -writeMs (${(-ex3zero.writeMs).toFixed(1)}ms), got ${ex3zero.amortizedNetSavingsMs.toFixed(1)}ms`,
);
const ex3a = mod.calcRoofline('h100', 'kimi-k31-pro', 'dram-pcie', 32768, 1);
const ex3b = mod.calcRoofline('h100', 'kimi-k31-pro', 'dram-pcie', 32768, 10);
assert(ex3b.amortizedNetSavingsMs > ex3a.amortizedNetSavingsMs, 'Roofline Ex3: reuseCount slider must change amortizedNetSavingsMs');

const l4Dram = mod.calcRoofline('l4', 'qwen3-8b-bf16', 'dram-pcie', 16384, 6);
assert(l4Dram.effGBps === 24, `L4 PCIe Gen4 cap (DRAM): expected 24 GB/s, got ${l4Dram.effGBps}`);
const l4Rdma = mod.calcRoofline('l4', 'qwen3-8b-bf16', 'rdma-400g', 16384, 6);
assert(l4Rdma.effGBps === 24, `L4 PCIe Gen4 cap (RDMA): expected 24 GB/s, got ${l4Rdma.effGBps}`);
const qwen32b = mod.ROOFLINE_MODELS.find((m) => m.id === 'qwen3-32b-bf16');
assert(qwen32b?.attnDim === 8192, `Qwen3-32B attnDim: expected 8192, got ${qwen32b?.attnDim}`);
const qwen4Hybrid = mod.calcRoofline('l4', 'qwen4-35b-a3b', 'dram-pcie', 32768, 6);
assert(qwen4Hybrid.offloadWins && Math.abs(qwen4Hybrid.kvGiB - 0.625) < 1e-3, `Qwen4-35B-A3B hybrid @ 32K on L4: expected offloadWins & 0.625 GiB, got offload=${qwen4Hybrid.offloadWins}, kvGiB=${qwen4Hybrid.kvGiB}`);
const dsV41S3 = mod.calcRoofline('h100', 'deepseek-v41-flash', 'object-s3', 16384, 6);
assert(dsV41S3.offloadWins && Math.abs(dsV41S3.kvGiB - (890 * 16384 / (1024 ** 3))) < 1e-3, `DeepSeek-V4.1-Flash @ 16K on S3: expected offloadWins, got recompute=${dsV41S3.recomputeMs.toFixed(1)}ms vs restore=${dsV41S3.restoreMs.toFixed(1)}ms`);

// 2. Routing Simulator checks
for (const policy of ['round-robin', 'sticky-session', 'prefix-pure', 'prefix-queue']) {
  for (const workload of ['hot-tenant', 'shared-system', 'multi-turn']) {
    for (const cap of ['tight', 'balanced']) {
      const r = mod.runRoutingSim(policy, 4, workload, cap);
      assert(r.maxPeakQueue <= r.totalReqs, `peakQueue (${r.maxPeakQueue}) > totalReqs (${r.totalReqs}) for ${policy}/${workload}/${cap}`);
    }
  }
}

const hotPure = mod.runRoutingSim('prefix-pure', 4, 'hot-tenant', 'balanced');
const hotQueue = mod.runRoutingSim('prefix-queue', 4, 'hot-tenant', 'balanced');
assert(hotPure.p99 > mod.ROUTING_SLO_MS, `Hot-Tenant Pure Prefix should breach SLO (${mod.ROUTING_SLO_MS}ms), got ${hotPure.p99}ms`);
assert(hotQueue.p99 <= mod.ROUTING_SLO_MS, `Hot-Tenant Prefix+Queue should meet SLO (${mod.ROUTING_SLO_MS}ms), got ${hotQueue.p99}ms`);
assert(hotPure.frames.length === 64 && hotPure.outcomes.length === 64, `Hot-Tenant Pure frames/outcomes length should be 64`);
assert(Math.round(hotPure.outcomes[hotPure.worstReqIdx].ttftMs) === hotPure.p99, `worstReqIdx outcome ttftMs must equal p99`);
assert(hotQueue.frames.length === 64 && hotQueue.outcomes.length === 64, `Hot-Tenant Queue frames/outcomes length should be 64`);

const sharedSticky = mod.runRoutingSim('sticky-session', 8, 'shared-system', 'balanced');
const hotRoundRobin = mod.runRoutingSim('round-robin', 4, 'hot-tenant', 'balanced');
assert(hotPure.p99 === 4555 && hotQueue.p99 === 700 && hotRoundRobin.p99 === 795, 'Chapter 4 comparison and simulator have diverged.');
for (const run of [hotPure, hotQueue, hotRoundRobin]) {
  for (const [i, frame] of run.frames.entries()) {
    const outcome = run.outcomes[i];
    const worker = frame.replicas[frame.chosenReplica];
    const jobs = Number(!!worker.inFlightPrefix) + worker.queuePrefixes.length;
    assert(jobs === outcome.queueDepthAtArrival + 1, 'Queue diagram must include the arriving job exactly once.');
    assert(outcome.ttftMs === outcome.startMs - outcome.arrivalMs + outcome.prefillMs, 'The TTFT bar must equal queue wait plus prefill.');
    assert(frame.isHitAtArrival === worker.readyPrefixes.includes(frame.reqPrefix), 'Reserved KV must not appear as a hit.');
  }
}

const sharedRr = mod.runRoutingSim('round-robin', 8, 'shared-system', 'balanced');
const sharedPrefix = mod.runRoutingSim('prefix-queue', 8, 'shared-system', 'balanced');
const sharedPure = mod.runRoutingSim('prefix-pure', 8, 'shared-system', 'balanced');
assert(
  sharedRr.hitRatePct === 75 && sharedPrefix.hitRatePct === 88 && sharedPure.hitRatePct === 97,
  `Shared System (N=8): expected RR=75%, Prefix+Queue=88%, Prefix-Pure=97%, got ${sharedRr.hitRatePct}/${sharedPrefix.hitRatePct}/${sharedPure.hitRatePct}`,
);

const mtRr = mod.runRoutingSim('round-robin', 4, 'multi-turn', 'balanced');
const mtQueue = mod.runRoutingSim('prefix-queue', 4, 'multi-turn', 'balanced');
assert(
  mtRr.hitRatePct === 0 && mtQueue.hitRatePct === 66 && mtQueue.p99 === 1620,
  `Multi-Turn (N=4, balanced): expected RR=0% and Prefix+Queue=66%/1620ms, got RR=${mtRr.hitRatePct}%, PQ=${mtQueue.hitRatePct}%/${mtQueue.p99}ms`,
);

for (const pol of ['round-robin', 'sticky-session', 'prefix-pure', 'prefix-queue']) {
  const cliff = mod.runRoutingSim(pol, 4, 'multi-turn', 'tight');
  assert(cliff.totalEvictions > 0, `Eviction Cliff (19 dialogues, 4x3=12 slots): ${pol} should have evictions > 0, got ${cliff.totalEvictions}`);
}

// 3. Phase 3 Simulator checks (Agent Loop, Honest ROI, Prefix Clinic)
const p3 = await src.import('../src/lib/phase3-simulators-math.ts');

for (let i = 0; i < p3.HISTORY_SLICES; i++) {
  const { previous, rewritten, append, edit } = p3.compareHistoryCut(i);
  assert(append.total === previous + 500 && edit.total === previous, 'The two next turns must differ by exactly 500 tokens.');
  assert(edit.read + rewritten + 500 === previous && edit.write === rewritten + 500, 'The removed tokens must not count as writes.');
  assert(i === 39 ? edit.usd < append.usd : edit.usd > append.usd, 'Deleting the last slice preserves all remaining old tokens.');
}
const cut = p3.compareHistoryCut(19);
assert(cut.rewritten === 10000 && cut.edit.read === 9500 && cut.edit.write === 10500, 'Chapter 6 midpoint must match the text.');

const loopClean = p3.simulateAgentLoop({ mcpDrift: false, ap15EffortToggle: false, compaction: 'append-only' });
const loopRolling = p3.simulateAgentLoop({ mcpDrift: false, ap15EffortToggle: false, compaction: 'rolling-window' });
const loopRollingAp15 = p3.simulateAgentLoop({ mcpDrift: false, ap15EffortToggle: true, compaction: 'rolling-window' });
const loopCompact = p3.simulateAgentLoop({ mcpDrift: false, ap15EffortToggle: false, compaction: 'checkpoint-compact' });
const loopBothDrift = p3.simulateAgentLoop({ mcpDrift: true, ap15EffortToggle: true, compaction: 'append-only' });

assert(loopClean.effectiveHitPct === 90, `AgentLoop clean: expected effectiveHitPct=90, got ${loopClean.effectiveHitPct}`);
assert(Math.abs(loopClean.totalCostUsd - 0.305775) < 1e-4, `AgentLoop clean: expected $0.305775, got $${loopClean.totalCostUsd}`);
assert(loopClean.summaryCallCostUsd === 0, 'AgentLoop clean: summaryCallCostUsd must be 0');

assert(Math.abs(loopRolling.totalCostUsd - 0.5184) < 1e-4, `AgentLoop rolling: expected $0.5184, got $${loopRolling.totalCostUsd}`);
assert(loopRolling.effectiveHitPct === 65, `AgentLoop rolling: expected effectiveHitPct=65, got ${loopRolling.effectiveHitPct}`);
for (let t = 7; t <= 15; t++) {
  const turn = loopRolling.turns[t - 1];
  assert(turn.totalInput === 21000 && turn.cachedRead === 12000, `AgentLoop rolling turn ${t}: expected totalInput=21000 & cachedRead=12000, got ${turn.totalInput}/${turn.cachedRead}`);
}
assert(
  loopRollingAp15.turns[7].totalInput === 21000 && loopRollingAp15.turns[7].cachedRead === 0,
  `AgentLoop rolling+AP15 turn 8: expected totalInput=21000 & cachedRead=0, got ${loopRollingAp15.turns[7].totalInput}/${loopRollingAp15.turns[7].cachedRead}`,
);

assert(loopCompact.summaryCallCostUsd > 0.038, `AgentLoop compact: expected billed summaryCallCostUsd > $0.038, got $${loopCompact.summaryCallCostUsd}`);
assert(Math.abs(loopCompact.totalCostUsd - 0.33075) < 1e-4, `AgentLoop compact: expected $0.33075, got $${loopCompact.totalCostUsd}`);
assert(
  loopClean.totalCostUsd < loopCompact.totalCostUsd && loopCompact.totalCostUsd < loopRolling.totalCostUsd,
  'AgentLoop 15-turn ordering: expected clean < compact < rolling',
);
assert(Math.abs(loopBothDrift.totalCostUsd - 0.688725) < 1e-4 && loopBothDrift.prefixBreaks === 5, `AgentLoop both drift: expected $0.688725 & 5 breaks, got $${loopBothDrift.totalCostUsd} & ${loopBothDrift.prefixBreaks}`);

// Honest ROI checks
const roiAgent3500 = p3.calcHonestRoi({ inputTokens: 8000, outputTokens: 3500, cacheablePrefixPct: 90, priceInPer1M: 3, priceOutPer1M: 15, writeMult: 1.25, readMult: 0.1, readsPerWrite: 10, monthlyReqsK: 500 });
const roiChurn = p3.calcHonestRoi({ inputTokens: 8000, outputTokens: 1000, cacheablePrefixPct: 90, priceInPer1M: 3, priceOutPer1M: 15, writeMult: 2.0, readMult: 0.1, readsPerWrite: 1, monthlyReqsK: 500 });
const roiZeroReads = p3.calcHonestRoi({ inputTokens: 8000, outputTokens: 1000, cacheablePrefixPct: 90, priceInPer1M: 3, priceOutPer1M: 15, writeMult: 1.25, readMult: 0.1, readsPerWrite: 0, monthlyReqsK: 500 });

assert(Math.abs(roiAgent3500.ordinaryInputTokens + roiAgent3500.writtenInputTokens + roiAgent3500.readInputTokens - 8000) < 1e-6, 'ROI ledger: token buckets must sum to inputTokens');
assert(Math.abs(roiAgent3500.maxPossibleSavingsPct - 31.3725) < 0.05, `ROI agent 3500 out: expected ceiling ~31.37%, got ${roiAgent3500.maxPossibleSavingsPct.toFixed(2)}%`);
assert(Math.abs(roiAgent3500.totalSavingsPct - 22.46) < 0.05, `ROI agent 3500 out: expected savings ~22.46%, got ${roiAgent3500.totalSavingsPct.toFixed(2)}%`);
assert(roiChurn.nMinReads === 2 && Math.abs(roiChurn.observedReadSharePct - 45) < 1e-6, `ROI churn: expected nMinReads=2 & observedReadSharePct=45%, got ${roiChurn.nMinReads}/${roiChurn.observedReadSharePct}`);
assert(roiChurn.writeChurnLoss && roiChurn.totalSavingsPct < -2.7, `ROI churn: expected negative savings ~-2.77%, got ${roiChurn.totalSavingsPct.toFixed(2)}%`);
assert(roiZeroReads.observedReadSharePct === 0 && roiZeroReads.totalSavingsPct < 0, 'ROI R=0: expected 0% observed read share and negative savings');

// Prefix Clinic (Responses API fixture) strict monotonic UTF-8 byte checks
const clinic = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'data', 'clinic-responses-demo.json'), 'utf8'));
const clinicResults = clinic.steps.map((s) => p3.analyzeClinicStep(s));
assert(clinicResults.length === 6, `Clinic: expected 6 steps, got ${clinicResults.length}`);
assert(clinicResults[0].firstDiffKey === 'instructions' && clinicResults[0].matchPct < 15, `Clinic Step 0: expected instructions divergence <15%, got ${clinicResults[0].firstDiffKey} (${clinicResults[0].matchPct}%)`);
for (let i = 1; i < clinicResults.length; i++) {
  assert(
    clinicResults[i].commonPrefixBytes > clinicResults[i - 1].commonPrefixBytes,
    `Clinic Step ${i}: commonPrefixBytes (${clinicResults[i].commonPrefixBytes}) must strictly exceed Step ${i - 1} (${clinicResults[i - 1].commonPrefixBytes})`,
  );
}
for (let i = 0; i < 5; i++) {
  assert(!clinicResults[i].differsOnlyInInput, `Clinic Step ${i}: differsOnlyInInput must be false`);
}
assert(clinicResults[5].differsOnlyInInput && clinicResults[5].firstDiffKey === 'input', `Clinic Step 5: expected differsOnlyInInput=true & firstDiffKey='input'`);
assert(clinicResults[5].commonPrefixBytes > 4500, `Clinic Step 5: expected >4500 UTF-8 bytes (>1,024 tokens), got ${clinicResults[5].commonPrefixBytes}`);

// 4. Verify every RU rule category exists in AntiPatternCatalog.tsx RU_CATEGORIES
const ruRules = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'data', 'synced', 'rules.ru.json'), 'utf8'));
const apCatalogSrc = fs.readFileSync(path.join(ROOT, 'src', 'components', 'widgets', 'AntiPatternCatalog.tsx'), 'utf8');
for (const r of ruRules.rules) {
  assert(apCatalogSrc.includes(`'${r.category}':`), `AntiPatternCatalog RU_CATEGORIES missing slug "${r.category}" (from ${r.id})`);
}

// 5. Usage JSON Auditor contract checks
const auditorMod = await src.import('../src/lib/usage-auditor.ts');

const oaiAudit = auditorMod.analyzeUsageJson('{"prompt_tokens":16000,"prompt_tokens_details":{"cached_tokens":14336}}');
assert(oaiAudit.contract === 'openai-chat' && oaiAudit.totalInput === 16000 && Math.abs(oaiAudit.hitRatePct - 89.6) < 0.05, `UsageAuditor OpenAI Chat failed: ${JSON.stringify(oaiAudit)}`);

const anthAudit = auditorMod.analyzeUsageJson('{"input_tokens":1664,"cache_read_input_tokens":14336,"cache_creation_input_tokens":0}');
assert(anthAudit.contract === 'anthropic' && anthAudit.totalInput === 16000 && Math.abs(anthAudit.hitRatePct - 89.6) < 0.05, `UsageAuditor Anthropic failed: ${JSON.stringify(anthAudit)}`);

const gemAudit = auditorMod.analyzeUsageJson('{"total_input_tokens":20000,"total_cached_tokens":15000}');
assert(gemAudit.contract === 'gemini-interactions' && gemAudit.hitRatePct === 75, `UsageAuditor Gemini failed: ${JSON.stringify(gemAudit)}`);

const dsAudit = auditorMod.analyzeUsageJson('{"prompt_cache_hit_tokens":12000,"prompt_cache_miss_tokens":4000}');
assert(dsAudit.contract === 'deepseek' && dsAudit.totalInput === 16000 && dsAudit.hitRatePct === 75, `UsageAuditor DeepSeek failed: ${JSON.stringify(dsAudit)}`);

const nullAudit = auditorMod.analyzeUsageJson('{"prompt_tokens":16000,"prompt_tokens_details":null}');
assert(nullAudit.contract === 'missing-telemetry' && nullAudit.hitRatePct === null, `UsageAuditor missing-telemetry failed: ${JSON.stringify(nullAudit)}`);

const audit = (usage, prices) => auditorMod.analyzeUsageJson(JSON.stringify({ usage }), prices);
const cases = [
  [{ prompt_tokens: 100, prompt_tokens_details: { cached_tokens: 0 } }, 'valid', 0],
  [{ input_tokens: 0, input_tokens_details: { cached_tokens: 0 } }, 'undefined', null],
  [{ input_tokens: 1, input_tokens_details: { cached_tokens: 2 } }, 'invalid', null],
  [{ prompt_tokens: 1200, prompt_tokens_details: { cached_tokens: 1800 } }, 'invalid', null],
  [{ prompt_tokens: 100, prompt_tokens_details: { cached_tokens: 90, cache_write_tokens: 11 } }, 'invalid', null],
  [{ input_tokens: 10, cache_read_input_tokens: null, cache_creation_input_tokens: 50 }, 'unknown', null],
  [{ input_tokens: 10, cache_read_input_tokens: 50, cache_creation_input_tokens: null }, 'unknown', null],
  [{ prompt_tokens: 19000, prompt_cache_hit_tokens: 14336, prompt_cache_miss_tokens: 1664 }, 'invalid', null],
  [{ promptTokenCount: 100, cachedContentTokenCount: 110 }, 'invalid', null],
  [{ prompt_tokens: 1200, prompt_tokens_details: { cached_tokens: -1 } }, 'invalid', null],
  [{ prompt_tokens: 1200, prompt_tokens_details: { cached_tokens: 2.5 } }, 'invalid', null],
];
for (const [usage, status, pct] of cases) {
  const result = audit(usage);
  assert(result.status === status && result.hitRatePct === pct, 'Unexpected usage state for ' + JSON.stringify(usage));
  assert(result.effectiveInputMult === null, 'The usage chart must not assign a rate by default.');
}
const longWrite = audit({
  input_tokens: 500, cache_read_input_tokens: 0, cache_creation_input_tokens: 1500,
  cache_creation: { ephemeral_5m_input_tokens: 0, ephemeral_1h_input_tokens: 1500 },
}, auditorMod.EXAMPLE_RATES);
assert(longWrite.effectiveInputMult === 1.75, 'One-hour sample must price the long TTL separately.');
for (const preset of auditorMod.USAGE_PRESETS) {
  const data = auditorMod.analyzeUsageJson(preset.json);
  if (preset.id === 'stripped') {
    assert(data.cachedRead === null && data.hitRatePct === null, 'Missing reads must not render as zero.');
  } else {
    assert(data.status === 'valid' && data.cachedRead + data.cacheWrite + data.uncachedInput === data.totalInput,
      'Usage bars must sum to the total for ' + preset.id);
  }
}

if (errors.length > 0) {
  console.error('\nSimulator invariant check FAILED:');
  for (const e of errors) console.error('  -', e);
  process.exit(1);
}

console.log(
  `OK: simulator checks passed (Roofline Ex1=${ex1.recomputeMs.toFixed(0)}ms vs ${ex1.restoreMs.toFixed(0)}ms; Hot-Tenant p99: pure=${hotPure.p99}ms vs queue=${hotQueue.p99}ms; AgentLoop: clean=$${loopClean.totalCostUsd.toFixed(3)} vs compact=$${loopCompact.totalCostUsd.toFixed(3)} vs rolling=$${loopRolling.totalCostUsd.toFixed(3)}; ROI churn=${roiChurn.totalSavingsPct.toFixed(1)}%; Clinic UTF-8: ${clinicResults.map((r) => `${r.commonPrefixBytes}B(${r.matchPct}%)`).join(' -> ')}).`,
);
