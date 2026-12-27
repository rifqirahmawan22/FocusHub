export function sanitizeSvgMarkup(svgStr, fallbackViewBox = '') {
  if (!svgStr || typeof svgStr !== 'string') return '';
  const trimmed = svgStr.trim();
  if (!/<svg[\s>]/i.test(trimmed) || !/<\/svg>/i.test(trimmed)) return '';

  return trimmed
    .replace(/<(script|foreignObject|iframe|object|embed)[\s\S]*?<\/\1>/gi, '')
    .replace(/<(script|foreignObject|iframe|object|embed|image|link|meta)\b[^>]*\/?>/gi, '')
    .replace(/\son\w+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\s(?:xlink:)?href\s*=\s*(?:"(?!#)[^"]*"|'(?!#)[^']*'|(?!#)[^\s>]+)/gi, '')
    .replace(/javascript\s*:/gi, '')
    .replace(/@import\b[^;]*/gi, '')
    .replace(/<svg([^>]*?)>/i, (m, attrs) => {
      let nextAttrs = attrs.replace(
        /\s(width|height)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi,
        ''
      );
      if (!/\bxmlns\s*=/i.test(nextAttrs)) {
        nextAttrs += ' xmlns="http://www.w3.org/2000/svg"';
      }
      if (fallbackViewBox && !/\bviewBox\s*=/i.test(nextAttrs)) {
        nextAttrs += ` viewBox="${fallbackViewBox}"`;
      }
      return `<svg${nextAttrs}>`;
    });
}