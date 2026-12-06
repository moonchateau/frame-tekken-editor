/**
 * Rich text for card bodies.
 *   **bold**        -> highlighted (style colors.highlight, bold font)
 *   [df+1]          -> inline notation icons
 *   \n              -> line break
 */
import { parseNotation } from '../lib/notation.js';
import { measureNotation, drawNotation } from './icons.js';

export function parseRich(str) {
  const atoms = [];
  const src = String(str ?? '');
  const re = /(\*\*[^*]+\*\*|\[[^\]]+\]|\n)/g;
  let last = 0, m;
  const pushWords = (text, bold) => {
    const parts = text.split(/( +)/);
    for (const p of parts) {
      if (!p) continue;
      if (/^ +$/.test(p)) atoms.push({ kind: 'space' });
      else atoms.push({ kind: 'word', text: p, bold });
    }
  };
  while ((m = re.exec(src))) {
    if (m.index > last) pushWords(src.slice(last, m.index), false);
    const tok = m[0];
    if (tok === '\n') atoms.push({ kind: 'br' });
    else if (tok.startsWith('**')) pushWords(tok.slice(2, -2), true);
    else atoms.push({ kind: 'notation', tokens: parseNotation(tok.slice(1, -1)) });
    last = m.index + tok.length;
  }
  if (last < src.length) pushWords(src.slice(last), false);
  return atoms;
}

/**
 * Word-wrap atoms. fonts = { normal, bold } css strings; size = px; iconH = inline icon height.
 * Returns { lines: [{ items:[{atom,x,w}], width }], width, lineHeight, height }
 */
export function layoutRich(ctx, atoms, maxWidth, { fonts, size, lineHeight = 1.3, iconH, style, s }) {
  ctx.font = fonts.normal;
  const spaceW = ctx.measureText(' ').width;
  const lines = [];
  let cur = { items: [], width: 0 };
  let pendingSpace = false;
  const widthOf = (a) => {
    if (a.kind === 'word') { ctx.font = a.bold ? fonts.bold : fonts.normal; return ctx.measureText(a.text).width; }
    if (a.kind === 'notation') return measureNotation(ctx, a.tokens, iconH, style, s);
    return 0;
  };
  const newline = () => { lines.push(cur); cur = { items: [], width: 0 }; pendingSpace = false; };
  for (const a of atoms) {
    if (a.kind === 'br') { newline(); continue; }
    if (a.kind === 'space') { pendingSpace = cur.items.length > 0; continue; }
    const w = widthOf(a);
    const add = (pendingSpace ? spaceW : 0) + w;
    if (cur.items.length && cur.width + add > maxWidth) newline();
    const x = cur.width + (cur.items.length && pendingSpace ? spaceW : 0);
    cur.items.push({ atom: a, x, w });
    cur.width = x + w;
    pendingSpace = false;
  }
  if (cur.items.length || !lines.length) lines.push(cur);
  const lh = size * lineHeight;
  return { lines, width: Math.max(0, ...lines.map((l) => l.width)), lineHeight: lh, height: lines.length * lh };
}

/** Draw a laid-out paragraph with its top-left at (x, y). align: left|center */
export function drawRich(ctx, layout, x, y, { fonts, colors, iconH, style, s, align = 'left', boxWidth }) {
  const { lines, lineHeight } = layout;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  lines.forEach((line, i) => {
    const off = align === 'center' && boxWidth ? (boxWidth - line.width) / 2 : 0;
    const cy = y + i * lineHeight + lineHeight / 2;
    for (const it of line.items) {
      const a = it.atom;
      if (a.kind === 'word') {
        ctx.font = a.bold ? fonts.bold : fonts.normal;
        ctx.fillStyle = a.bold ? colors.bold : colors.text;
        ctx.fillText(a.text, x + off + it.x, cy + lineHeight * 0.02);
      } else if (a.kind === 'notation') {
        drawNotation(ctx, a.tokens, x + off + it.x, cy - iconH / 2, iconH, style, s);
      }
    }
  });
}

/** Plain text of a rich string (for word counts / reports). */
export function plainText(str) {
  return String(str ?? '').replace(/\*\*/g, '').replace(/\[([^\]]+)\]/g, '$1');
}
