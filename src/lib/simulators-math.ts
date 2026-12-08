export type GpuId = 'l4' | 'h100' | 'b200';
export type ModelId = 'qwen3-8b-bf16' | 'qwen3-8b-fp8' | 'qwen3-32b-bf16' | 'deepseek-v3-mla';
export type TierId = 'dram-pcie' | 'nvme-dense' | 'rdma-400g' | 'object-s3';

export interface GpuSpec {
  id: GpuId;
  label: string;
  effTflops: number; // effective BF16 prefill TFLOPS (~55% MFU)
  pcieMaxGBps: number; // Gen4 x16 on L4 (24 GB/s), Gen5 x16 on H100 (48 GB/s), B200 (56 GB/s)
}

export interface ModelSpec {
  id: ModelId;
  label: string;
  kvKiBPerTok: number;
  activeParamsB: number;
  layers: number;
  dModel: number;
}

export interface TierSpec {
  id: TierId;
  labelEn: string;
  labelRu: string;
  baseGBps: number;
  setupMs: number;
  usesHostPcie?: boolean;
}

export const ROOFLINE_GPUS: GpuSpec[] = [
  { id: 'l4', label: '1× NVIDIA L4 (PCIe Gen4)', effTflops: 65, pcieMaxGBps: 24 },
  { id: 'h100', label: '1× NVIDIA H100 SXM (PCIe Gen5)', effTflops: 540, pcieMaxGBps: 48 },
  { id: 'b200', label: '1× NVIDIA B200 (PCIe Gen5)', effTflops: 1240, pcieMaxGBps: 56 },
];

export const ROOFLINE_MODELS: ModelSpec[] = [
  { id: 'qwen3-8b-bf16', label: 'Qwen3-8B · GQA BF16 (144 KiB/tok)', kvKiBPerTok: 144, activeParamsB: 8, layers: 36, dModel: 4096 },
  { id: 'qwen3-8b-fp8', label: 'Qwen3-8B · GQA FP8 (72 KiB/tok)', kvKiBPerTok: 72, activeParamsB: 8, layers: 36, dModel: 4096 },
  { id: 'qwen3-32b-bf16', label: 'Qwen3-32B · GQA BF16 (256 KiB/tok)', kvKiBPerTok: 256, activeParamsB: 32, layers: 64, dModel: 5120 },
  { id: 'deepseek-v3-mla', label: 'DeepSeek-V3 · MLA BF16 (68.6 KiB/tok)', kvKiBPerTok: 68.625, activeParamsB: 37, layers: 61, dModel: 7168 },
];

export const ROOFLINE_TIERS: TierSpec[] = [
  { id: 'dram-pcie', labelEn: 'Host CPU DRAM (PCIe Gen4/Gen5)', labelRu: 'CPU DRAM хоста (PCIe Gen4/Gen5)', baseGBps: 48, setupMs: 1.5, usesHostPcie: true },
  { id: 'nvme-dense', labelEn: 'Local NVMe SSD · Full-KV Read (12 GB/s)', labelRu: 'Локальный NVMe SSD · чтение полного KV (12 ГБ/с)', baseGBps: 12, setupMs: 3.0 },
  { id: 'rdma-400g', labelEn: 'Cluster RDMA 400G (38 GB/s)', labelRu: 'Кластерный RDMA 400G (38 ГБ/с)', baseGBps: 38, setupMs: 4.0 },
  { id: 'object-s3', labelEn: 'Object Store / S3 (2.5 GB/s)', labelRu: 'Объектное хранилище S3 (2,5 ГБ/с)', baseGBps: 2.5, setupMs: 25.0 },
];

export function effectiveTierGBps(tier: TierSpec, gpu: GpuSpec): number {
  return tier.usesHostPcie ? Math.min(tier.baseGBps, gpu.pcieMaxGBps) : tier.baseGBps;
}

export function calcRecomputeMs(tokens: number, model: ModelSpec, gpu: GpuSpec): number {
  // Exact causal prefill FLOPs: 2 * N_active * S (GEMM) + 2 * L * d_model * S^2 (causal attention)
  const gemmFlops = 2 * model.activeParamsB * 1e9 * tokens;
  const attnFlops = 2 * model.layers * model.dModel * tokens * tokens;
  const totalTflops = (gemmFlops + attnFlops) / 1e12;
  return (totalTflops / gpu.effTflops) * 1000.0;
}

export function calcRestoreMs(tokens: number, model: ModelSpec, tier: TierSpec, gpu: GpuSpec): number {
  const bytes = tokens * model.kvKiBPerTok * 1024;
  const gb = bytes / 1e9;
  const bw = effectiveTierGBps(tier, gpu);
  return tier.setupMs + (gb / bw) * 1000.0;
}

export function calcWriteMs(tokens: number, model: ModelSpec, tier: TierSpec, gpu: GpuSpec): number {
  const bytes = tokens * model.kvKiBPerTok * 1024;
  const gb = bytes / 1e9;
  const writeBw = effectiveTierGBps(tier, gpu) * 0.7;
  return tier.setupMs + (gb / writeBw) * 1000.0;
}

export function findCrossoverTokens(model: ModelSpec, tier: TierSpec, gpu: GpuSpec): number | null {
  const diff = (tok: number) => calcRecomputeMs(tok, model, gpu) - calcRestoreMs(tok, model, tier, gpu);
  if (diff(512) > 0) return 512;
  if (diff(131072) <= 0) return null;
  let lo = 512;
  let hi = 131072;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (diff(mid) > 0) hi = mid;
    else lo = mid;
  }
  return Math.round(hi);
}

export function calcRoofline(
  gpuId: GpuId,
  modelId: ModelId,
  tierId: TierId,
  prefixTokens: number,
  reuseCount: number,
) {
  const gpu = ROOFLINE_GPUS.find((g) => g.id === gpuId) ?? ROOFLINE_GPUS[1];
  const model = ROOFLINE_MODELS.find((m) => m.id === modelId) ?? ROOFLINE_MODELS[0];
  const tier = ROOFLINE_TIERS.find((t) => t.id === tierId) ?? ROOFLINE_TIERS[0];

  const recomputeMs = calcRecomputeMs(prefixTokens, model, gpu);
  const restoreMs = calcRestoreMs(prefixTokens, model, tier, gpu);
  const writeMs = calcWriteMs(prefixTokens, model, tier, gpu);
  const kvBytes = prefixTokens * model.kvKiBPerTok * 1024;
  const kvGiB = kvBytes / 1024 ** 3;
  const offloadWins = restoreMs < recomputeMs;
  const speedup = offloadWins ? recomputeMs / restoreMs : restoreMs / recomputeMs;
  const amortizedNetSavingsMs = reuseCount * (recomputeMs - restoreMs) - writeMs;
  const amortizedPaysOff = amortizedNetSavingsMs > 0;
  const crossoverTokens = findCrossoverTokens(model, tier, gpu);

  return {
    gpu,
    model,
    tier,
    effGBps: effectiveTierGBps(tier, gpu),
    recomputeMs,
    restoreMs,
    writeMs,
    kvGiB,
    offloadWins,
    speedup,
    amortizedNetSavingsMs,
    amortizedPaysOff,
    crossoverTokens,
  };
}

// ============================================================================
// Simulator #3: Multi-Replica Routing & Eviction Cliff (True FIFO + Ready Time)
// ============================================================================

export type PolicyId = 'round-robin' | 'sticky-session' | 'prefix-pure' | 'prefix-queue';
export type WorkloadId = 'shared-system' | 'multi-turn' | 'hot-tenant';
export type CapacityId = 'tight' | 'balanced' | 'generous';

export interface ReplicaStats {
  id: number;
  hits: number;
  total: number;
  evictions: number;
  peakQueue: number;
  kvFillPct: number;
}

export const ROUTING_SLO_MS = 1200;

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function runRoutingSim(
  policy: PolicyId,
  replicas: 2 | 4 | 8,
  workload: WorkloadId,
  capacity: CapacityId,
) {
  const capSlots = capacity === 'tight' ? 3 : capacity === 'balanced' ? 8 : 20;
  const totalReqs = 64;

  const requests: { session: string; prefix: string; arrivalMs: number }[] = [];
  for (let i = 0; i < totalReqs; i++) {
    const arrivalMs = i * 85;
    if (workload === 'shared-system') {
      const prefix = i % 2 === 0 ? 'sys-coding' : 'sys-support';
      requests.push({ session: `sess-${i}`, prefix, arrivalMs });
    } else if (workload === 'multi-turn') {
      // 20 concurrent dialogues so 4 replicas × 3 tight slots = 12 < 20 genuinely hits Eviction Cliff
      const dlg = i % 20;
      requests.push({ session: `dlg-${dlg}`, prefix: `dlg-${dlg}`, arrivalMs });
    } else {
      const isHot = i % 10 < 7;
      const prefix = isHot ? 'hot-agent-prefix' : `other-${i % 6}`;
      requests.push({ session: isHot ? `user-${i % 8}` : `other-u-${i % 6}`, prefix, arrivalMs });
    }
  }

  // Per-replica state: LRU entries only become readable after readyAtMs (prefill completion)
  const lru: { prefix: string; readyAtMs: number }[][] = Array.from({ length: replicas }, () => []);
  const busyUntil: number[] = Array(replicas).fill(0);
  const inFlightEnds: number[][] = Array.from({ length: replicas }, () => []);
  const stats: ReplicaStats[] = Array.from({ length: replicas }, (_, id) => ({
    id,
    hits: 0,
    total: 0,
    evictions: 0,
    peakQueue: 0,
    kvFillPct: 0,
  }));

  const ttfts: number[] = [];
  let totalHits = 0;

  for (let i = 0; i < requests.length; i++) {
    const req = requests[i];

    // Prune completed requests to get true FIFO active queue count
    for (let r = 0; r < replicas; r++) {
      inFlightEnds[r] = inFlightEnds[r].filter((endT) => endT > req.arrivalMs);
    }

    const queueMsAtArrival = busyUntil.map((t) => Math.max(0, t - req.arrivalMs));
    const hasReadyPrefix = (r: number, pref: string) =>
      lru[r].some((e) => e.prefix === pref && e.readyAtMs <= req.arrivalMs);

    let chosen = 0;
    if (policy === 'round-robin') {
      chosen = i % replicas;
    } else if (policy === 'sticky-session') {
      chosen = hashStr(req.session) % replicas;
    } else if (policy === 'prefix-pure') {
      const warmIdx = lru.findIndex((_, r) => hasReadyPrefix(r, req.prefix));
      chosen = warmIdx !== -1 ? warmIdx : hashStr(req.prefix) % replicas;
    } else {
      let bestScore = Infinity;
      for (let r = 0; r < replicas; r++) {
        const isWarm = hasReadyPrefix(r, req.prefix);
        const estPrefill = isWarm ? 65 : 520;
        const score = queueMsAtArrival[r] + estPrefill;
        if (score < bestScore) {
          bestScore = score;
          chosen = r;
        }
      }
    }

    const startMs = Math.max(busyUntil[chosen], req.arrivalMs);
    const cache = lru[chosen];
    const hitIdx = cache.findIndex((e) => e.prefix === req.prefix && e.readyAtMs <= startMs);
    const isHit = hitIdx !== -1;
    const prefillMs = isHit ? 65 : 520;
    const prefillEndMs = startMs + prefillMs;
    const finishMs = prefillEndMs + 95;

    if (isHit) {
      totalHits += 1;
      stats[chosen].hits += 1;
      const [entry] = cache.splice(hitIdx, 1);
      cache.push(entry);
    } else {
      // Remove any stale pending entry for the same prefix, or evict LRU if full
      const existingIdx = cache.findIndex((e) => e.prefix === req.prefix);
      if (existingIdx !== -1) {
        cache.splice(existingIdx, 1);
      } else if (cache.length >= capSlots) {
        cache.shift();
        stats[chosen].evictions += 1;
      }
      cache.push({ prefix: req.prefix, readyAtMs: prefillEndMs });
    }

    const ttft = prefillEndMs - req.arrivalMs;
    ttfts.push(ttft);

    busyUntil[chosen] = finishMs;
    inFlightEnds[chosen].push(finishMs);
    stats[chosen].total += 1;
    stats[chosen].peakQueue = Math.max(stats[chosen].peakQueue, inFlightEnds[chosen].length);
  }

  for (let r = 0; r < replicas; r++) {
    stats[r].kvFillPct = Math.round((lru[r].length / capSlots) * 100);
  }

  const sortedTtft = [...ttfts].sort((a, b) => a - b);
  const p50 = Math.round(sortedTtft[Math.floor(sortedTtft.length * 0.5)]);
  const p99 = Math.round(sortedTtft[sortedTtft.length - 1]); // nearest-rank p99 of 64 = max
  const hitRatePct = Math.round((totalHits / totalReqs) * 100);
  const totalEvictions = stats.reduce((acc, s) => acc + s.evictions, 0);
  const maxPeakQueue = Math.max(...stats.map((s) => s.peakQueue));

  return { stats, p50, p99, hitRatePct, totalEvictions, maxPeakQueue, totalReqs };
}
