/**
 * Remark plugin that assigns stable bilingual section IDs from frontmatter `sectionIds`
 * to every Markdown `##` (depth 2) heading in order, BEFORE Astro's rehype heading collector runs.
 */
export default function remarkSectionIds() {
  return (tree, file) => {
    const sectionIds = file.data?.astro?.frontmatter?.sectionIds;
    if (!Array.isArray(sectionIds) || sectionIds.length === 0) return;

    let h2Index = 0;

    function walk(node) {
      if (!node || typeof node !== 'object') return;
      if (node.type === 'heading' && node.depth === 2) {
        if (h2Index < sectionIds.length) {
          const id = sectionIds[h2Index];
          node.data = {
            ...(node.data ?? {}),
            id,
            hProperties: {
              ...(node.data?.hProperties ?? {}),
              id,
            },
          };
        }
        h2Index += 1;
      }
      if (Array.isArray(node.children)) {
        for (const child of node.children) walk(child);
      }
    }

    walk(tree);

    if (h2Index !== sectionIds.length) {
      const filePath = file.history?.[0] ?? 'unknown MDX file';
      throw new Error(
        `remarkSectionIds: ${filePath} has ${h2Index} "##" headings, but frontmatter sectionIds has ${sectionIds.length} entries.`,
      );
    }
  };
}
