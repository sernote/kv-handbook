import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { withBase } from '@/lib/paths';

export const GET: APIRoute = async ({ site }) => {
  const siteBase = site ?? new URL('https://kvhandbook.tech');
  const enChapters = (await getCollection('chapters', (c) => c.data.locale === 'en')).sort(
    (a, b) => a.data.partNumber - b.data.partNumber,
  );

  const pairs = [
    {
      en: new URL(withBase('/en/'), siteBase).toString(),
      ru: new URL(withBase('/ru/'), siteBase).toString(),
      priority: '1.0',
    },
    {
      en: new URL(withBase('/en/glossary/'), siteBase).toString(),
      ru: new URL(withBase('/ru/glossary/'), siteBase).toString(),
      priority: '0.7',
    },
    ...enChapters.map((c) => ({
      en: new URL(withBase(`/en/chapters/${c.data.chapterSlug}/`), siteBase).toString(),
      ru: new URL(withBase(`/ru/chapters/${c.data.chapterSlug}/`), siteBase).toString(),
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
