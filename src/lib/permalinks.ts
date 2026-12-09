import type { Locale } from '@/i18n';
import rulesEn from '@/data/synced/rules.en.json';
import rulesRu from '@/data/synced/rules.ru.json';

export interface PermalinkEntry {
  id: string;
  targetPath: string;
  ogImage: string;
  title: string;
  description: string;
}

export const SIMULATOR_PERMALINKS: Record<
  string,
  { chapterSlug: string; anchor: string; titleEn: string; titleRu: string; descEn: string; descRu: string }
> = {
  hash: {
    chapterSlug: '02-engine-kv',
    anchor: 'sim-hash',
    titleEn: 'KV Block Hash Chain Simulator',
    titleRu: 'Симулятор цепочки хэшей KV-блоков',
    descEn: 'Interactive block-hash simulator showing how AP-1, AP-2, AP-3, and cache_salt affect vLLM prefix reuse.',
    descRu: 'Интерактивный симулятор блочных хэшей vLLM: влияние AP-1, AP-2, AP-3 и cache_salt на попадания в кэш.',
  },
  roofline: {
    chapterSlug: '03-memory-hierarchy-mflashkv',
    anchor: 'sim-roofline',
    titleEn: 'Offload vs Recompute Roofline Simulator',
    titleRu: 'Симулятор Roofline: выгрузка KV против пересчёта',
    descEn: 'Compare GPU prefill recompute latency against DRAM, NVMe, and object-store KV restore times.',
    descRu: 'Сравнение времени пересчёта prefill на GPU со временем восстановления KV из DRAM, NVMe и S3.',
  },
  routing: {
    chapterSlug: '04-distributed-routing-dualpath',
    anchor: 'sim-routing',
    titleEn: 'Multi-Replica Routing & Eviction Simulator',
    titleRu: 'Симулятор роутинга и вытеснения на N репликах',
    descEn: 'Compare round-robin, sticky-session, pure prefix, and prefix+queue routing under hot-tenant and eviction-cliff workloads.',
    descRu: 'Сравнение round-robin, sticky-session, pure prefix и prefix+queue под горячим тенантом и вытеснением.',
  },
  providers: {
    chapterSlug: '05-providers-wrappers',
    anchor: 'sim-providers',
    titleEn: 'Versioned Provider, Wrapper & Engine Matrix (20 Surfaces)',
    titleRu: 'Версионированная матрица провайдеров, шлюзов и движков (20)',
    descEn: 'Compare implicit/explicit prompt caching contracts across 20 managed providers, gateways, SDKs, and inference engines.',
    descRu: 'Сравнение контрактов кэширования у 20 провайдеров, шлюзов, SDK и инференс-движков.',
  },
  agent: {
    chapterSlug: '06-agents-mcp-compaction',
    anchor: 'sim-agent-loop',
    titleEn: '15-Turn Agent Loop & Compaction Cost Simulator',
    titleRu: 'Симулятор 15-шагового агентского цикла и compaction',
    descEn: 'Compare append-only, rolling-window, and checkpoint /compact trajectories with MCP tool drift and AP-15 effort toggles.',
    descRu: 'Сравнение append-only, скользящего окна и checkpoint /compact с учётом дрейфа MCP и смены effort (AP-15).',
  },
  roi: {
    chapterSlug: '07-security-economics-clinic',
    anchor: 'sim-roi',
    titleEn: 'Managed API Token ROI & Paid-Write Break-Even Calculator',
    titleRu: 'Калькулятор ROI токенов API и порога платной записи',
    descEn: 'Compute paid-write break-even reads, observed read share, output-token ceiling, and monthly API cost delta.',
    descRu: 'Расчёт точки окупаемости платной записи, наблюдаемой доли чтений, потолка экономии и эффекта в месяц.',
  },
  clinic: {
    chapterSlug: '07-security-economics-clinic',
    anchor: 'sim-clinic',
    titleEn: 'Wire-Payload Serialization Clinic (OpenAI Responses API)',
    titleRu: 'Клиника сериализации wire-payload (OpenAI Responses API)',
    descEn: 'Step-by-step repair of AP-1, AP-2, AP-4, and AP-9b across 6 OpenAI Responses API payload pairs.',
    descRu: 'Пошаговая починка AP-1, AP-2, AP-4 и AP-9b на 6 парах запросов OpenAI Responses API.',
  },
};

export const EXPERIMENT_PERMALINKS: Record<
  string,
  { chapterSlug: string; anchor: string; titleEn: string; titleRu: string; descEn: string; descRu: string }
> = {
  e1: {
    chapterSlug: '02-engine-kv',
    anchor: 'exp-e1',
    titleEn: 'Experiment E1: vLLM APC Block Sweep on NVIDIA L4',
    titleRu: 'Эксперимент E1: замер vLLM APC на NVIDIA L4',
    descEn: 'Live vLLM 0.35.0 L4 measurements: 16K cold 5,790.5 ms vs warm 96.9 ms p50 (59.8× speedup) and block-boundary drift.',
    descRu: 'Живые замеры vLLM 0.35.0 на L4: 16K холодный 5 790,5 мс против тёплого 96,9 мс p50 (59,8× ускорение).',
  },
  e6: {
    chapterSlug: '01-silicon-attention',
    anchor: 'exp-e6',
    titleEn: 'Experiment E6: FP8 KV Capacity & Qwen3.5 Hybrid 576-Token Block on L4',
    titleRu: 'Эксперимент E6: ёмкость FP8 KV и гибридный блок 576 токенов Qwen3.5 на L4',
    descEn: 'Live vLLM 0.35.0 L4 measurements: +69.2% FP8 KV capacity on Qwen3-8B and 576-token block cliff on Qwen3.5-4B.',
    descRu: 'Живые замеры vLLM 0.35.0 на L4: +69,2% ёмкости FP8 KV на Qwen3-8B и порог блока 576 токенов на Qwen3.5-4B.',
  },
};

export const PART_SLUGS: Record<string, string> = {
  '0': '00-map',
  '1': '01-silicon-attention',
  '2': '02-engine-kv',
  '3': '03-memory-hierarchy-mflashkv',
  '4': '04-distributed-routing-dualpath',
  '5': '05-providers-wrappers',
  '6': '06-agents-mcp-compaction',
  '7': '07-security-economics-clinic',
};

export function getApPermalinks(locale: Locale): PermalinkEntry[] {
  const rules = locale === 'ru' ? rulesRu.rules : rulesEn.rules;
  return rules.map((r) => {
    const code = r.id.slice(3).toLowerCase();
    return {
      id: code,
      targetPath: `/${locale}/chapters/07-security-economics-clinic/#${r.id.toLowerCase()}`,
      ogImage: `/og/${locale}/07-security-economics-clinic.png`,
      title: `${r.id} — ${r.summary}`,
      description: r.fix,
    };
  });
}

export function getSimPermalinks(locale: Locale): PermalinkEntry[] {
  const isRu = locale === 'ru';
  return Object.entries(SIMULATOR_PERMALINKS).map(([id, cfg]) => ({
    id,
    targetPath: `/${locale}/chapters/${cfg.chapterSlug}/#${cfg.anchor}`,
    ogImage: `/og/${locale}/${cfg.chapterSlug}.png`,
    title: isRu ? cfg.titleRu : cfg.titleEn,
    description: isRu ? cfg.descRu : cfg.descEn,
  }));
}

export function getExpPermalinks(locale: Locale): PermalinkEntry[] {
  const isRu = locale === 'ru';
  return Object.entries(EXPERIMENT_PERMALINKS).map(([id, cfg]) => ({
    id,
    targetPath: `/${locale}/chapters/${cfg.chapterSlug}/#${cfg.anchor}`,
    ogImage: `/og/${locale}/${cfg.chapterSlug}.png`,
    title: isRu ? cfg.titleRu : cfg.titleEn,
    description: isRu ? cfg.descRu : cfg.descEn,
  }));
}
