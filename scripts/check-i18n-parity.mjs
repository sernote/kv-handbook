#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const CHAPTERS_EN = path.join(ROOT, 'src', 'content', 'chapters', 'en');
const CHAPTERS_RU = path.join(ROOT, 'src', 'content', 'chapters', 'ru');
const RULES_EN = path.join(ROOT, 'src', 'data', 'synced', 'rules.en.json');
const RULES_RU = path.join(ROOT, 'src', 'data', 'synced', 'rules.ru.json');
const PROVIDERS_JSON = path.join(ROOT, 'src', 'data', 'providers.json');
const GLOSSARY_JSON = path.join(ROOT, 'src', 'data', 'glossary.json');
const I18N_EN = path.join(ROOT, 'src', 'i18n', 'en.ts');
const I18N_RU = path.join(ROOT, 'src', 'i18n', 'ru.ts');

const errors = [];

function normalizeNewlines(src) {
  return src.replace(/\r\n/g, '\n');
}

function stripFrontmatterAndFences(content) {
  const normalized = normalizeNewlines(content);
  const body = normalized.replace(/^---\n[\s\S]*?\n---/, '');
  return body.replace(/^```[\s\S]*?^```/gm, '');
}

function parseFrontmatter(content, filePath) {
  const normalized = normalizeNewlines(content);
  const match = normalized.match(/^---\n([\s\S]*?)\n---/);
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
      try {
        fm[key] = JSON.parse(val);
      } catch {
        const inner = val.slice(1, -1).trim();
        fm[key] = inner ? inner.split(',').map((s) => s.trim().replace(/^['"]|['"]$/g, '')) : [];
      }
    } else {
      fm[key] = val.replace(/^['"]|['"]$/g, '');
    }
  }
  return fm;
}

function extractMdxComponents(content) {
  const body = stripFrontmatterAndFences(content);
  const matches = [...body.matchAll(/<([A-Z][A-Za-z0-9]+)/g)].map((m) => m[1]);
  return [...new Set(matches)].sort();
}

function countH2Headings(content) {
  const body = stripFrontmatterAndFences(content);
  const matches = body.match(/^##\s+.+$/gm);
  return matches ? matches.length : 0;
}

function extractTsKeys(filePath) {
  const src = fs.readFileSync(filePath, 'utf8');
  const sf = ts.createSourceFile(filePath, src, ts.ScriptTarget.Latest, true);
  const keys = [];

  function visitObject(objLit, prefix) {
    for (const prop of objLit.properties) {
      if (!ts.isPropertyAssignment(prop)) continue;
      const name = ts.isIdentifier(prop.name) || ts.isStringLiteral(prop.name) ? prop.name.text : null;
      if (!name) continue;
      const fullKey = prefix ? `${prefix}.${name}` : name;
      if (ts.isObjectLiteralExpression(prop.initializer)) {
        visitObject(prop.initializer, fullKey);
      } else {
        keys.push(fullKey);
        if (ts.isStringLiteral(prop.initializer) && prop.initializer.text.trim() === '') {
          errors.push(`${path.basename(filePath)}: empty value for key "${fullKey}"`);
        }
      }
    }
  }

  function walk(node) {
    if (ts.isVariableDeclaration(node) && node.initializer && ts.isObjectLiteralExpression(node.initializer)) {
      visitObject(node.initializer, '');
      return;
    }
    ts.forEachChild(node, walk);
  }

  walk(sf);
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

  if (enFm.locale !== 'en') errors.push(`en/${f}: expected locale="en", got "${enFm.locale}"`);
  if (ruFm.locale !== 'ru') errors.push(`ru/${f}: expected locale="ru", got "${ruFm.locale}"`);

  if (enFm.partNumber !== ruFm.partNumber) {
    errors.push(`${f}: partNumber mismatch (EN=${enFm.partNumber}, RU=${ruFm.partNumber})`);
  }
  if (enFm.chapterSlug !== ruFm.chapterSlug) {
    errors.push(`${f}: chapterSlug mismatch (EN=${enFm.chapterSlug}, RU=${ruFm.chapterSlug})`);
  }
  if (enFm.status !== ruFm.status) {
    errors.push(`${f}: status mismatch (EN=${enFm.status}, RU=${ruFm.status})`);
  }
  if (JSON.stringify(enFm.readingPaths ?? []) !== JSON.stringify(ruFm.readingPaths ?? [])) {
    errors.push(`${f}: readingPaths mismatch`);
  }
  if ((enFm.simulators?.length ?? 0) !== (ruFm.simulators?.length ?? 0)) {
    errors.push(`${f}: simulators count mismatch`);
  }
  if ((enFm.experiments?.length ?? 0) !== (ruFm.experiments?.length ?? 0)) {
    errors.push(`${f}: experiments count mismatch`);
  }

  const enSections = enFm.sectionIds ?? [];
  const ruSections = ruFm.sectionIds ?? [];
  if (JSON.stringify(enSections) !== JSON.stringify(ruSections)) {
    errors.push(`${f}: sectionIds mismatch (EN=${JSON.stringify(enSections)}, RU=${JSON.stringify(ruSections)})`);
  }

  const enH2Count = countH2Headings(enSrc);
  const ruH2Count = countH2Headings(ruSrc);
  if (enH2Count !== enSections.length) {
    errors.push(`en/${f}: has ${enH2Count} "##" headings but sectionIds has ${enSections.length} entries`);
  }
  if (ruH2Count !== ruSections.length) {
    errors.push(`ru/${f}: has ${ruH2Count} "##" headings but sectionIds has ${ruSections.length} entries`);
  }

  const enComps = JSON.stringify(extractMdxComponents(enSrc));
  const ruComps = JSON.stringify(extractMdxComponents(ruSrc));
  if (enComps !== ruComps) {
    errors.push(`${f}: embedded MDX components mismatch (EN=${enComps}, RU=${ruComps})`);
  }
}

// 2. i18n dictionary key parity (via TypeScript AST)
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
let rulesCount = 0;
if (!fs.existsSync(RULES_EN) || !fs.existsSync(RULES_RU)) {
  errors.push('Missing rules.en.json or rules.ru.json');
} else {
  const enRules = JSON.parse(fs.readFileSync(RULES_EN, 'utf8')).rules ?? [];
  const ruRules = JSON.parse(fs.readFileSync(RULES_RU, 'utf8')).rules ?? [];
  const enIds = new Set(enRules.map((r) => r.id));
  const ruIds = new Set(ruRules.map((r) => r.id));
  rulesCount = enIds.size;
  for (const id of enIds) {
    if (!ruIds.has(id)) errors.push(`rules.ru.json missing "${id}"`);
  }
  for (const id of ruIds) {
    if (!enIds.has(id)) errors.push(`rules.en.json missing "${id}"`);
  }
}

// 4. Providers EN/RU notes parity
if (fs.existsSync(PROVIDERS_JSON)) {
  const providers = JSON.parse(fs.readFileSync(PROVIDERS_JSON, 'utf8')).providers ?? [];
  for (const p of providers) {
    if (!p.notes_en?.trim() || !p.notes_ru?.trim()) {
      errors.push(`providers.json "${p.id}": missing notes_en or notes_ru`);
    }
  }
}

// 5. Glossary integrity & anchor parity
let glossaryCount = 0;
if (fs.existsSync(GLOSSARY_JSON)) {
  const glossary = JSON.parse(fs.readFileSync(GLOSSARY_JSON, 'utf8'));
  glossaryCount = glossary.length;
  const seenIds = new Set();
  const chapterMeta = new Map();
  for (const f of enFiles) {
    const slug = f.replace(/\.mdx$/, '');
    const enSrc = fs.readFileSync(path.join(CHAPTERS_EN, f), 'utf8');
    const ruSrc = fs.readFileSync(path.join(CHAPTERS_RU, f), 'utf8');
    const enFm = parseFrontmatter(enSrc, `en/${f}`);
    const ids = new Set(enFm.sectionIds ?? []);
    for (const m of enSrc.matchAll(/\bid=["']([^"']+)["']/g)) {
      if (new RegExp(`\\bid=["']${m[1]}["']`).test(ruSrc)) ids.add(m[1]);
    }
    chapterMeta.set(slug, ids);
  }
  for (const entry of glossary) {
    if (!entry.id || seenIds.has(entry.id)) {
      errors.push(`glossary.json: missing or duplicate id "${entry.id}"`);
    }
    seenIds.add(entry.id);
    for (const field of ['termEn', 'termRu', 'defEn', 'defRu']) {
      if (!entry[field]?.trim()) errors.push(`glossary.json "${entry.id}": missing ${field}`);
    }
    if (!Array.isArray(entry.patterns) || entry.patterns.length === 0) {
      errors.push(`glossary.json "${entry.id}": missing patterns`);
    } else {
      for (const p of entry.patterns) {
        try {
          new RegExp(p.regex, p.flags);
        } catch (e) {
          errors.push(`glossary.json "${entry.id}": invalid regex "${p.regex}": ${e.message}`);
        }
      }
    }
    if (Boolean(entry.chapterSlug) !== Boolean(entry.anchor)) {
      errors.push(`glossary.json "${entry.id}": chapterSlug and anchor must both be set or both omitted`);
    }
    if (entry.chapterSlug && entry.anchor) {
      const anchors = chapterMeta.get(entry.chapterSlug);
      if (!anchors) {
        errors.push(`glossary.json "${entry.id}": unknown chapterSlug "${entry.chapterSlug}"`);
      } else if (!anchors.has(entry.anchor)) {
        errors.push(`glossary.json "${entry.id}": anchor "${entry.anchor}" not found in ${entry.chapterSlug}`);
      }
      if (!entry.linkLabelEn?.trim() || !entry.linkLabelRu?.trim()) {
        errors.push(`glossary.json "${entry.id}": missing linkLabelEn or linkLabelRu`);
      }
    }
    if (entry.extUrl) {
      if (!entry.extUrl.startsWith('https://')) {
        errors.push(`glossary.json "${entry.id}": extUrl must start with https://`);
      }
      if (!entry.extLabelEn?.trim() || !entry.extLabelRu?.trim()) {
        errors.push(`glossary.json "${entry.id}": missing extLabelEn or extLabelRu`);
      }
    }
  }
}

if (errors.length > 0) {
  console.error('\ni18n parity check FAILED:');
  for (const err of errors) console.error(`  - ${err}`);
  process.exit(1);
}

console.log(
  `OK: i18n parity passed (${enFiles.length} EN/RU chapters, sectionIds === "##" headings, MDX components, TS i18n keys, providers, ${glossaryCount} glossary terms, and ${rulesCount}/${rulesCount} rules match).`,
);
