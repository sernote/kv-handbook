# Хэндбук по Prefix & KV-кэшированию

[English](./README.md) · **Русский**

[![Читать онлайн](https://img.shields.io/badge/%D0%A7%D0%B8%D1%82%D0%B0%D1%82%D1%8C-%D0%BE%D0%BD%D0%BB%D0%B0%D0%B9%D0%BD-0f766e?style=flat-square)](https://notevskii.tech/kv-handbook/ru/)
[![Deploy Handbook](https://github.com/sernote/kv-handbook/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/sernote/kv-handbook/actions/workflows/deploy-pages.yml)
[![License: MIT / CC BY 4.0](https://img.shields.io/badge/License-MIT_%2F_CC_BY_4.0-555555?style=flat-square)](#лицензия)

[![Хэндбук по Prefix & KV-кэшированию](./public/og/ru/home.png)](https://notevskii.tech/kv-handbook/ru/)

Интерактивный инженерный справочник по **Prefix & KV-кэшированию** в LLM: от 4 KiB страниц NVMe (`MFlashKV`), совместного проектирования внимания (`MLA`, `Mamba/SWA`) и движков инференса (`vLLM`, `SGLang`, `TensorRT-LLM`, `CacheBlend`, `LMCache`, `Mooncake`, `DualPath`) до managed-провайдеров, многошаговых MCP-агентов, безопасности (`PROMPTPEEK`, `KVGov`) и юнит-экономики.

- **8 частей** с формулами, схемами и **25 интерактивными иллюстрациями**
- **3 воспроизводимых GPU-бенчмарка** на **NVIDIA RTX PRO 6000 Blackwell (95 ГиБ)** (`vLLM 0.35.0`)
- **Быстрый поиск (`⌘K` / `Ctrl+K`)** по главам, разделам, симуляторам и правилам антипаттернов
- **Печать в светлой теме**: сохраняет текущие настройки симуляторов и раскрывает примечания на полях

---

## Содержание

| Часть | Глава | Ключевые интерактивы и бенчмарки |
|---|---|---|
| **0** | [Карта местности: 5 плоскостей кэширования и порог применимости](https://notevskii.tech/kv-handbook/ru/chapters/00-map/) | Разбор счёта, decode vs prefix vs response reuse, пять плоскостей кэша |
| **1** | [Кремний, внимание и связка модели с KV-кэшем](https://notevskii.tech/kv-handbook/ru/chapters/01-silicon-attention/) | Причинная маска, память MHA/GQA/MQA, **эксперимент E6** (`2,00×` ёмкость FP8 KV на `Qwen3-4B-2507`, подтверждённый порог **`832` токена** на `Qwen3.8-27B`) |
| **2** | [Внутри движка инференса: переиспользование KV на одном узле](https://notevskii.tech/kv-handbook/ru/chapters/02-engine-kv/) | **Симулятор цепочки хэшей и RadixAttention**, **эксперимент E1** (`238,1×` на 64K: `4 986,4 → 20,9 мс`), **эксперимент E7** (`vllm serve`, ITL p99 `−97%`), симуляция timestamp в Drylay |
| **3** | [Иерархия памяти и связка модели с хранилищем](https://notevskii.tech/kv-handbook/ru/chapters/03-memory-hierarchy-mflashkv/) | **Симулятор Roofline: выгрузка KV против пересчёта**, схема страниц NVMe `MFlashKV` (4 KiB) |
| **4** | [Распределённый инференс, PD-дизагрегация и роутинг](https://notevskii.tech/kv-handbook/ru/chapters/04-distributed-routing-dualpath/) | **Симулятор роутинга и вытеснения на N репликах**, симуляция session affinity в Drylay, схема `DualPath` |
| **5** | [Managed-провайдеры, шлюзы и ловушки обёрток](https://notevskii.tech/kv-handbook/ru/chapters/05-providers-wrappers/) | **Матрица 20 провайдеров, шлюзов и движков**, **инспектор JSON `usage`** |
| **6** | [Агентские циклы, инструменты, MCP и Context Engineering](https://notevskii.tech/kv-handbook/ru/chapters/06-agents-mcp-compaction/) | **Симулятор 15 ходов агента и compaction**, симуляция счёта API в Drylay, цена правки истории |
| **7** | [Безопасность, экономика CTO/CAIO и «Клиника кэша»](https://notevskii.tech/kv-handbook/ru/chapters/07-security-economics-clinic/) | **Калькулятор ROI**, **16 антипаттернов** (`AP-1`–`AP-15` и `AP-9b`), **«Клиника кэша» из 6 шагов**, самопроверка |

---

## Короткие ссылки для цитирования

У каждой части, симулятора, эксперимента и антипаттерна есть короткий постоянный адрес (английская версия доступна без префикса `/ru`):

| Тип | Шаблон | Примеры |
|---|---|---|
| Части | `/ru/p/<0-7>` | [`/ru/p/0`](https://notevskii.tech/kv-handbook/ru/p/0) · [`/ru/p/4`](https://notevskii.tech/kv-handbook/ru/p/4) · [`/p/6`](https://notevskii.tech/kv-handbook/p/6) |
| Симуляторы | `/ru/sim/<id>` | [`hash`](https://notevskii.tech/kv-handbook/ru/sim/hash) · [`roofline`](https://notevskii.tech/kv-handbook/ru/sim/roofline) · [`routing`](https://notevskii.tech/kv-handbook/ru/sim/routing) · [`providers`](https://notevskii.tech/kv-handbook/ru/sim/providers) · [`agent`](https://notevskii.tech/kv-handbook/ru/sim/agent) · [`roi`](https://notevskii.tech/kv-handbook/ru/sim/roi) · [`clinic`](https://notevskii.tech/kv-handbook/ru/sim/clinic) |
| Эксперименты | `/ru/exp/<id>` | [`/ru/exp/e1`](https://notevskii.tech/kv-handbook/ru/exp/e1) · [`/ru/exp/e6`](https://notevskii.tech/kv-handbook/ru/exp/e6) · [`/ru/exp/e7`](https://notevskii.tech/kv-handbook/ru/exp/e7) |
| Антипаттерны | `/ru/ap/<code>` | [`/ru/ap/1`](https://notevskii.tech/kv-handbook/ru/ap/1) · [`/ru/ap/9b`](https://notevskii.tech/kv-handbook/ru/ap/9b) · [`/ru/ap/15`](https://notevskii.tech/kv-handbook/ru/ap/15) |

---

## Воспроизводимые GPU-бенчмарки

Скрипты для **экспериментов E1, E6 и E7** лежат в [`notebooks/`](./notebooks/README.md), а сохранённые JSON-результаты — в `src/data/benchmarks/`:

- [`notebooks/e1_vllm_apc_block_sweep.py`](./notebooks/e1_vllm_apc_block_sweep.py) — перекрёстные 3 раунда vLLM APC (`block_size = 16 / 32 / 64`, `1K–64K`), тест хвоста, нелинейный дрейф 32K на `Qwen/Qwen3-4B-Instruct-2507` и контроль 64K на `Qwen/Qwen3-Coder-30B-A3B-Instruct`
- [`notebooks/e6_fp8_hybrid_kv.py`](./notebooks/e6_fp8_hybrid_kv.py) — точный прирост `2,00×` от FP8 KV (`util=0.90` + контроль `16 ГиБ` + проверка retrieval) на `Qwen/Qwen3-4B-Instruct-2507` и порог `832` токена на `Qwen/Qwen3.8-27B`
- [`notebooks/e7_streaming_itl_interference.py`](./notebooks/e7_streaming_itl_interference.py) — онлайн-стриминг `vllm serve`: TTFT и `p95/p99` ITL соседей при холодном и тёплом 32K prefill

Требования к GPU, зависимости и команды запуска описаны в [`notebooks/README.md`](./notebooks/README.md).

---

## Связанные проекты

- **[`sernote/audit-prompt-caching`](https://github.com/sernote/audit-prompt-caching)** — скилл и скрипты аудита префикс-кэша, из которых в репозиторий синхронизируются правила (`AP-1`–`AP-15` и `AP-9b`), контрольные суммы источников провайдеров и демо-запросы «Клиники кэша».
- **[Drylay](https://drylay.tech)** — движок системных симуляций для разборов очередей, привязки сессий и стоимости API в частях 2, 4, 6 и 7.

---

## Локальный запуск

Нужен **Node.js >= 20**.

```bash
npm install               # Установка Astro, MDX, React, Tailwind v4 и KaTeX
npm run dev               # Локальный сервер (http://localhost:4321/kv-handbook/ru/ и /en/)
BASE_PATH="" npm run dev  # Вариант без префикса (http://localhost:4321/ru/ и /en/)

npm run sync:check        # Проверка снимка правил, провайдеров и демо-данных
npm run check:i18n        # Паритет EN <-> RU по главам, якорям, виджетам, ключам и правилам
npm run check:simulators  # Проверка формул, очередей, биллинга и разбора usage
npm run generate:og       # Перегенерация двуязычных OG-обложек в public/og/
npm run build             # sync:check, check:i18n, check:simulators, tsc и сборка astro
npm run preview           # Локальный просмотр собранного dist/
```

### Синхронизация со скиллом

Без локальной копии скилла команда `npm run sync:check` проверяет зафиксированный снимок в `src/data/synced/`, `src/data/providers.json` и `src/data/clinic-demo.json`. Чтобы подтянуть свежие данные из локального клона [`audit-prompt-caching`](https://github.com/sernote/audit-prompt-caching):

```bash
SKILL_SOURCE_DIR=/path/to/audit-prompt-caching npm run sync:skill
```

### Деплой

Сайт собирается в статику (`dist/`) и автоматически публикуется на **GitHub Pages** при каждом пуше в `main` через [`.github/workflows/deploy-pages.yml`](./.github/workflows/deploy-pages.yml) (`SITE_URL=https://notevskii.tech`, `BASE_PATH=/kv-handbook`). Pull request проходят те же проверки через [`.github/workflows/ci.yml`](./.github/workflows/ci.yml).

---

## Участие

Нашли устаревший тариф провайдера, изменённый флаг vLLM/SGLang/TensorRT-LLM, ошибку в формуле или неточность перевода? Загляните в [`CONTRIBUTING.md`](./CONTRIBUTING.md) или откройте issue по шаблону.

Библиография собрана в [`docs/SOURCES.md`](./docs/SOURCES.md), правила стиля и глоссарий — в [`docs/STYLE_GUIDE.md`](./docs/STYLE_GUIDE.md).

---

## Цитирование

```bibtex
@misc{notevskii2026kvhandbook,
  author       = {Notevskii, Sergei},
  title        = {The Prefix \& KV Caching Handbook},
  year         = {2026},
  howpublished = {\url{https://notevskii.tech/kv-handbook/en/}},
  note         = {Source code and benchmarks: https://github.com/sernote/kv-handbook}
}
```

---

## Лицензия

- **Исходный код, симуляторы, скрипты сборки и бенчмарки:** [MIT License](./LICENSE) (c) 2026 Sergei Notevskii.
- **Текст книги, схемы и иллюстрации:** [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) (при использовании указывайте авторство).
