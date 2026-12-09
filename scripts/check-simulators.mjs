#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const mathPath = path.join(ROOT, 'src', 'lib', 'simulators-math.ts');

// Transpile TypeScript math module in-memory so Node can execute it directly
const tsSource = fs.readFileSync(mathPath, 'utf8');
const jsCode = ts.transpileModule(tsSource, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;

const dataUrl = `data:text/javascript;base64,${Buffer.from(jsCode).toString('base64')}`;
const mod = await import(dataUrl);

const errors = [];
function assert(cond, msg) {
  if (!cond) errors.push(msg);
}

// 1. Roofline Simulator checks
const ex1 = mod.calcRoofline('h100', 'qwen3-8b-bf16', 'object-s3', 16384, 6);
assert(!ex1.offloadWins, `Roofline Ex1 (H100 + Qwen3-8B + S3 @ 16K): expected recompute to win, got recompute=${ex1.recomputeMs.toFixed(1)}ms vs restore=${ex1.restoreMs.toFixed(1)}ms`);

const ex2 = mod.calcRoofline('h100', 'kimi-k31-pro', 'dram-pcie', 32768, 6);
assert(ex2.offloadWins, `Roofline Ex2 (H100 + Kimi-K3.1-Pro + DRAM @ 32K): expected offload to win`);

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
const sharedPrefix = mod.runRoutingSim('prefix-queue', 8, 'shared-system', 'balanced');
assert(sharedPrefix.hitRatePct > sharedSticky.hitRatePct, `Shared System (N=8): Prefix+Queue (${sharedPrefix.hitRatePct}%) should beat Sticky (${sharedSticky.hitRatePct}%)`);

for (const pol of ['round-robin', 'sticky-session', 'prefix-pure', 'prefix-queue']) {
  const cliff = mod.runRoutingSim(pol, 4, 'multi-turn', 'tight');
  assert(cliff.totalEvictions > 0, `Eviction Cliff (20 dialogues, 4x3=12 slots): ${pol} should have evictions > 0, got ${cliff.totalEvictions}`);
}

// 3. Phase 3 Simulator checks (Agent Loop, Honest ROI, Prefix Clinic)
const p3Path = path.join(ROOT, 'src', 'lib', 'phase3-simulators-math.ts');
const p3Js = ts.transpileModule(fs.readFileSync(p3Path, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const p3 = await import(`data:text/javascript;base64,${Buffer.from(p3Js).toString('base64')}`);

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
const auditorSrc = fs.readFileSync(path.join(ROOT, 'src', 'lib', 'usage-auditor.ts'), 'utf8');
const auditorJs = ts.transpileModule(auditorSrc, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const auditorMod = await import(`data:text/javascript;base64,${Buffer.from(auditorJs).toString('base64')}`);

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

if (errors.length > 0) {
  console.error('\nSimulator invariant check FAILED:');
  for (const e of errors) console.error('  -', e);
  process.exit(1);
}

console.log(
  `OK: simulator checks passed (Roofline Ex1=${ex1.recomputeMs.toFixed(0)}ms vs ${ex1.restoreMs.toFixed(0)}ms; Hot-Tenant p99: pure=${hotPure.p99}ms vs queue=${hotQueue.p99}ms; AgentLoop: clean=$${loopClean.totalCostUsd.toFixed(3)} vs compact=$${loopCompact.totalCostUsd.toFixed(3)} vs rolling=$${loopRolling.totalCostUsd.toFixed(3)}; ROI churn=${roiChurn.totalSavingsPct.toFixed(1)}%; Clinic UTF-8: ${clinicResults.map((r) => `${r.commonPrefixBytes}B(${r.matchPct}%)`).join(' -> ')}).`,
);
