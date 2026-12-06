/**
 * Notation icons. Uses PNGs from assets/notation when present, otherwise draws vector fallbacks.
 *
 * Expected PNG names (case-insensitive; "-" / "_" ignored):
 *   1 2 3 4  f df d db b ub u uf   (required set)
 *   n (neutral/star), plus, and optional held variants: df_held.png or held/df.png
 * Aliases accepted: lp=1 rp=2 lk=3 rk=4, d-f=df, neutral|star=n.
 */
import fs from 'node:fs';
import path from 'node:path';
import { loadImage } from '@napi-rs/canvas';
import { P } from '../lib/paths.js';
import { parseNotation } from '../lib/notation.js';
import { fontString } from './fonts.js';
import { drawChip, measureChip, roundRectPath } from './paint.js';

const ALIAS = { lp: '1', rp: '2', lk: '3', rk: '4', neutral: 'n', star: 'n', '+': 'plus' };
let icons = null; // { key: Image }, keys like '1', 'df', 'held:df', 'plus'

function keyFromFile(rel) {
  const parts = rel.split(/[\\/]/);
  const base = path.basename(parts.pop(), path.extname(rel)).toLowerCase().replace(/[-_\s]/g, '');
  const inHeld = parts.some((p) => p.toLowerCase() === 'held');
  let held = inHeld;
  let k = base;
  for (const pat of [/^(.*)held$/, /^held(.*)$/, /^hold(.*)$/, /^(.*)hold$/]) {
    const m = k.match(pat);
    if (m && m[1]) { k = m[1]; held = true; break; }
  }
  k = ALIAS[k] || k;
  return held ? `held:${k}` : k;
}

export async function prepareIcons() {
  if (icons) return icons;
  icons = {};
  const walk = (dir, rel = '') => {
    if (!fs.existsSync(dir)) return [];
    let out = [];
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) out = out.concat(walk(path.join(dir, e.name), r));
      else if (/\.(png|webp|jpg)$/i.test(e.name)) out.push(r);
    }
    return out;
  };
  for (const rel of walk(P.notationAssets)) {
    try { icons[keyFromFile(rel)] = await loadImage(path.join(P.notationAssets, rel)); } catch { /* skip unreadable */ }
  }
  return icons;
}

export function iconStatus() {
  const need = ['1', '2', '3', '4', 'f', 'df', 'd', 'db', 'b', 'ub', 'u', 'uf'];
  const have = Object.keys(icons || {});
  return { have, missing: need.filter((k) => !have.includes(k)) };
}

const ANGLE = { f: 0, df: 45, d: 90, db: 135, b: 180, ub: 225, u: 270, uf: 315 };

function drawDirFallback(ctx, x, y, h, dir, held, N) {
  const r = h * 0.46, cx = x + h / 2, cy = y + h / 2;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = held ? N.heldBg : N.dirBg;
  ctx.fill();
  ctx.lineWidth = Math.max(1, h * 0.05);
  ctx.strokeStyle = held ? N.heldRing : N.dirRing;
  ctx.stroke();
  const fg = held ? N.heldFg : N.dirFg;
  if (dir === 'n') { // neutral star
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rr = i % 2 ? r * 0.25 : r * 0.58;
      ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fillStyle = fg;
    ctx.fill();
    return;
  }
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((ANGLE[dir] * Math.PI) / 180);
  const L = r * 0.62, sw = h * 0.13, head = r * 0.42;
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.moveTo(-L, -sw / 2);
  ctx.lineTo(L - head, -sw / 2);
  ctx.lineTo(L - head, -head * 0.85);
  ctx.lineTo(L, 0);
  ctx.lineTo(L - head, head * 0.85);
  ctx.lineTo(L - head, sw / 2);
  ctx.lineTo(-L, sw / 2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Classic Tekken button diagram: 2x2 dots (1 2 / 3 4), pressed dots filled. */
function drawBtnFallback(ctx, x, y, h, btns, N) {
  const pad = h * 0.06;
  ctx.beginPath();
  roundRectPath(ctx, x + pad, y + pad, h - pad * 2, h - pad * 2, h * 0.22);
  ctx.fillStyle = N.btnBg;
  ctx.fill();
  ctx.lineWidth = Math.max(1, h * 0.045);
  ctx.strokeStyle = N.btnRing;
  ctx.stroke();
  const pos = { 1: [0.33, 0.33], 2: [0.67, 0.33], 3: [0.33, 0.67], 4: [0.67, 0.67] };
  for (const b of ['1', '2', '3', '4']) {
    const [px, py] = pos[b];
    ctx.beginPath();
    ctx.arc(x + px * h, y + py * h, h * 0.125, 0, Math.PI * 2);
    ctx.fillStyle = btns.includes(b) ? N.btnDotOn : N.btnDotOff;
    ctx.fill();
  }
}

function imgWidth(img, h) { return img ? (h * img.width) / img.height : h; }

/** Layout tokens into drawable pieces with widths. */
function pieces(ctx, tokens, h, style, s) {
  const N = style.notation;
  const chipFont = fontString(style.fonts.label, h * 0.5);
  const opFont = fontString(style.fonts.heading, h * 0.62);
  const gap = h * (N.gap ?? 0.1);
  const out = [];
  for (const t of tokens) {
    if (t.t === 'dir') {
      const img = icons[`held:${t.v}`] && t.held ? icons[`held:${t.v}`] : icons[t.v];
      out.push({ kind: 'dir', t, img, w: imgWidth(img, h), heldMark: t.held && img && !icons[`held:${t.v}`] });
    } else if (t.t === 'btn') {
      const allImg = t.v.every((b) => icons[b]);
      if (allImg) {
        t.v.forEach((b, i) => {
          if (i) out.push({ kind: 'plus', w: h * 0.32, small: true });
          out.push({ kind: 'btnimg', img: icons[b], w: imgWidth(icons[b], h) });
        });
      } else out.push({ kind: 'btn', t, w: h });
    } else if (t.t === 'sep') {
      // channel rule: icons never draw commas, just a small gap (plain text keeps them; style notation.separator: "comma" draws them)
      if (N.separator === 'comma') out.push({ kind: 'sep', w: h * 0.34 });
      else out.push({ kind: 'gap', w: h * 0.14 });
    }
    else if (t.t === 'plus') out.push({ kind: 'plus', w: icons.plus ? imgWidth(icons.plus, h * 0.55) : h * 0.4 });
    else if (t.t === 'op') {
      ctx.font = opFont;
      // ">" separates moves in a sequence: give it room on both sides
      const padX = t.v === '>' ? h * 0.22 : h * 0.05;
      out.push({ kind: 'op', v: t.v, padX, w: ctx.measureText(t.v).width + padX * 2 });
    }
    else if (t.t === 'chip') out.push({ kind: 'chip', v: t.v, w: measureChip(ctx, t.v, chipFont, h * 0.16) });
    else { ctx.font = opFont; out.push({ kind: 'text', v: t.v, w: ctx.measureText(t.v).width }); }
  }
  return { out, gap, chipFont, opFont };
}

export function measureNotation(ctx, tokensOrString, h, style, s = 1) {
  const tokens = typeof tokensOrString === 'string' ? parseNotation(tokensOrString) : tokensOrString;
  const { out, gap } = pieces(ctx, tokens, h, style, s);
  return out.reduce((a, p) => a + p.w, 0) + gap * Math.max(0, out.length - 1);
}

/** Draw a notation row with its top-left at (x, y). Returns drawn width. */
export function drawNotation(ctx, tokensOrString, x, y, h, style, s = 1) {
  const tokens = typeof tokensOrString === 'string' ? parseNotation(tokensOrString) : tokensOrString;
  const N = style.notation;
  const { out, gap, chipFont, opFont } = pieces(ctx, tokens, h, style, s);
  let cx = x;
  for (const p of out) {
    switch (p.kind) {
      case 'dir':
        if (p.img) {
          ctx.drawImage(p.img, cx, y, p.w, h);
          if (p.heldMark) {
            ctx.beginPath();
            roundRectPath(ctx, cx + p.w * 0.1, y + h * 1.0, p.w * 0.8, Math.max(2, h * 0.08), h * 0.04);
            ctx.fillStyle = N.heldBg;
            ctx.fill();
          }
        } else drawDirFallback(ctx, cx, y, h, p.t.v, p.t.held, N);
        break;
      case 'btnimg': ctx.drawImage(p.img, cx, y, p.w, h); break;
      case 'btn': drawBtnFallback(ctx, cx, y, h, p.t.v, N); break;
      case 'sep': {
        ctx.beginPath();
        const r = h * 0.07;
        ctx.arc(cx + p.w / 2, y + h * 0.72, r, 0, Math.PI * 2);
        ctx.fillStyle = N.sepColor;
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(cx + p.w / 2 + r * 0.9, y + h * 0.74);
        ctx.quadraticCurveTo(cx + p.w / 2 + r * 0.6, y + h * 0.9, cx + p.w / 2 - r * 0.9, y + h * 0.95);
        ctx.lineWidth = r * 0.9;
        ctx.strokeStyle = N.sepColor;
        ctx.stroke();
        break;
      }
      case 'plus':
        if (icons.plus && !p.small) ctx.drawImage(icons.plus, cx, y + h * 0.225, p.w, h * 0.55);
        else {
          const sz = p.small ? h * 0.22 : h * 0.28, cxx = cx + p.w / 2, cyy = y + h / 2, th = Math.max(2, h * 0.08);
          ctx.fillStyle = N.plusColor;
          ctx.fillRect(cxx - sz / 2, cyy - th / 2, sz, th);
          ctx.fillRect(cxx - th / 2, cyy - sz / 2, th, sz);
        }
        break;
      case 'op':
      case 'text':
        ctx.font = opFont;
        ctx.fillStyle = N.opColor;
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'left';
        ctx.fillText(p.v, cx + (p.kind === 'op' ? p.padX : 0), y + h / 2);
        break;
      case 'chip':
        drawChip(ctx, cx, y + h * 0.13, h * 0.74, p.v, { font: chipFont, bg: N.chipBg, fg: N.chipFg, padX: h * 0.16, radius: h * 0.14 });
        break;
      default: break;
    }
    cx += p.w + gap;
  }
  return cx - x - (out.length ? gap : 0);
}
