#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT, 'dist');
const HF_DIR = path.join(ROOT, 'hf-space-dist');

if (!fs.existsSync(DIST_DIR)) {
  console.error('ERROR: dist/ not found. Run "npm run build" first.');
  process.exit(1);
}

fs.rmSync(HF_DIR, { recursive: true, force: true });
fs.cpSync(DIST_DIR, HF_DIR, { recursive: true });

const hfReadme = `---
title: The Prefix & KV Caching Handbook
emoji: ⚡
colorFrom: emerald
colorTo: indigo
sdk: static
pinned: false
short_description: Bilingual (EN+RU) interactive engineering handbook on LLM KV & Prefix Caching
---

# The Prefix & KV Caching Handbook

Static mirror of **The Prefix & KV Caching Handbook** (EN + RU), built with Astro, MDX, React, Tailwind CSS, and KaTeX.
`;

fs.writeFileSync(path.join(HF_DIR, 'README.md'), hfReadme, 'utf8');
console.log(`OK: Exported Hugging Face Static Space bundle to ${HF_DIR}`);
