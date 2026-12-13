/** Keep semantic columns, and label cells for the narrow layout where rows stack. */
export default function rehypeWrapTables() {
  function label(node) {
    if (node.type === 'text') return node.value;
    // KaTeX includes the expression in MathML, its annotation and visual HTML.
    if (node.properties?.className?.includes('katex-mathml')) return '';
    return node.children?.map(label).join('') ?? '';
  }

  return (tree) => {
    function walk(node) {
      if (!Array.isArray(node.children)) return;
      node.children.forEach((child, i) => {
        if (child.type !== 'element' || child.tagName !== 'table') {
          walk(child);
          return;
        }
        const head = child.children.find((node) => node.tagName === 'thead');
        const fields =
          head?.children.find((node) => node.tagName === 'tr')?.children.filter((node) => node.tagName === 'th') ??
          [];
        const names = fields.map(label);
        fields.forEach((cell) => {
          cell.properties.scope = 'col';
        });
        const body = child.children.find((node) => node.tagName === 'tbody');
        for (const row of body?.children ?? []) {
          if (row.tagName !== 'tr') continue;
          row.children
            .filter((c) => c.tagName === 'td')
            .forEach((cell, j) => {
              cell.properties.dataLabel = names[j];
            });
        }
        node.children[i] = {
          type: 'element',
          tagName: 'div',
          properties: { className: ['table-scroll'] },
          children: [child],
        };
      });
    }
    walk(tree);
  };
}
