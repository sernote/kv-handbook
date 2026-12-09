import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';

export const GET: APIRoute = async ({ site }) => {
  const base = (site ?? new URL('https://kv-prefix-cache-handbook.pages.dev')).toString().replace(/\/$/, '');
  const enChapters = (await getCollection('chapters', (c) => c.data.locale === 'en')).sort(
    (a, b) => a.data.partNumber - b.data.partNumber,
  );

  const pairs = [
    { en: `${base}/en/`, ru: `${base}/ru/`, priority: '1.0' },
    ...enChapters.map((c) => ({
      en: `${base}/en/chapters/${c.data.chapterSlug}/`,
      ru: `${base}/ru/chapters/${c.data.chapterSlug}/`,
      priority: '0.8',
    })),
  ];

  const urls = pairs
    .flatMap((p) => [
      `  <url>
    <loc>${p.en}</loc>
    <xhtml:link rel="alternate" hreflang="en" href="${p.en}" />
    <xhtml:link rel="alternate" hreflang="ru" href="${p.ru}" />
    <xhtml:link rel="alternate" hreflang="x-default" href="${p.en}" />
    <priority>${p.priority}</priority>
  </url>`,
      `  <url>
    <loc>${p.ru}</loc>
    <xhtml:link rel="alternate" hreflang="en" href="${p.en}" />
    <xhtml:link rel="alternate" hreflang="ru" href="${p.ru}" />
    <xhtml:link rel="alternate" hreflang="x-default" href="${p.en}" />
    <priority>${p.priority}</priority>
  </url>`,
    ])
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls}
</urlset>
`;

  return new Response(xml, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};
