import glossaryRaw from './glossary.json';

export interface GlossaryPattern {
  regex: string;
  flags: string;
}

export interface GlossaryTerm {
  id: string;
  termEn: string;
  termRu: string;
  expansion: string;
  defEn: string;
  defRu: string;
  chapterSlug?: string;
  anchor?: string;
  linkLabelEn?: string;
  linkLabelRu?: string;
  extUrl?: string;
  extLabelEn?: string;
  extLabelRu?: string;
  patterns: GlossaryPattern[];
}

export const GLOSSARY_TERMS: GlossaryTerm[] = glossaryRaw as GlossaryTerm[];
