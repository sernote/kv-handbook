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

const ex2 = mod.calcRoofline('h100', 'deepseek-v3-mla', 'dram-pcie', 32768, 6);
assert(ex2.offloadWins, `Roofline Ex2 (H100 + DeepSeek-V3 MLA + DRAM @ 32K): expected offload to win`);

const ex3a = mod.calcRoofline('h100', 'deepseek-v3-mla', 'dram-pcie', 32768, 1);
const ex3b = mod.calcRoofline('h100', 'deepseek-v3-mla', 'dram-pcie', 32768, 10);
assert(ex3b.amortizedNetSavingsMs > ex3a.amortizedNetSavingsMs, 'Roofline Ex3: reuseCount slider must change amortizedNetSavingsMs');

const l4Dram = mod.calcRoofline('l4', 'qwen3-8b-bf16', 'dram-pcie', 16384, 6);
assert(l4Dram.effGBps === 24, `L4 PCIe Gen4 cap: expected 24 GB/s, got ${l4Dram.effGBps}`);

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
const loopMcp = p3.simulateAgentLoop({ mcpDrift: true, ap15EffortToggle: false, compaction: 'append-only' });
const loopRolling = p3.simulateAgentLoop({ mcpDrift: false, ap15EffortToggle: false, compaction: 'rolling-window' });
const loopCompact = p3.simulateAgentLoop({ mcpDrift: false, ap15EffortToggle: false, compaction: 'checkpoint-compact' });
assert(loopMcp.totalCostUsd > loopClean.totalCostUsd, 'AgentLoop: MCP drift must cost more than clean append-only');
assert(loopRolling.totalCostUsd > loopCompact.totalCostUsd, 'AgentLoop: rolling-window must cost more than checkpoint-compact');
assert(loopCompact.effectiveHitPct > loopRolling.effectiveHitPct, 'AgentLoop: checkpoint-compact must have higher hit rate than rolling-window');

const roi125 = p3.calcHonestRoi({ inputTokens: 8000, outputTokens: 1000, hitRatePct: 90, priceInPer1M: 3, priceOutPer1M: 15, writeMult: 1.25, readMult: 0.1, readsPerWrite: 10, monthlyReqsK: 500 });
const roiChurn = p3.calcHonestRoi({ inputTokens: 8000, outputTokens: 1000, hitRatePct: 90, priceInPer1M: 3, priceOutPer1M: 15, writeMult: 2.0, readMult: 0.1, readsPerWrite: 1, monthlyReqsK: 500 });
assert(roi125.nMinReads === 1, `ROI 1.25x/0.1x: expected nMinReads=1, got ${roi125.nMinReads}`);
assert(roiChurn.nMinReads === 2, `ROI 2.0x/0.1x: expected nMinReads=2, got ${roiChurn.nMinReads}`);
assert(roiChurn.writeChurnLoss && roiChurn.totalSavingsPct < 0, `ROI Short-Churn Trap: expected negative savings, got ${roiChurn.totalSavingsPct.toFixed(1)}%`);

const clinic = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'data', 'clinic-demo.json'), 'utf8'));
const c0 = p3.analyzeClinicStep(clinic.steps[0]);
const c5 = p3.analyzeClinicStep(clinic.steps[5]);
assert(c0.firstDiffKey === 'instructions' && c0.matchPct < 20, `Clinic Step 0: expected instructions divergence <20%, got ${c0.firstDiffKey} (${c0.matchPct}%)`);
assert(c5.firstDiffKey === 'input' && c5.matchPct > 75, `Clinic Step 5: expected input divergence >75%, got ${c5.firstDiffKey} (${c5.matchPct}%)`);

if (errors.length > 0) {
  console.error('\nSimulator invariant check FAILED:');
  for (const e of errors) console.error('  -', e);
  process.exit(1);
}

console.log(
  `OK: simulator checks passed (Roofline Ex1=${ex1.recomputeMs.toFixed(0)}ms vs ${ex1.restoreMs.toFixed(0)}ms; Hot-Tenant p99: pure=${hotPure.p99}ms vs queue=${hotQueue.p99}ms; AgentLoop: clean=$${loopClean.totalCostUsd.toFixed(3)} vs rolling=$${loopRolling.totalCostUsd.toFixed(3)} vs compact=$${loopCompact.totalCostUsd.toFixed(3)}; ROI churn=${roiChurn.totalSavingsPct.toFixed(1)}%; Clinic: ${c0.matchPct}% -> ${c5.matchPct}%).`,
);
