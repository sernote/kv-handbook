import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const glossary = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', 'data', 'glossary.json'), 'utf8'),
);

// Compile Unicode-aware matchers (longest patterns first so multi-word phrases win over sub-terms).
const matchers = glossary
  .flatMap((term) =>
    term.patterns.map((p) => ({
      id: term.id,
      anchor: term.anchor,
      len: p.regex.length,
      re: new RegExp(`(?<![\\p{L}\\p{N}_-])(${p.regex})(?![\\p{L}\\p{N}_]|-[A-Za-z0-9])`, p.flags),
      exactRe: new RegExp(`^(?:${p.regex})$`, p.flags.replace('g', '')),
    })),
  )
  .sort((a, b) => b.len - a.len);

const SKIP_TAGS = new Set([
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'a',
  'button',
  'pre',
  'kbd',
  'summary',
  'th',
  'td',
  'script',
  'style',
  'svg',
]);

const BLOCK_TAGS = new Set(['p', 'li', 'dd', 'blockquote']);
const WALK_JSX_CONTAINERS = new Set([
  'Callout',
  'MarginNote',
  'details',
  'div',
  'p',
  'ul',
  'ol',
  'li',
  'blockquote',
  'dd',
]);
const RESET_BLOCK_JSX = new Set(['p', 'li', 'dd', 'blockquote', 'Callout', 'MarginNote']);
const SKIP_CLASSES = ['katex', 'katex-mathml', 'katex-html', 'citation', 'term', 'sr-only'];
const MAX_PER_BLOCK = 4;

function hasSkippedClass(node) {
  let cls = node.properties?.className;
  if (!cls && Array.isArray(node.attributes)) {
    const attr = node.attributes.find(
      (a) => a && a.type === 'mdxJsxAttribute' && (a.name === 'class' || a.name === 'className'),
    );
    if (attr && typeof attr.value === 'string') cls = attr.value;
  }
  if (!cls) return false;
  const list = Array.isArray(cls) ? cls : String(cls).split(/\s+/);
  return list.some((c) => SKIP_CLASSES.includes(c));
}

function makeTermWrapper(id, anchor, currentSectionId, children, extraClass = null) {
  const className = extraClass ? ['term', extraClass] : ['term'];
  const props = {
    role: 'button',
    tabIndex: 0,
    className,
    'data-term': id,
  };
  if (anchor && currentSectionId && currentSectionId === anchor) {
    props['data-in-section'] = '1';
  }
  return {
    type: 'element',
    tagName: 'span',
    properties: props,
    children,
  };
}

function makeJsxTermWrapper(id, anchor, currentSectionId, children, extraClass = null) {
  const classVal = extraClass ? `term ${extraClass}` : 'term';
  const attributes = [
    { type: 'mdxJsxAttribute', name: 'role', value: 'button' },
    { type: 'mdxJsxAttribute', name: 'tabindex', value: '0' },
    { type: 'mdxJsxAttribute', name: 'class', value: classVal },
    { type: 'mdxJsxAttribute', name: 'data-term', value: id },
  ];
  if (anchor && currentSectionId && currentSectionId === anchor) {
    attributes.push({ type: 'mdxJsxAttribute', name: 'data-in-section', value: '1' });
  }
  return {
    type: 'mdxJsxTextElement',
    name: 'span',
    attributes,
    children,
  };
}

/**
 * Rehype plugin that wraps the FIRST occurrence of each glossary term per chapter
 * in an inline `<span role="button" tabindex="0" class="term" data-term="...">`.
 * Also wraps inline `<code>` elements whose entire text exactly matches an unseen term.
 */
export default function rehypeGlossary() {
  return (tree) => {
    const seen = new Set();
    let currentSectionId = '';

    function splitTextNode(text, state, useJsx = false) {
      if (state.blockCount >= MAX_PER_BLOCK) return null;
      let best = null;
      for (const m of matchers) {
        if (seen.has(m.id)) continue;
        m.re.lastIndex = 0;
        const hit = m.re.exec(text);
        if (!hit) continue;
        if (
          !best ||
          hit.index < best.index ||
          (hit.index === best.index && hit[0].length > best.match.length)
        ) {
          best = {
            id: m.id,
            anchor: m.anchor,
            index: hit.index,
            match: hit[0],
          };
        }
      }
      if (!best) return null;

      seen.add(best.id);
      state.blockCount += 1;
      const nodes = [];
      const before = text.slice(0, best.index);
      const after = text.slice(best.index + best.match.length);
      if (before) nodes.push({ type: 'text', value: before });

      const wrap = useJsx ? makeJsxTermWrapper : makeTermWrapper;
      nodes.push(
        wrap(best.id, best.anchor, currentSectionId, [
          { type: 'text', value: best.match },
        ]),
      );

      if (after) {
        const rest = splitTextNode(after, state, useJsx);
        if (rest) nodes.push(...rest);
        else nodes.push({ type: 'text', value: after });
      }
      return nodes;
    }

    function tryWrapExactCode(codeNode, state, useJsx = false) {
      if (state.blockCount >= MAX_PER_BLOCK) return null;
      if (!Array.isArray(codeNode.children) || codeNode.children.length !== 1) return null;
      const only = codeNode.children[0];
      if (only.type !== 'text' || !only.value) return null;
      const trimmed = only.value.trim();
      if (!trimmed) return null;

      const wrap = useJsx ? makeJsxTermWrapper : makeTermWrapper;
      for (const m of matchers) {
        if (seen.has(m.id)) continue;
        if (m.exactRe.test(trimmed)) {
          seen.add(m.id);
          state.blockCount += 1;
          return wrap(m.id, m.anchor, currentSectionId, [codeNode], 'term-code');
        }
      }
      return null;
    }

    function walk(node, state, insideJsx = false) {
      if (!node || !Array.isArray(node.children)) return;
      const nextChildren = [];
      for (const child of node.children) {
        if (child.type === 'element') {
          if (child.tagName === 'h2' && child.properties?.id) {
            currentSectionId = String(child.properties.id);
          }
          if (child.tagName === 'code') {
            const wrapped = tryWrapExactCode(child, state, insideJsx);
            nextChildren.push(wrapped || child);
            continue;
          }
          if (!SKIP_TAGS.has(child.tagName) && !hasSkippedClass(child)) {
            const childState = BLOCK_TAGS.has(child.tagName) ? { blockCount: 0 } : state;
            walk(child, childState, insideJsx);
          }
          nextChildren.push(child);
        } else if (child.type === 'mdxJsxFlowElement' || child.type === 'mdxJsxTextElement') {
          if (child.name === 'code') {
            const wrapped = tryWrapExactCode(child, state, true);
            nextChildren.push(wrapped || child);
            continue;
          }
          if (child.name && WALK_JSX_CONTAINERS.has(child.name) && !hasSkippedClass(child)) {
            const childState = RESET_BLOCK_JSX.has(child.name) ? { blockCount: 0 } : state;
            walk(child, childState, true);
          }
          nextChildren.push(child);
        } else if (child.type === 'text' && child.value && child.value.trim()) {
          const replaced = splitTextNode(child.value, state, insideJsx);
          if (replaced) nextChildren.push(...replaced);
          else nextChildren.push(child);
        } else {
          nextChildren.push(child);
        }
      }
      node.children = nextChildren;
    }

    walk(tree, { blockCount: 0 }, false);
  };
}
