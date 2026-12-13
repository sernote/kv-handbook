#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createJiti } from 'jiti';
import { Resvg } from '@resvg/resvg-js';

const root = fileURLToPath(new URL('../', import.meta.url));
const src = createJiti(import.meta.url, { jsx: { runtime: 'automatic' }, fsCache: false });
const { default: ChapterStamp } = await src.import('../src/components/editorial/ChapterStamp.tsx');
const { Plate, Token, layers } = await src.import('../src/components/editorial/CachePlate.tsx');
const { topic, partId } = await src.import('../src/lib/contents.ts');

const blue = '#274cfa';
const ink = '#151820';
const paper = '#fafaf7';
const mono = 'Menlo, Consolas, DejaVu Sans Mono, monospace';
const serif = 'Georgia, DejaVu Serif, serif';
const sans = 'Helvetica Neue, Arial, DejaVu Sans, sans-serif';
const logo = fs.readFileSync(path.join(root, 'public/favicon.svg'), 'utf8').replace(/<\/?svg[^>]*>/g, '');
const svg = (component, props = {}) => renderToStaticMarkup(createElement(component, props));
const escape = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

// A single question per link preview. The page metadata includes the full chapter title.
const questions = {
  ru: [
    ['Если 90% входа уже в кэше,', 'почему счёт снизился всего на 36%?'],
    ['Сколько памяти занимает один токен', 'и как GQA уменьшает этот объём?'],
    ['Почему правка токена #16 сохраняет', 'целый блок, а правка #15 — нет?'],
    ['Когда вернуть KV на GPU быстрее,', 'чем заново обработать запрос?'],
    ['Почему реплика с готовым префиксом', 'иногда отвечает последней?'],
    ['Как по полям usage понять, сколько', 'токенов пришло из кэша?'],
    ['Почему агент с короткой историей', 'может стоить дороже?'],
    ['Как найти первую разницу в запросах', 'и оценить экономию от кэша?'],
  ],
  en: [
    ['If 90% of input is cached,', 'why did the bill fall by only 36%?'],
    ['How much memory does one token use', 'and how does GQA reduce it?'],
    ['Why does editing token #16 preserve', 'a full block when editing #15 does not?'],
    ['When is it faster to restore KV to the GPU', 'than to compute it again?'],
    ['Why does a replica with a cached prefix', 'sometimes finish last?'],
    ['How can usage fields tell you how many', 'tokens came from cache?'],
    ['Why can an agent with a shorter history', 'cost more to run?'],
    ['How do you find the first mismatch', 'and measure the savings from caching?'],
  ],
};

function chapterArt(index) {
  const stamp = svg(ChapterStamp, { part: index })
    .replace('width="84" height="68"', 'width="396" height="315"')
    .replaceAll('currentColor', blue)
    .replaceAll('var(--stamp-paper)', paper)
    .replaceAll('var(--stamp-pale)', '#dbe2ff')
    .replaceAll('var(--stamp-shadow)', '#a8b9ff');
  return `<g transform="translate(749 155)">
    <path d="M0 0H396V315H0Z" fill="url(#grid)"/>
    <g stroke="#9aaad8" stroke-width="1.5">
      <path d="M-10 0H10M0 -10V10M386 0h20M396 -10V10M-10 315H10M0 305V325M386 315h20M396 305V325"/>
    </g>${stamp}</g>`;
}

// Resvg has no page stylesheet. Resolve the same tokens and plate geometry offline.
const css = fs.readFileSync(path.join(root, 'src/styles/cover.css'), 'utf8');
function coverArt() {
  const swatches = ['warm', 'compute'].map((name) => {
    const values = css.match(new RegExp('\\.plate\\.' + name + '\\s*\\{([^}]+)'))[1];
    return Object.fromEntries(
      Array.from(values.matchAll(/(--plate-[\w-]+):\s*(#[0-9a-f]+)/gi), (m) => [m[1], m[2]]),
    );
  });
  const draw = (markup, i) =>
    markup
      .replace(/var\((--plate-[\w-]+)\)/g, (_, key) => swatches[i][key])
      .replaceAll('cover-token', 'cover-token-' + i)
      .replace(/style="transform:translate\(([-.\d]+)px, ([-.\d]+)px\)"/g, 'transform="translate($1 $2)"');
  const defs = swatches.map((_, i) => draw(svg(Token), i)).join('');
  const plates = layers.map((_, block) => draw(svg(Plate, { block, scene: 0 }), block === 3 ? 1 : 0)).join('');
  return `<defs>
    <pattern id="cover-stripes" width="4" height="4" patternUnits="userSpaceOnUse">
      <path d="m-1 1 2-2M0 4 4 0M3 5l2-2" stroke="${paper}" stroke-width="1.4"/>
    </pattern>${defs}
  </defs>
  <g transform="translate(618 90) scale(1.055)" font-family="${mono}" fill="none">
    <g stroke="#acb7d9" stroke-width="1.1">
      <path d="M22 260 333 403M185 407 499 263M355 30l174 80M74 110 304 4" />
      <path d="M71 284 161 70M267 396 357 173M406 326 495 99" stroke-dasharray="4 4" />
      <path d="M48 273h10m-5-5v10m372-87h10m-5-5v10M118 90h10m-5-5v10m330 190h10m-5-5v10" />
    </g>
    <path d="m60 301 209 96 149-68-209-96Z" fill="${blue}" opacity=".075"/>
    ${plates}
  </g>`;
}

function card(locale, author, index) {
  const home = index === undefined;
  const ru = locale === 'ru';
  const parts = home
    ? ['Prefix & KV', 'Caching']
    : topic(locale, index).replace(/^The /, 'The ').split(/ (.*)/, 2);
  const tag = home
    ? ru
      ? 'ИНЖЕНЕРНЫЙ ХЭНДБУК'
      : 'ENGINEERING HANDBOOK'
    : (ru ? 'ЧАСТЬ ' : 'PART ') + partId(index) + '   /   PREFIX & KV CACHING';
  const subtitle = home
    ? ru
      ? ['Когда кэш ускоряет ответ модели', 'и сколько денег он экономит']
      : ['When caching speeds up a model', 'and how much money it saves']
    : questions[locale][index];
  const title = parts
    .map(
      (part, i) =>
        `<text x="59" y="${home ? 258 + i * 97 : 262 + i * 86}" font-family="${serif}" font-size="${home ? 95 : 76}" font-weight="700" letter-spacing="-2" fill="${ink}">${escape(part).replace('&amp;', `<tspan fill="${blue}" font-style="italic" font-weight="400">&amp;</tspan>`)}</text>`,
    )
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" fill="none">
    <defs><pattern id="grid" width="26.4" height="26.25" patternUnits="userSpaceOnUse">
      <path d="M0 26.25V0H26.4" stroke="#dfe4f6" stroke-width="2"/></pattern></defs>
    <rect width="1200" height="630" fill="${paper}"/>
    <g transform="translate(62 39)">${logo}</g>
    <text x="116" y="69" font-family="${sans}" font-weight="700" font-size="30" letter-spacing="-1" fill="${ink}">KV Handbook</text>
    <text x="1138" y="68" text-anchor="end" font-family="${mono}" font-size="21" letter-spacing="1.25" fill="#51596c">${locale.toUpperCase()}  /  2026</text>
    <path d="M64 139H104" stroke="${blue}" stroke-width="3"/>
    <text x="119" y="147" font-family="${mono}" font-weight="600" font-size="21" letter-spacing="1.1" fill="${blue}">${escape(tag)}</text>
    ${title}
    ${subtitle.map((line, i) => `<text x="64" y="${425 + i * 41}" font-family="${sans}" font-size="31" fill="#404655" letter-spacing="-.45">${escape(line)}</text>`).join('')}
    ${home ? coverArt() : chapterArt(index)}
    <path d="M64 532H1136" stroke="#bcc1d2" stroke-width="1.5"/>
    <text x="64" y="588" fill="${ink}" font-family="${sans}" font-weight="600" font-size="25">${escape(author)}</text>
    <text x="1136" y="587" font-family="${mono}" font-size="21" text-anchor="end" fill="#51596c">${home ? '/' + locale + '/' : (ru ? '/ru' : '') + '/p/' + index + '/'}</text>
  </svg>`;
}

let count = 0;
for (const locale of ['ru', 'en']) {
  const { site } = (await src.import('../src/i18n/' + locale + '.ts'))[locale];
  const chapters = path.join(root, 'src/content/chapters', locale);
  const out = path.join(root, 'public/og', locale);
  fs.mkdirSync(out, { recursive: true });
  function save(name, index) {
    const image = card(locale, site.author, index);
    if (/undefined|var\(--|NaN/.test(image)) throw new Error('Missing paint or text on ' + name);
    const png = new Resvg(image, { font: { loadSystemFonts: true } }).render().asPng();
    fs.writeFileSync(path.join(out, name + '.png'), png);
    count++;
  }
  save('home');
  for (const name of fs.readdirSync(chapters).filter((name) => name.endsWith('.mdx'))) {
    const mdx = fs.readFileSync(path.join(chapters, name), 'utf8');
    const [, slug] = mdx.match(/^chapterSlug:\s*"?([\w-]+)"?$/m);
    const [, part] = mdx.match(/^partNumber:\s*(\d+)$/m);
    save(slug, Number(part));
  }
}
console.log(`Generated ${count} OG cards (1200 × 630).`);
