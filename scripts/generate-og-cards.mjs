#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CHAPTERS_DIR = path.join(ROOT, 'src', 'content', 'chapters');
const OUT_DIR = path.join(ROOT, 'public', 'og');

function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function wrapText(text, maxChars, maxLines) {
  const words = text.trim().split(/\s+/);
  const lines = [];
  let current = '';
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const next = current ? `${current} ${w}` : w;
    if (next.length <= maxChars) {
      current = next;
    } else {
      if (current) lines.push(current);
      if (lines.length === maxLines) {
        lines[maxLines - 1] = lines[maxLines - 1].replace(/[.,;:—–-]*$/, '') + '…';
        return lines;
      }
      current = w;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  return lines;
}

function parseFrontmatter(mdx) {
  const m = mdx.match(/^---\n([\s\S]*?)\n---/);
  if (!m) return {};
  const fm = {};
  for (const line of m[1].split('\n')) {
    const kv = line.match(/^([a-zA-Z0-9_]+):\s*(.+)$/);
    if (!kv) continue;
    const key = kv[1];
    let val = kv[2].trim();
    if (val.startsWith('"') && val.endsWith('"')) val = val.slice(1, -1);
    else if (/^\d+$/.test(val)) val = Number(val);
    fm[key] = val;
  }
  return fm;
}

function buildOgSvg({ locale, badge, title, subtitle, footerPath }) {
  const isRu = locale === 'ru';
  const siteTitle = isRu ? 'ХЭНДБУК ПО PREFIX & KV-КЭШИРОВАНИЮ' : 'THE PREFIX & KV CACHING HANDBOOK';
  const authorLine = isRu ? 'Сергей Нотевский · notevskii.tech' : 'Sergei Notevskii · notevskii.tech';
  const legendHit = isRu ? 'Попадание' : 'Hit';
  const legendWrite = isRu ? 'Запись' : 'Write';
  const legendDrift = isRu ? 'Дрейф' : 'Drift';
  const legendOffload = isRu ? 'Выгрузка' : 'Offload';

  const titleLines = wrapText(title, isRu ? 27 : 29, 3);
  const subtitleLines = wrapText(subtitle, isRu ? 52 : 56, 3);

  const titleStartY = titleLines.length === 1 ? 255 : titleLines.length === 2 ? 232 : 210;
  const titleLineHeight = 56;
  const subtitleStartY = titleStartY + titleLines.length * titleLineHeight + 26;
  const subtitleLineHeight = 32;

  const titleSvg = titleLines
    .map(
      (line, i) =>
        `<text x="68" y="${titleStartY + i * titleLineHeight}" font-family="Georgia, 'Times New Roman', serif" font-size="46" font-weight="700" fill="#18181b">${escapeXml(line)}</text>`,
    )
    .join('\n  ');

  const subtitleSvg = subtitleLines
    .map(
      (line, i) =>
        `<text x="68" y="${subtitleStartY + i * subtitleLineHeight}" font-family="'Helvetica Neue', Arial, sans-serif" font-size="22" font-weight="400" fill="#52525b">${escapeXml(line)}</text>`,
    )
    .join('\n  ');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <pattern id="grid" width="32" height="32" patternUnits="userSpaceOnUse">
      <path d="M 32 0 L 0 0 0 32" fill="none" stroke="#eceae4" stroke-width="1" />
    </pattern>
  </defs>

  <!-- Warm paper background -->
  <rect width="1200" height="630" fill="#faf9f6" />
  <rect width="1200" height="630" fill="url(#grid)" opacity="0.55" />
  <rect x="20" y="20" width="1160" height="590" rx="16" fill="#faf9f6" stroke="#e4e2dc" stroke-width="2" />

  <!-- Top bar -->
  <rect x="68" y="58" width="42" height="42" rx="8" fill="#ecfdf5" stroke="#047857" stroke-width="2" />
  <text x="89" y="85" text-anchor="middle" font-family="Menlo, Monaco, monospace" font-size="18" font-weight="700" fill="#047857">KV</text>
  <text x="126" y="85" font-family="Menlo, Monaco, monospace" font-size="15" font-weight="700" letter-spacing="1.2" fill="#3f3f46">${escapeXml(siteTitle)}</text>

  <!-- Right-top badge -->
  <rect x="920" y="61" width="212" height="36" rx="18" fill="#f4f3ef" stroke="#d6d3cb" stroke-width="1.5" />
  <text x="1026" y="84" text-anchor="middle" font-family="Menlo, Monaco, monospace" font-size="14" font-weight="700" fill="#18181b">${escapeXml(badge)}</text>

  <line x1="68" y1="122" x2="1132" y2="122" stroke="#e7e5e0" stroke-width="1.5" />

  <!-- Main editorial title & subtitle -->
  ${titleSvg}
  ${subtitleSvg}

  <!-- Right-side minimalist KV Block Hash Chain artwork (x=870..1132) -->
  <g transform="translate(876, 178)">
    <rect x="0" y="0" width="256" height="280" rx="14" fill="#f4f3ef" stroke="#e4e2dc" stroke-width="1.5" />
    <text x="20" y="32" font-family="Menlo, Monaco, monospace" font-size="12" font-weight="700" fill="#71717a">KV BLOCK HASH CHAIN</text>

    <!-- Block 0: Hit -->
    <rect x="20" y="52" width="216" height="42" rx="8" fill="#ecfdf5" stroke="#047857" stroke-width="1.8" />
    <text x="34" y="78" font-family="Menlo, Monaco, monospace" font-size="14" font-weight="700" fill="#047857">H0 · System + Tools</text>

    <line x1="128" y1="94" x2="128" y2="114" stroke="#a1a1aa" stroke-width="2" />

    <!-- Block 1: Hit -->
    <rect x="20" y="114" width="216" height="42" rx="8" fill="#ecfdf5" stroke="#047857" stroke-width="1.8" />
    <text x="34" y="140" font-family="Menlo, Monaco, monospace" font-size="14" font-weight="700" fill="#047857">H1 · Repo Context</text>

    <line x1="128" y1="156" x2="128" y2="176" stroke="#a1a1aa" stroke-width="2" />

    <!-- Block 2: Offload / Cobalt -->
    <rect x="20" y="176" width="216" height="42" rx="8" fill="#eff6ff" stroke="#1e40af" stroke-width="1.8" />
    <text x="34" y="202" font-family="Menlo, Monaco, monospace" font-size="14" font-weight="700" fill="#1e40af">H2 · History Prefix</text>

    <line x1="128" y1="218" x2="128" y2="232" stroke="#a1a1aa" stroke-width="2" />

    <!-- Block 3: Write / Amber -->
    <rect x="20" y="232" width="216" height="34" rx="8" fill="#fffbeb" stroke="#b45309" stroke-width="1.8" />
    <text x="34" y="254" font-family="Menlo, Monaco, monospace" font-size="13" font-weight="700" fill="#b45309">H3 · New Turn (1.25x)</text>
  </g>

  <!-- Bottom bar -->
  <line x1="68" y1="518" x2="1132" y2="518" stroke="#e7e5e0" stroke-width="1.5" />

  <text x="68" y="558" font-family="Menlo, Monaco, monospace" font-size="16" font-weight="600" fill="#18181b">${escapeXml(authorLine)}</text>

  <!-- Semantic color dots -->
  <circle cx="520" cy="552" r="5" fill="#047857" />
  <text x="532" y="558" font-family="Menlo, Monaco, monospace" font-size="13" fill="#52525b">${escapeXml(legendHit)}</text>
  <circle cx="628" cy="552" r="5" fill="#b45309" />
  <text x="640" y="558" font-family="Menlo, Monaco, monospace" font-size="13" fill="#52525b">${escapeXml(legendWrite)}</text>
  <circle cx="728" cy="552" r="5" fill="#b91c1c" />
  <text x="740" y="558" font-family="Menlo, Monaco, monospace" font-size="13" fill="#52525b">${escapeXml(legendDrift)}</text>
  <circle cx="822" cy="552" r="5" fill="#1e40af" />
  <text x="834" y="558" font-family="Menlo, Monaco, monospace" font-size="13" fill="#52525b">${escapeXml(legendOffload)}</text>

  <text x="1132" y="558" text-anchor="end" font-family="Menlo, Monaco, monospace" font-size="14" fill="#71717a">${escapeXml(footerPath)}</text>
</svg>`;
}

function renderPng(svg, outPath) {
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: 1200 },
    font: { loadSystemFonts: true },
  });
  const pngBuffer = resvg.render().asPng();
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, pngBuffer);
}

const cards = [
  {
    locale: 'en',
    slug: 'home',
    badge: 'INTERACTIVE · 2026',
    title: 'The Prefix & KV Caching Handbook',
    subtitle: 'From GPU KV-cache physics to multi-replica routing, 20 managed providers, agent harnesses, and honest ROI.',
    footerPath: '/en/',
  },
  {
    locale: 'ru',
    slug: 'home',
    badge: 'ИЗДАНИЕ 2026',
    title: 'Хэндбук по Prefix & KV-кэшированию',
    subtitle: 'От физики KV-кэша на GPU до роутинга кластеров, 20 провайдеров, агентских циклов и честного ROI.',
    footerPath: '/ru/',
  },
];

for (const locale of ['en', 'ru']) {
  const dir = path.join(CHAPTERS_DIR, locale);
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.mdx')).sort();
  for (const file of files) {
    const fm = parseFrontmatter(fs.readFileSync(path.join(dir, file), 'utf8'));
    cards.push({
      locale,
      slug: fm.chapterSlug,
      badge: locale === 'ru' ? `ЧАСТЬ ${fm.partNumber} · 2026` : `PART ${fm.partNumber} · 2026`,
      title: fm.title,
      subtitle: fm.subtitle,
      footerPath: locale === 'en' ? `/p/${fm.partNumber}/` : `/ru/p/${fm.partNumber}/`,
    });
  }
}

for (const c of cards) {
  const svg = buildOgSvg(c);
  const outPath = path.join(OUT_DIR, c.locale, `${c.slug}.png`);
  renderPng(svg, outPath);
}

console.log(`OK: generated ${cards.length} OG PNG cards (1200x630) in public/og/{en,ru}/`);
