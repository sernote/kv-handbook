/**
 * Rehype plugin that wraps every Markdown <table> in <div class="table-scroll">
 * so wide multi-column tables scroll horizontally on narrow mobile screens.
 */
export default function rehypeWrapTables() {
  return (tree) => {
    function walk(node) {
      if (!node || !Array.isArray(node.children)) return;
      for (let i = 0; i < node.children.length; i += 1) {
        const child = node.children[i];
        if (child && child.type === 'element' && child.tagName === 'table') {
          node.children[i] = {
            type: 'element',
            tagName: 'div',
            properties: { className: ['table-scroll'] },
            children: [child],
          };
        } else {
          walk(child);
        }
      }
    }
    walk(tree);
  };
}
