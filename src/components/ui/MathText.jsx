import React, { useMemo } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';

// Delimiter eksplisit: $$..$$, $..$, \[..\], \(..\)
const DELIM_RE = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)/g;

// LaTeX "telanjang" tanpa $ (mis. \frac{3}{8}, \sqrt{112}, 2024^2, \times)
const BARE_RE =
  /(?:\\[a-zA-Z]+(?:\[[^\]]*\])?(?:\{[^{}]*\})*|[A-Za-z0-9.]+\^\{[^{}]*\}|[A-Za-z0-9.]+\^[A-Za-z0-9]+|[A-Za-z0-9]+_\{[^{}]*\})+/g;

// JSON.parse mengubah "\frac" -> form-feed+"rac", "\times" -> tab+"imes", dst.
// Fungsi ini memulihkannya.
function repairEscapes(s) {
  return s
    .replace(/\f(?=[a-z])/g, '\\f')
    .replace(/\t(?=imes|ext|heta|an|au|ilde)/g, '\\t')
    .replace(/\x08(?=[a-z])/g, '\\b')
    .replace(/\r(?=ight|ho)/g, '\\r')
    .replace(/\n(?=eq\b|u\b|abla|ot\b)/g, '\\n')
    .replace(/\v(?=ee|ec|arepsilon)/g, '\\v');
}

function renderMath(tex, displayMode) {
  try {
    return katex.renderToString(tex.trim(), {
      displayMode,
      throwOnError: false,
      strict: 'ignore',
      trust: false,
      output: 'html',
    });
  } catch {
    return null;
  }
}

function buildParts(raw) {
  const text = repairEscapes(String(raw ?? ''));
  const parts = [];
  let last = 0;

  const pushPlain = (chunk) => {
    let l = 0;
    for (const m of chunk.matchAll(BARE_RE)) {
      if (m.index > l) parts.push({ type: 'text', value: chunk.slice(l, m.index) });
      parts.push({ type: 'math', value: m[0], display: false });
      l = m.index + m[0].length;
    }
    if (l < chunk.length) parts.push({ type: 'text', value: chunk.slice(l) });
  };

  for (const m of text.matchAll(DELIM_RE)) {
    if (m.index > last) pushPlain(text.slice(last, m.index));
    const display = m[1] !== undefined || m[3] !== undefined;
    parts.push({ type: 'math', value: m[1] ?? m[2] ?? m[3] ?? m[4], display });
    last = m.index + m[0].length;
  }
  if (last < text.length) pushPlain(text.slice(last));
  return parts;
}

export default function MathText({ text = '', className = '' }) {
  const parts = useMemo(() => buildParts(text), [text]);

  return (
    <span className={className}>
      {parts.map((p, i) => {
        if (p.type === 'text') return <React.Fragment key={i}>{p.value}</React.Fragment>;
        const html = renderMath(p.value, p.display);
        if (!html) return <React.Fragment key={i}>{p.value}</React.Fragment>;
        return (
          <span
            key={i}
            className={p.display ? 'block my-2 overflow-x-auto' : 'inline-block align-middle'}
            dangerouslySetInnerHTML={{ __html: html }}
          />
        );
      })}
    </span>
  );
}