#!/usr/bin/env node
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const args = process.argv.slice(2);
const checkOnly = args.includes('--check');

function getArgValue(flag, fallback) {
  const idx = args.indexOf(flag);
  if (idx !== -1 && args[idx + 1]) return args[idx + 1];
  return fallback;
}

const SKILL_DIR = getArgValue(
  '--skill-dir',
  process.env.SKILL_SOURCE_DIR || '/Users/notevskii/.agents/skills/audit-prompt-caching',
);
const DEMO_DIR = getArgValue(
  '--demo-dir',
  process.env.DEMO_SOURCE_DIR || '/Users/notevskii/develop/audit-prompt/stream-demo',
);

const SYNCED_DIR = path.join(ROOT, 'src', 'data', 'synced');
const RULES_EN_PATH = path.join(SYNCED_DIR, 'rules.en.json');
const RULES_RU_PATH = path.join(SYNCED_DIR, 'rules.ru.json');
const MANIFEST_PATH = path.join(SYNCED_DIR, 'manifest.json');
const PROVIDERS_PATH = path.join(ROOT, 'src', 'data', 'providers.json');
const CLINIC_DEMO_PATH = path.join(ROOT, 'src', 'data', 'clinic-demo.json');

const REQUIRED_RULE_FIELDS = [
  'id',
  'category',
  'default_severity',
  'summary',
  'search',
  'fix',
  'avoid',
  'validation',
];

function sha256File(filePath) {
  const buf = fs.readFileSync(filePath);
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function writeJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2) + '\n', 'utf8');
}

function validateRules(rulesDoc, label) {
  if (rulesDoc.schema_version !== 1 || !Array.isArray(rulesDoc.rules)) {
    throw new Error(`${label}: expected schema_version === 1 and rules[] array`);
  }
  const seen = new Set();
  for (const rule of rulesDoc.rules) {
    for (const field of REQUIRED_RULE_FIELDS) {
      if (typeof rule[field] !== 'string' || rule[field].trim().length === 0) {
        throw new Error(`${label}: rule ${rule.id ?? '<unknown>'} missing non-empty field "${field}"`);
      }
    }
    if (seen.has(rule.id)) {
      throw new Error(`${label}: duplicate rule id "${rule.id}"`);
    }
    seen.add(rule.id);
  }
  return seen;
}

const errors = [];

// Tier 1: Direct deterministic JSON import of rules.json
const skillRulesPath = path.join(SKILL_DIR, 'references', 'rules.json');
if (!fs.existsSync(skillRulesPath)) {
  console.error(`ERROR: Skill rules.json not found at ${skillRulesPath}`);
  process.exit(1);
}

const skillRules = readJson(skillRulesPath);
const enIds = validateRules(skillRules, 'skill references/rules.json');

if (!fs.existsSync(RULES_RU_PATH)) {
  errors.push(`Missing RU rules overlay at ${RULES_RU_PATH}`);
} else {
  const ruRules = readJson(RULES_RU_PATH);
  const ruIds = validateRules(ruRules, 'rules.ru.json');
  for (const id of enIds) {
    if (!ruIds.has(id)) errors.push(`rules.ru.json is missing rule ID "${id}"`);
  }
  for (const id of ruIds) {
    if (!enIds.has(id)) errors.push(`rules.ru.json has extra rule ID "${id}" not in skill`);
  }
}

if (checkOnly) {
  if (!fs.existsSync(RULES_EN_PATH)) {
    errors.push(`Missing synced ${RULES_EN_PATH} — run "npm run sync:skill"`);
  } else {
    const currentEn = readJson(RULES_EN_PATH);
    if (JSON.stringify(currentEn) !== JSON.stringify(skillRules)) {
      errors.push('rules.en.json drifted from skill references/rules.json — run "npm run sync:skill"');
    }
  }
} else {
  writeJson(RULES_EN_PATH, skillRules);
}

// Tier 2: SHA-256 provenance tracking for providers.json (never regex-scrapes Markdown)
const providersDoc = readJson(PROVIDERS_PATH);
if (!Array.isArray(providersDoc.providers)) {
  throw new Error('providers.json must contain a providers[] array');
}

const fileHashes = {
  'references/rules.json': sha256File(skillRulesPath),
};

for (const provider of providersDoc.providers) {
  const refPath = path.join(SKILL_DIR, provider.source_ref);
  if (!fs.existsSync(refPath)) {
    errors.push(`Provider "${provider.id}": source_ref not found at ${refPath}`);
    continue;
  }
  const actualHash = sha256File(refPath);
  fileHashes[provider.source_ref] = actualHash;

  if (checkOnly) {
    if (!provider.source_sha256) {
      errors.push(`Provider "${provider.id}": empty source_sha256 — run "npm run sync:skill"`);
    } else if (provider.source_sha256 !== actualHash) {
      errors.push(
        `Provider "${provider.id}": ${provider.source_ref} changed since last sync (expected ${provider.source_sha256.slice(0, 12)}, got ${actualHash.slice(0, 12)}) — review providers.json and re-sync`,
      );
    }
  } else {
    provider.source_sha256 = actualHash;
  }
}

if (!checkOnly) {
  writeJson(PROVIDERS_PATH, providersDoc);
}

// Tier 3: Clinic demo import (read-only from stream-demo) + committed manifest
const DEMO_STEPS = [
  {
    step: 0,
    file: '00-bad',
    title_en: 'Baseline: Broken Prefix (0% reuse)',
    title_ru: 'Исходное состояние: сломанный префикс (0% reuse)',
  },
  {
    step: 1,
    file: '01-metadata-late',
    title_en: 'Step 1: Move volatile metadata late (AP-1)',
    title_ru: 'Шаг 1: перенос волатильных метаданных в конец (AP-1)',
  },
  {
    step: 2,
    file: '02-tools-sorted',
    title_en: 'Step 2: Canonicalize tool ordering (AP-2)',
    title_ru: 'Шаг 2: каноническая сортировка инструментов (AP-2)',
  },
  {
    step: 3,
    file: '03-schema-clean',
    title_en: 'Step 3: Clean dynamic schema fields (AP-2)',
    title_ru: 'Шаг 3: очистка динамических полей JSON-схемы (AP-2)',
  },
  {
    step: 4,
    file: '04-stable-toolset',
    title_en: 'Step 4: Stabilize active toolset (AP-4)',
    title_ru: 'Шаг 4: стабилизация списка инструментов (AP-4)',
  },
  {
    step: 5,
    file: '05-final',
    title_en: 'Step 5: Verified stable prefix',
    title_ru: 'Шаг 5: подтверждённый стабильный префикс',
  },
];

if (!checkOnly) {
  if (fs.existsSync(DEMO_DIR)) {
    const steps = [];
    for (const meta of DEMO_STEPS) {
      const aPath = path.join(DEMO_DIR, `${meta.file}.json`);
      const bPath = path.join(DEMO_DIR, `${meta.file}-b.json`);
      if (!fs.existsSync(aPath) || !fs.existsSync(bPath)) {
        errors.push(`Missing stream-demo pair for ${meta.file} in ${DEMO_DIR}`);
        continue;
      }
      steps.push({
        ...meta,
        request_a: readJson(aPath),
        request_b: readJson(bPath),
      });
    }
    writeJson(CLINIC_DEMO_PATH, {
      schema_version: 1,
      source_dir: DEMO_DIR,
      steps,
    });
  } else {
    errors.push(`stream-demo directory not found at ${DEMO_DIR}`);
  }

  writeJson(MANIFEST_PATH, {
    schema_version: 1,
    skill_source: SKILL_DIR,
    synced_at: new Date().toISOString(),
    rules_count: skillRules.rules.length,
    providers_count: providersDoc.providers.length,
    clinic_steps_count: DEMO_STEPS.length,
    file_hashes: fileHashes,
  });
} else if (!fs.existsSync(MANIFEST_PATH)) {
  errors.push(`Missing ${MANIFEST_PATH} — run "npm run sync:skill"`);
}

if (errors.length > 0) {
  console.error('\nSkill sync check FAILED:');
  for (const err of errors) console.error(`  - ${err}`);
  process.exit(1);
}

console.log(
  checkOnly
    ? `OK: sync:check passed (${skillRules.rules.length} rules EN/RU, ${providersDoc.providers.length} providers SHA-256 verified).`
    : `OK: sync:skill completed (${skillRules.rules.length} rules, ${providersDoc.providers.length} providers, ${DEMO_STEPS.length} clinic demo steps).`,
);
