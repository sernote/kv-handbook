export type GpuId = 'l4' | 'h100' | 'b200';
export type ModelId =
  | 'qwen3-8b-bf16'
  | 'qwen3-8b-fp8'
  | 'qwen3-32b-bf16'
  | 'kimi-k31-pro'
  | 'qwen4-35b-a3b'
  | 'deepseek-v41-flash';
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
  attnDim?: number; // n_q * d_head when it differs from dModel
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
  { id: 'h100', label: '1× NVIDIA H100 SXM (per-GPU / DP-attn rank)', effTflops: 540, pcieMaxGBps: 48 },
  { id: 'b200', label: '1× NVIDIA B200 (per-GPU / DP-attn rank)', effTflops: 1240, pcieMaxGBps: 56 },
];

export const ROOFLINE_MODELS: ModelSpec[] = [
  { id: 'qwen3-8b-bf16', label: 'Qwen3-8B · GQA BF16 (144 KiB/tok)', kvKiBPerTok: 144, activeParamsB: 8, layers: 36, dModel: 4096 },
  { id: 'qwen3-8b-fp8', label: 'Qwen3-8B · GQA FP8 (72 KiB/tok)', kvKiBPerTok: 72, activeParamsB: 8, layers: 36, dModel: 4096 },
  { id: 'qwen3-32b-bf16', label: 'Qwen3-32B · GQA BF16 (256 KiB/tok)', kvKiBPerTok: 256, activeParamsB: 32, layers: 64, dModel: 5120, attnDim: 8192 },
  { id: 'kimi-k31-pro', label: 'Kimi-K3.1-Pro · Hybrid MLA+KDA BF16 (27 KiB/tok · 104B active · DP-attn rank)', kvKiBPerTok: 27, activeParamsB: 104, layers: 24, dModel: 7168 },
  { id: 'qwen4-35b-a3b', label: 'Qwen4-35B-A3B · Hybrid 3:1 BF16 (20 KiB/tok · 3B active)', kvKiBPerTok: 20, activeParamsB: 3, layers: 10, dModel: 2048 },
  { id: 'deepseek-v41-flash', label: 'DeepSeek-V4.1-Flash · CED+CSA2 FP4 (0.87 KiB/tok · 8B prefill active)', kvKiBPerTok: 890 / 1024, activeParamsB: 8, layers: 4, dModel: 5120 },
];

export const ROOFLINE_TIERS: TierSpec[] = [
  { id: 'dram-pcie', labelEn: 'Host CPU DRAM (PCIe Gen4/Gen5)', labelRu: 'CPU DRAM хоста (PCIe Gen4/Gen5)', baseGBps: 48, setupMs: 1.5, usesHostPcie: true },
  { id: 'nvme-dense', labelEn: 'Local NVMe SSD · Full-KV Read (12 GB/s)', labelRu: 'Локальный NVMe SSD · чтение полного KV (12 ГБ/с)', baseGBps: 12, setupMs: 3.0 },
  { id: 'rdma-400g', labelEn: 'Cluster RDMA 400G (38 GB/s)', labelRu: 'Кластерный RDMA 400G (38 ГБ/с)', baseGBps: 38, setupMs: 4.0 },
  { id: 'object-s3', labelEn: 'Object Store / S3 (2.5 GB/s)', labelRu: 'Объектное хранилище S3 (2,5 ГБ/с)', baseGBps: 2.5, setupMs: 25.0 },
];

export function effectiveTierGBps(tier: TierSpec, gpu: GpuSpec): number {
  // Any external KV transfer into a GPU is bounded by the GPU's host PCIe ceiling (e.g. 24 GB/s on L4 Gen4 x16)
  return Math.min(tier.baseGBps, gpu.pcieMaxGBps);
}

export function calcRecomputeMs(tokens: number, model: ModelSpec, gpu: GpuSpec): number {
  // First-order causal prefill FLOPs approximation: 2 * N_active * S (GEMM) + 2 * L * d_attn * S^2 (causal attention)
  const attnDim = model.attnDim ?? model.dModel;
  const gemmFlops = 2 * model.activeParamsB * 1e9 * tokens;
  const attnFlops = 2 * model.layers * attnDim * tokens * tokens;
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
// Simulator #3: Multi-Replica Routing & Eviction Cliff (Causal Event-Driven FIFO)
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

export interface RoutingOutcome {
  reqIdx: number;
  prefix: string;
  isHot: boolean;
  arrivalMs: number;
  chosenReplica: number;
  queueDepthAtArrival: number;
  startMs: number;
  prefillMs: number;
  ttftMs: number;
  isHit: boolean;
  evictedPrefix: string | null;
}

export interface RoutingReplicaFrame {
  id: number;
  inFlightPrefix: string | null;
  queuePrefixes: string[];
  lruPrefixes: string[];
  readyPrefixes: string[];
  evictedHere: string[];
}

export interface RoutingFrame {
  reqIdx: number;
  arrivalMs: number;
  reqPrefix: string;
  isHot: boolean;
  chosenReplica: number;
  isHitAtArrival: boolean;
  replicas: RoutingReplicaFrame[];
  runningHitRatePct: number;
  runningP99Ms: number;
  runningEvictions: number;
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
      const prefix = hashStr(`req-${i}`) % 2 === 0 ? 'sys-coding' : 'sys-support';
      requests.push({ session: `sess-${i}`, prefix, arrivalMs });
    } else if (workload === 'multi-turn') {
      // 19 concurrent dialogues (prime, coprime to 2/4/8 replicas) so round-robin doesn't accidentally act sticky,
      // while 4 replicas × 3 tight slots = 12 < 19 still genuinely hits Eviction Cliff
      const dlg = i % 19;
      requests.push({ session: `dlg-${dlg}`, prefix: `dlg-${dlg}`, arrivalMs });
    } else {
      const isHot = i % 10 < 7;
      const prefix = isHot ? 'hot-agent-prefix' : `other-${i % 6}`;
      requests.push({ session: isHot ? `user-${i % 8}` : `other-u-${i % 6}`, prefix, arrivalMs });
    }
  }

  // Causal per-replica state: worker LRU mutations only execute at true FIFO startMs <= currentTime
  const lru: { prefix: string; readyAtMs: number }[][] = Array.from({ length: replicas }, () => []);
  const queue: { reqIdx: number; arrivalMs: number; prefix: string }[][] = Array.from({ length: replicas }, () => []);
  const busyUntil: number[] = Array(replicas).fill(0);
  const inFlightPrefix: (string | null)[] = Array(replicas).fill(null);
  const stepEvictions: string[][] = Array.from({ length: replicas }, () => []);
  const stats: ReplicaStats[] = Array.from({ length: replicas }, (_, id) => ({
    id,
    hits: 0,
    total: 0,
    evictions: 0,
    peakQueue: 0,
    kvFillPct: 0,
  }));

  const ttfts: number[] = new Array(totalReqs).fill(0);
  const outcomes: RoutingOutcome[] = new Array(totalReqs);
  const frames: RoutingFrame[] = [];
  let totalHits = 0;
  let completedCount = 0;
  let maxCompletedTtft = 0;

  function advanceReplica(r: number, upToMs: number) {
    const q = queue[r];
    const cache = lru[r];
    if (busyUntil[r] <= upToMs) {
      inFlightPrefix[r] = null;
    }
    while (q.length > 0) {
      const next = q[0];
      const startMs = Math.max(busyUntil[r], next.arrivalMs);
      if (startMs > upToMs) break;
      q.shift();

      const hitIdx = cache.findIndex((e) => e.prefix === next.prefix && e.readyAtMs <= startMs);
      const isHit = hitIdx !== -1;
      const prefillMs = isHit ? 65 : 520;
      const prefillEndMs = startMs + prefillMs;
      const finishMs = prefillEndMs + 95;
      let evictedPrefix: string | null = null;

      if (isHit) {
        totalHits += 1;
        stats[r].hits += 1;
        const [entry] = cache.splice(hitIdx, 1);
        cache.push(entry); // preserve original readyAtMs
      } else {
        const existingIdx = cache.findIndex((e) => e.prefix === next.prefix);
        if (existingIdx !== -1) {
          cache[existingIdx].readyAtMs = Math.min(cache[existingIdx].readyAtMs, prefillEndMs);
          const [entry] = cache.splice(existingIdx, 1);
          cache.push(entry);
        } else {
          if (cache.length >= capSlots) {
            const evicted = cache.shift();
            stats[r].evictions += 1;
            if (evicted) {
              evictedPrefix = evicted.prefix;
              stepEvictions[r].push(evicted.prefix);
            }
          }
          cache.push({ prefix: next.prefix, readyAtMs: prefillEndMs });
        }
      }

      const ttft = prefillEndMs - next.arrivalMs;
      ttfts[next.reqIdx] = ttft;
      completedCount += 1;
      if (ttft > maxCompletedTtft) maxCompletedTtft = ttft;
      outcomes[next.reqIdx] = {
        reqIdx: next.reqIdx,
        prefix: next.prefix,
        isHot: next.prefix === 'hot-agent-prefix' || next.prefix === 'sys-coding',
        arrivalMs: next.arrivalMs,
        chosenReplica: r,
        queueDepthAtArrival: outcomes[next.reqIdx]?.queueDepthAtArrival ?? 0,
        startMs,
        prefillMs,
        ttftMs: ttft,
        isHit,
        evictedPrefix,
      };
      busyUntil[r] = finishMs;
      inFlightPrefix[r] = finishMs > upToMs ? next.prefix : null;
    }
  }

  for (let i = 0; i < requests.length; i++) {
    const req = requests[i];
    const t = req.arrivalMs;
    for (let r = 0; r < replicas; r++) {
      stepEvictions[r] = [];
      advanceReplica(r, t);
    }

    const hasReadyPrefix = (r: number, pref: string) =>
      lru[r].some((e) => e.prefix === pref && e.readyAtMs <= t);

    const estQueueWaitMs = (r: number) =>
      Math.max(0, busyUntil[r] - t) +
      queue[r].reduce((acc, job) => acc + (hasReadyPrefix(r, job.prefix) ? 160 : 615), 0);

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
        const score = estQueueWaitMs(r) + estPrefill;
        if (score < bestScore) {
          bestScore = score;
          chosen = r;
        }
      }
    }

    const isHitAtArrival = hasReadyPrefix(chosen, req.prefix);
    const queueDepthAtArrival = (busyUntil[chosen] > t ? 1 : 0) + queue[chosen].length;
    outcomes[i] = {
      reqIdx: i,
      prefix: req.prefix,
      isHot: req.prefix === 'hot-agent-prefix' || req.prefix === 'sys-coding',
      arrivalMs: t,
      chosenReplica: chosen,
      queueDepthAtArrival,
      startMs: t,
      prefillMs: isHitAtArrival ? 65 : 520,
      ttftMs: 0,
      isHit: isHitAtArrival,
      evictedPrefix: null,
    };

    queue[chosen].push({ reqIdx: i, arrivalMs: t, prefix: req.prefix });
    stats[chosen].total += 1;
    advanceReplica(chosen, t);

    const activeCount = (busyUntil[chosen] > t ? 1 : 0) + queue[chosen].length;
    stats[chosen].peakQueue = Math.max(stats[chosen].peakQueue, activeCount);

    const runningEvictions = stats.reduce((acc, s) => acc + s.evictions, 0);
    frames.push({
      reqIdx: i,
      arrivalMs: t,
      reqPrefix: req.prefix,
      isHot: req.prefix === 'hot-agent-prefix' || req.prefix === 'sys-coding',
      chosenReplica: chosen,
      isHitAtArrival,
      replicas: Array.from({ length: replicas }, (_, r) => ({
        id: r,
        inFlightPrefix: busyUntil[r] > t ? inFlightPrefix[r] : null,
        queuePrefixes: queue[r].map((qItem) => qItem.prefix),
        lruPrefixes: lru[r].map((e) => e.prefix),
        readyPrefixes: lru[r].filter((e) => e.readyAtMs <= t).map((e) => e.prefix),
        evictedHere: [...stepEvictions[r]],
      })),
      runningHitRatePct: completedCount > 0 ? Math.round((totalHits / completedCount) * 100) : 0,
      runningP99Ms: Math.round(maxCompletedTtft),
      runningEvictions,
    });
  }

  // Drain all remaining queued requests
  for (let r = 0; r < replicas; r++) {
    advanceReplica(r, Infinity);
    stats[r].kvFillPct = Math.round((lru[r].length / capSlots) * 100);
  }

  const sortedTtft = [...ttfts].sort((a, b) => a - b);
  const p50 = Math.round(sortedTtft[Math.floor(sortedTtft.length * 0.5)]);
  const p99 = Math.round(sortedTtft[sortedTtft.length - 1]); // nearest-rank p99 of 64 = max
  const hitRatePct = Math.round((totalHits / totalReqs) * 100);
  const totalEvictions = stats.reduce((acc, s) => acc + s.evictions, 0);
  const maxPeakQueue = Math.max(...stats.map((s) => s.peakQueue));

  let worstReqIdx = 0;
  for (let i = 1; i < ttfts.length; i++) {
    if (ttfts[i] > ttfts[worstReqIdx]) worstReqIdx = i;
  }
  const firstQueueReqIdx =
    frames.find((f) => f.replicas.some((r) => r.queuePrefixes.length >= 2))?.reqIdx ?? null;
  const firstEvictionReqIdx =
    frames.find((f) => f.replicas.some((r) => r.evictedHere.length > 0))?.reqIdx ?? null;

  return {
    stats,
    p50,
    p99,
    hitRatePct,
    totalEvictions,
    maxPeakQueue,
    totalReqs,
    capSlots,
    frames,
    outcomes,
    worstReqIdx,
    firstQueueReqIdx,
    firstEvictionReqIdx,
  };
}
