import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const chapters = defineCollection({
  loader: glob({ pattern: '**/*.mdx', base: './src/content/chapters' }),
  schema: z.object({
    partNumber: z.number().int().min(0).max(7),
    chapterSlug: z.string(),
    locale: z.enum(['en', 'ru']),
    title: z.string(),
    subtitle: z.string(),
    summary: z.string(),
    status: z.enum(['draft', 'planned', 'complete']),
    readingPaths: z.array(z.enum(['cto', 'product', 'infra'])),
    simulators: z.array(z.string()),
    experiments: z.array(z.string()),
    sectionIds: z.array(z.string()),
  }),
});

export const collections = { chapters };
