import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import remarkSectionIds from './src/lib/remark-section-ids.mjs';
import rehypeWrapTables from './src/lib/rehype-wrap-tables.mjs';
import rehypeGlossary from './src/lib/rehype-glossary.mjs';

export default defineConfig({
  site: process.env.SITE_URL || 'https://notevskii.tech',
  base: process.env.BASE_PATH ?? '/kv-handbook',
  output: 'static',
  integrations: [mdx(), react()],
  markdown: {
    remarkPlugins: [remarkMath, remarkSectionIds],
    rehypePlugins: [rehypeKatex, rehypeWrapTables, rehypeGlossary],
    shikiConfig: {
      themes: {
        light: 'github-light',
        dark: 'github-dark',
      },
    },
  },
  vite: {
    plugins: [tailwindcss()],
  },
  i18n: {
    defaultLocale: 'en',
    locales: ['en', 'ru'],
    routing: {
      prefixDefaultLocale: true,
      redirectToDefaultLocale: false,
    },
  },
});
