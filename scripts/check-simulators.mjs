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

if (errors.length > 0) {
  console.error('\nSimulator invariant check FAILED:');
  for (const e of errors) console.error('  -', e);
  process.exit(1);
}

console.log(
  `OK: simulator checks passed (Roofline Ex1=${ex1.recomputeMs.toFixed(0)}ms vs ${ex1.restoreMs.toFixed(0)}ms; Hot-Tenant p99: pure=${hotPure.p99}ms vs queue=${hotQueue.p99}ms; Shared N=8 hit: sticky=${sharedSticky.hitRatePct}% vs prefix=${sharedPrefix.hitRatePct}%).`,
);
