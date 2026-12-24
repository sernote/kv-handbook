import type { APIRoute } from 'astro';
import { withBase } from '@/lib/paths';

export const GET: APIRoute = ({ site }) => {
  const siteBase = site ?? new URL('https://kvhandbook.tech');
  const sitemapUrl = new URL(withBase('/sitemap.xml'), siteBase).toString();
  const body = `User-agent: *\nAllow: /\n\nSitemap: ${sitemapUrl}\n`;
  return new Response(body, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
