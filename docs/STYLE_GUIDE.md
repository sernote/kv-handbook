# Editorial Style Guide & Terminology Glossary

This guide governs all English and Russian prose in **The Prefix & KV Caching Handbook**. Every Russian chapter and UI string must pass both **`ru-text`** (clean typography, info-style, zero bureaucratic stop-words) and **`humanizer-ru`** (natural human rhythm, zero AI clichés, active verbs, strict Fact-Lock).

---

## 1. Author Voice Passport (Sergei Notevskii)

Calibrated directly from the author's engineering essays:
- **Direct and calm.** No hype, no dramatic adjectives («боевой», «брутально», «взлетает», «тихий убийца», «не просто X, а Y»).
- **Concrete first, theory second.** Open with a real symptom, measurement, or scenario; explain the mechanism plainly; state the boundary where it stops paying off.
- **Natural rhythm (burstiness).** Alternate short, direct statements with longer explanatory sentences. Prefer active verbs over verbal nouns. Keep em-dashes (`—`) sparse — use periods, colons, commas, or parentheses where natural.
- **Strict Fact-Lock.** Never invent numbers, anecdotes, or benchmarks. Cite only verified measurements and primary documentation.
- **Zero internal working labels.** Never expose `Фаза 0`, `Золотой срез`, `H1`, `H3`, `drafts/...`, `reports/...`, or `corrections.md` in reader-facing copy.

---

## 2. Russian Terminology Glossary

| Avoid (calque / translationese) | Use instead |
|---|---|
| имплицитный / эксплицитный кэш | **автоматическое (неявное) и явное кэширование** (`implicit` / `explicit` в скобках при первом упоминании) |
| плоскость в скоупе | **с каким слоем кэша вы работаете / в рамках задачи** |
| инклюзивный / аддитивный счётчик | **входит в `input_tokens` (inclusive) / считается отдельно сверх `input_tokens` (additive)** |
| мутация токена / мутировать tools | **изменение токена / менять список инструментов на лету** |
| тир / тиринг памяти | **уровень хранения / многоуровневое хранение** |
| фальсифицируемые проверки | **проверяемые тесты / критерий, по которому гипотеза может упасть** |
| непрозрачный handle | **серверный идентификатор сессии (`previous_response_id`)** |
| резидентность данных | **требования к региону хранения данных (`data residency`)** |
| ко-дизайн | **совместное проектирование / связка модели и хранилища (`co-design`)** |
| пермалинк | **отдельная страница** |

Standard engineering terms kept intact in Russian prose: `KV-кэш`, `prefix cache`, `TTFT`, `prefill`, `decode`, `hit rate`, `round-robin`, `sticky sessions`, `system prompt`, `tools`, `compaction`, `offload` (или «выгрузка KV»).
