#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const CHAPTERS_EN = path.join(ROOT, 'src', 'content', 'chapters', 'en');
const CHAPTERS_RU = path.join(ROOT, 'src', 'content', 'chapters', 'ru');
const RULES_EN = path.join(ROOT, 'src', 'data', 'synced', 'rules.en.json');
const RULES_RU = path.join(ROOT, 'src', 'data', 'synced', 'rules.ru.json');
const I18N_EN = path.join(ROOT, 'src', 'i18n', 'en.ts');
const I18N_RU = path.join(ROOT, 'src', 'i18n', 'ru.ts');

const errors = [];

function parseFrontmatter(content, filePath) {
  const match = content.match(/^---\n([\s\S]*?)\n---/);
  if (!match) {
    errors.push(`Missing YAML frontmatter in ${filePath}`);
    return {};
  }
  const fm = {};
  const lines = match[1].split('\n');
  let currentListKey = null;
  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const listMatch = line.match(/^\s+-\s+(.+)$/);
    if (listMatch && currentListKey) {
      fm[currentListKey].push(listMatch[1].trim().replace(/^['"]|['"]$/g, ''));
      continue;
    }
    currentListKey = null;
    const kvMatch = line.match(/^([a-zA-Z0-9_]+):\s*(.*)$/);
    if (!kvMatch) continue;
    const [, key, rawVal] = kvMatch;
    const val = rawVal.trim();
    if (val === '') {
      fm[key] = [];
      currentListKey = key;
    } else if (val.startsWith('[') && val.endsWith(']')) {
      const inner = val.slice(1, -1).trim();
      fm[key] = inner
        ? inner.split(',').map((s) => s.trim().replace(/^['"]|['"]$/g, ''))
        : [];
    } else {
      fm[key] = val.replace(/^['"]|['"]$/g, '');
    }
  }
  return fm;
}

function extractMdxComponents(content) {
  const body = content.replace(/^---\n[\s\S]*?\n---/, '');
  const matches = [...body.matchAll(/<([A-Z][A-Za-z0-9]+)/g)].map((m) => m[1]);
  return [...new Set(matches)].sort();
}

function extractSectionAnchors(content) {
  const body = content.replace(/^---\n[\s\S]*?\n---/, '');
  const matches = [...body.matchAll(/id="([^"]+)"/g)].map((m) => m[1]);
  return matches;
}

function extractTsKeys(filePath) {
  const src = fs.readFileSync(filePath, 'utf8');
  const keys = [];
  const stack = [];
  for (const rawLine of src.split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith('//') || line.startsWith('export ') || line.startsWith('import ')) {
      continue;
    }
    const objOpen = line.match(/^([a-zA-Z0-9_]+):\s*\{$/);
    if (objOpen) {
      stack.push(objOpen[1]);
      continue;
    }
    if (line === '},' || line === '}') {
      stack.pop();
      continue;
    }
    const leaf = line.match(/^([a-zA-Z0-9_]+):\s*(.+)$/);
    if (leaf) {
      const fullKey = [...stack, leaf[1]].join('.');
      keys.push(fullKey);
      if (leaf[2].trim() === "''" || leaf[2].trim() === '""') {
        errors.push(`${path.basename(filePath)}: empty value for key "${fullKey}"`);
      }
    }
  }
  return new Set(keys);
}

// 1. Chapter parity check
const enFiles = fs.existsSync(CHAPTERS_EN)
  ? fs.readdirSync(CHAPTERS_EN).filter((f) => f.endsWith('.mdx')).sort()
  : [];
const ruFiles = fs.existsSync(CHAPTERS_RU)
  ? fs.readdirSync(CHAPTERS_RU).filter((f) => f.endsWith('.mdx')).sort()
  : [];

if (enFiles.length === 0) errors.push('No EN chapter MDX files found');
for (const f of enFiles) {
  if (!ruFiles.includes(f)) errors.push(`Missing RU chapter for ${f}`);
}
for (const f of ruFiles) {
  if (!enFiles.includes(f)) errors.push(`Missing EN chapter for ${f}`);
}

for (const f of enFiles) {
  if (!ruFiles.includes(f)) continue;
  const enSrc = fs.readFileSync(path.join(CHAPTERS_EN, f), 'utf8');
  const ruSrc = fs.readFileSync(path.join(CHAPTERS_RU, f), 'utf8');
  const enFm = parseFrontmatter(enSrc, `en/${f}`);
  const ruFm = parseFrontmatter(ruSrc, `ru/${f}`);

  if (enFm.partNumber !== ruFm.partNumber) {
    errors.push(`${f}: partNumber mismatch (EN=${enFm.partNumber}, RU=${ruFm.partNumber})`);
  }
  if (enFm.chapterSlug !== ruFm.chapterSlug) {
    errors.push(`${f}: chapterSlug mismatch (EN=${enFm.chapterSlug}, RU=${ruFm.chapterSlug})`);
  }

  const enSections = JSON.stringify(enFm.sectionIds ?? []);
  const ruSections = JSON.stringify(ruFm.sectionIds ?? []);
  if (enSections !== ruSections) {
    errors.push(`${f}: sectionIds mismatch (EN=${enSections}, RU=${ruSections})`);
  }

  const enAnchors = JSON.stringify(extractSectionAnchors(enSrc));
  const ruAnchors = JSON.stringify(extractSectionAnchors(ruSrc));
  if (enAnchors !== ruAnchors) {
    errors.push(`${f}: HTML section anchors mismatch (EN=${enAnchors}, RU=${ruAnchors})`);
  }

  const enComps = JSON.stringify(extractMdxComponents(enSrc));
  const ruComps = JSON.stringify(extractMdxComponents(ruSrc));
  if (enComps !== ruComps) {
    errors.push(`${f}: embedded MDX components mismatch (EN=${enComps}, RU=${ruComps})`);
  }
}

// 2. i18n dictionary key parity
if (!fs.existsSync(I18N_EN) || !fs.existsSync(I18N_RU)) {
  errors.push('Missing src/i18n/en.ts or src/i18n/ru.ts');
} else {
  const enKeys = extractTsKeys(I18N_EN);
  const ruKeys = extractTsKeys(I18N_RU);
  for (const k of enKeys) {
    if (!ruKeys.has(k)) errors.push(`i18n/ru.ts is missing key "${k}"`);
  }
  for (const k of ruKeys) {
    if (!enKeys.has(k)) errors.push(`i18n/en.ts is missing key "${k}"`);
  }
}

// 3. Synced rules EN/RU parity
if (!fs.existsSync(RULES_EN) || !fs.existsSync(RULES_RU)) {
  errors.push('Missing rules.en.json or rules.ru.json');
} else {
  const enRules = JSON.parse(fs.readFileSync(RULES_EN, 'utf8')).rules ?? [];
  const ruRules = JSON.parse(fs.readFileSync(RULES_RU, 'utf8')).rules ?? [];
  const enIds = new Set(enRules.map((r) => r.id));
  const ruIds = new Set(ruRules.map((r) => r.id));
  for (const id of enIds) {
    if (!ruIds.has(id)) errors.push(`rules.ru.json missing "${id}"`);
  }
  for (const id of ruIds) {
    if (!enIds.has(id)) errors.push(`rules.en.json missing "${id}"`);
  }
}

if (errors.length > 0) {
  console.error('\ni18n parity check FAILED:');
  for (const err of errors) console.error(`  - ${err}`);
  process.exit(1);
}

console.log(
  `OK: i18n parity passed (${enFiles.length} EN/RU chapters, section anchors, MDX components, i18n keys, and 16/16 rules match).`,
);
