/**
 * Card renderer: turns one overlay object from edit.json into a transparent PNG canvas.
 * All style sizes are authored for 1080p and multiplied by s = outputHeight / 1080.
 */
import { createCanvas } from '@napi-rs/canvas';
import { fontString } from './fonts.js';
import { makeFill, shapePath, setShadow, clearShadow, drawChip, measureChip, roundRectPath } from './paint.js';
import { parseRich, layoutRich, drawRich } from './richtext.js';
import { parseNotation } from '../lib/notation.js';
import { measureNotation, drawNotation } from './icons.js';
import { styleFor } from './styles.js';
import { getTerm, categoryLabel } from '../lib/glossary.js';
import { t as tr, localized } from '../lib/i18n.js';

const scratch = () => createCanvas(8, 8).getContext('2d');
const tf = (st, text, key = 'headingTransform') => (st.text?.[key] === 'uppercase' ? String(text).toUpperCase() : String(text));

// ---------------------------------------------------------------------------
// Blocks: each has measure(ctx, maxW) -> m {w,h,...} and draw(ctx, x, y, innerW, m)
// ---------------------------------------------------------------------------
function richBlock(st, s, text, { size, fontKey = 'body', boldFontKey = 'bodyBold', color, boldColor, lineHeight, align, transform } = {}) {
  const px = (size ?? st.sizes.body) * s;
  const fonts = { normal: fontString(st.fonts[fontKey], px), bold: fontString(st.fonts[boldFontKey] || st.fonts[fontKey], px) };
  const atoms = parseRich(transform ? tf(st, text, transform) : text);
  const iconH = px * (st.sizes.inlineIcon ?? 1.15);
  const lh = lineHeight ?? st.text?.lineHeight ?? 1.3;
  return {
    measure(ctx, maxW) {
      const lay = layoutRich(ctx, atoms, maxW, { fonts, size: Math.max(px, iconH / lh), lineHeight: lh, iconH, style: st, s });
      return { w: lay.width, h: lay.height, lay };
    },
    draw(ctx, x, y, innerW, m) {
      drawRich(ctx, m.lay, x, y, { fonts, colors: { text: color ?? st.colors.text, bold: boldColor ?? st.colors.highlight }, iconH, style: st, s, align, boxWidth: innerW });
    },
  };
}

function headingBlock(st, s, text, opts = {}) {
  return richBlock(st, s, text, {
    size: opts.size ?? st.sizes.heading, fontKey: opts.fontKey ?? 'heading', boldFontKey: opts.fontKey ?? 'heading',
    color: opts.color ?? st.colors.heading, boldColor: st.colors.accent, lineHeight: st.text?.headingLineHeight ?? 1.12,
    align: opts.align, transform: 'headingTransform',
  });
}

function chipsBlock(st, s, chips, trailing) {
  const h = st.sizes.chipHeight * s;
  const font = fontString(st.fonts.label, st.sizes.label * s);
  const padX = h * 0.42, gap = h * 0.3;
  const trailFont = trailing ? fontString(st.fonts.heading, st.sizes.chipTrailing * s) : null;
  return {
    measure(ctx) {
      let w = chips.reduce((a, c) => a + measureChip(ctx, tf(st, c.text, 'labelTransform'), font, padX), 0) + gap * Math.max(0, chips.length - 1);
      if (trailing) { ctx.font = trailFont; w += gap + ctx.measureText(tf(st, trailing)).width; }
      return { w, h };
    },
    draw(ctx, x, y) {
      let cx = x;
      for (const c of chips) {
        cx += drawChip(ctx, cx, y, h, tf(st, c.text, 'labelTransform'), {
          font, bg: c.bg, fg: c.fg, padX, radius: st.chip?.radius != null ? st.chip.radius * s : h / 2,
          border: st.chip?.border ? { width: st.chip.border.width * s, color: st.chip.border.color } : null,
        }) + gap;
      }
      if (trailing) {
        ctx.font = trailFont;
        ctx.fillStyle = st.colors.heading;
        ctx.textBaseline = 'middle';
        ctx.fillText(tf(st, trailing), cx, y + h / 2 + h * 0.03);
      }
    },
  };
}

function notationBlock(st, s, input, iconPx) {
  const tokens = parseNotation(input);
  return {
    measure(ctx, maxW) {
      let h = iconPx * s;
      let w = measureNotation(ctx, tokens, h, st, s);
      if (w > maxW * 1.6) { const k = (maxW * 1.6) / w; h *= k; w *= k; }
      return { w, h: h * 1.12, iconH: h };
    },
    draw(ctx, x, y, innerW, m) { drawNotation(ctx, tokens, x, y, m.iconH, st, s); },
  };
}

function bulletsBlock(st, s, items) {
  const blocks = items.map((t) => richBlock(st, s, t));
  const px = st.sizes.body * s;
  const indent = px * 1.1;
  return {
    measure(ctx, maxW) {
      const ms = blocks.map((b) => b.measure(ctx, maxW - indent));
      return { w: indent + Math.max(0, ...ms.map((m) => m.w)), h: ms.reduce((a, m) => a + m.h, 0) + (ms.length - 1) * px * 0.25, ms };
    },
    draw(ctx, x, y, innerW, m) {
      let cy = y;
      blocks.forEach((b, i) => {
        const lh = m.ms[i].lay.lineHeight;
        ctx.fillStyle = st.colors.accent;
        ctx.beginPath();
        const r = px * 0.16;
        ctx.moveTo(x + r * 0.5, cy + lh / 2 - r * 1.2);
        ctx.lineTo(x + r * 2.6, cy + lh / 2);
        ctx.lineTo(x + r * 0.5, cy + lh / 2 + r * 1.2);
        ctx.closePath();
        ctx.fill();
        b.draw(ctx, x + indent, cy, innerW - indent, m.ms[i]);
        cy += m.ms[i].h + px * 0.25;
      });
    },
  };
}

function ruleBlock(st, s, color) {
  const h = Math.max(2, (st.sizes.rule ?? 3) * s);
  const len = (st.sizes.ruleLength ?? 120) * s;
  return {
    measure() { return { w: len, h: h * 3 }; },
    draw(ctx, x, y, innerW) {
      const w = Math.min(innerW, len);
      ctx.fillStyle = makeFill(ctx, color || st.colors.ruleFill || st.colors.accent, x, y, w, h);
      ctx.fillRect(x, y + h, w, h);
    },
  };
}

function frameColor(st, label, v) {
  const str = String(v ?? '').trim();
  const C = st.colors;
  if (!str || label === 'Startup') return C.text;
  const m = str.match(/^([+-]?)(\d+)/);
  if (!m) return /knd|lnc|launch|crumple|wall|tornado|a$/i.test(str) ? C.positive : C.text;
  const n = Number(m[1] + m[2]);
  if (/[a-z]/i.test(str.slice(m[0].length)) && n >= 0) return C.positive;
  if (n > 0) return C.positive;
  if (n === 0) return C.neutral;
  if (n <= -10) return C.negative;
  return C.warn;
}

function gridBlock(st, s, cells) {
  const labelPx = st.sizes.gridLabel * s, valuePx = st.sizes.gridValue * s;
  const labelFont = fontString(st.fonts.label, labelPx);
  const valueFont = fontString(st.fonts.mono || st.fonts.heading, valuePx);
  const levelFont = fontString(st.fonts.label, valuePx * 0.5);
  const cellPadX = valuePx * 0.45, cellPadY = valuePx * 0.28, gap = valuePx * 0.18;
  const levelTokens = (v) => String(v).split(/[\s,]+/).filter(Boolean);
  return {
    measure(ctx, maxW) {
      const widths = cells.map((c) => {
        ctx.font = labelFont; const lw = ctx.measureText(tf(st, c.label, 'labelTransform')).width;
        let vw;
        if (c.label === 'Level') vw = levelTokens(c.value).reduce((a, t) => a + measureChip(ctx, t.toUpperCase(), levelFont, valuePx * 0.18) + valuePx * 0.12, 0);
        else { ctx.font = valueFont; vw = ctx.measureText(String(c.value)).width; }
        return Math.max(lw, vw) + cellPadX * 2;
      });
      const cellW = Math.max(...widths);
      let perRow = cells.length;
      while (perRow > 1 && perRow * cellW + (perRow - 1) * gap > maxW) perRow--;
      const rows = Math.ceil(cells.length / perRow);
      const cellH = labelPx * 1.25 + valuePx * 1.2 + cellPadY * 2;
      return { w: perRow * cellW + (perRow - 1) * gap, h: rows * cellH + (rows - 1) * gap, cellW, cellH, perRow };
    },
    draw(ctx, x, y, innerW, m) {
      const cw = (innerW - (m.perRow - 1) * gap) / m.perRow;
      cells.forEach((c, i) => {
        const cx = x + (i % m.perRow) * (cw + gap), cy = y + Math.floor(i / m.perRow) * (m.cellH + gap);
        ctx.beginPath();
        roundRectPath(ctx, cx, cy, cw, m.cellH, (st.grid?.radius ?? 8) * s);
        ctx.fillStyle = st.grid?.cellBg || 'rgba(255,255,255,0.06)';
        ctx.fill();
        ctx.font = labelFont; ctx.fillStyle = st.colors.muted; ctx.textBaseline = 'top'; ctx.textAlign = 'left';
        ctx.fillText(tf(st, c.label, 'labelTransform'), cx + cellPadX, cy + cellPadY);
        const vy = cy + cellPadY + labelPx * 1.25;
        if (c.label === 'Level') {
          let lx = cx + cellPadX;
          for (const t of levelTokens(c.value)) {
            const key = t.toLowerCase();
            lx += drawChip(ctx, lx, vy + valuePx * 0.15, valuePx * 0.85, t.toUpperCase(), {
              font: levelFont, bg: st.levelColors?.[key] || st.colors.accent, fg: st.colors.chipText, padX: valuePx * 0.18, radius: valuePx * 0.15,
            }) + valuePx * 0.12;
          }
        } else {
          ctx.font = valueFont; ctx.fillStyle = frameColor(st, c.label, c.value); ctx.textBaseline = 'top';
          ctx.fillText(String(c.value), cx + cellPadX, vy);
        }
      });
    },
  };
}

// ---------------------------------------------------------------------------
// Card frame
// ---------------------------------------------------------------------------
function shadowPad(st, s) {
  const sh = st.card.shadow, gl = st.card.glow, hard = st.card.hardShadow;
  let p = 4;
  if (sh) p = Math.max(p, (sh.blur || 0) * 1.2 + Math.max(Math.abs(sh.x || 0), Math.abs(sh.y || 0)));
  if (gl) p = Math.max(p, (gl.blur || 0) * 1.3);
  if (hard) p = Math.max(p, Math.max(Math.abs(hard.x || 0), Math.abs(hard.y || 0)) + 2);
  return Math.ceil(p * s) + 2;
}

function drawFrame(ctx, st, x, y, w, h, s, accent) {
  const C = st.card;
  const r = (C.radius ?? 12) * s, cut = (C.cut ?? 18) * s;
  if (C.hardShadow) {
    shapePath(ctx, C.shape, x + C.hardShadow.x * s, y + C.hardShadow.y * s, w, h, r, cut);
    ctx.fillStyle = C.hardShadow.color;
    ctx.fill();
  }
  shapePath(ctx, C.shape, x, y, w, h, r, cut);
  setShadow(ctx, C.shadow, s);
  ctx.fillStyle = makeFill(ctx, C.background, x, y, w, h);
  ctx.fill();
  clearShadow(ctx);
  if (C.glow) {
    shapePath(ctx, C.shape, x, y, w, h, r, cut);
    ctx.shadowColor = C.glow.color === 'accent' ? accent : C.glow.color;
    ctx.shadowBlur = C.glow.blur * s;
    ctx.lineWidth = (C.glow.width ?? 2) * s;
    ctx.strokeStyle = C.glow.color === 'accent' ? accent : C.glow.color;
    ctx.stroke();
    clearShadow(ctx);
  }
  ctx.save();
  shapePath(ctx, C.shape, x, y, w, h, r, cut);
  ctx.clip();
  if (C.sheen) {
    const g = ctx.createLinearGradient(0, y, 0, y + h * 0.6);
    g.addColorStop(0, C.sheen);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
  }
  if (C.pattern === 'scanlines') {
    ctx.fillStyle = C.patternColor || 'rgba(255,255,255,0.035)';
    for (let yy = y; yy < y + h; yy += 4 * s) ctx.fillRect(x, yy, w, Math.max(1, s));
  } else if (C.pattern === 'halftone') {
    ctx.fillStyle = C.patternColor || 'rgba(0,0,0,0.12)';
    const step = 9 * s;
    for (let yy = y + h * 0.45; yy < y + h; yy += step) {
      for (let xx = x + w * 0.55; xx < x + w; xx += step) {
        const k = ((xx - (x + w * 0.55)) / (w * 0.45)) * ((yy - (y + h * 0.45)) / (h * 0.55));
        ctx.beginPath(); ctx.arc(xx, yy, Math.max(0.5, step * 0.38 * k), 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  const bar = C.accentBar;
  if (bar && bar.width) {
    const bw = bar.width * s;
    const fill = bar.color === 'accent' || !bar.color ? accent : makeFill(ctx, bar.color, x, y, w, h);
    ctx.fillStyle = fill || accent;
    if (bar.side === 'top') ctx.fillRect(x, y, w, bw);
    else if (bar.side === 'bottom') ctx.fillRect(x, y + h - bw, w, bw);
    else if (bar.side === 'right') ctx.fillRect(x + w - bw, y, bw, h);
    else ctx.fillRect(x, y, bw, h);
  }
  ctx.restore();
  if (C.border && C.border.width) {
    shapePath(ctx, C.shape, x, y, w, h, r, cut);
    ctx.lineWidth = C.border.width * s;
    ctx.strokeStyle = C.border.color === 'accent' ? accent : C.border.color;
    ctx.stroke();
  }
}

function buildCard(st, s, blocks, { maxWidth, minWidth = 0, align = 'left', accent, gaps = {} }) {
  const C = st.card;
  const sctx = scratch();
  const padY = C.padding[0] * s, padX = C.padding[1] * s;
  const bar = C.accentBar && C.accentBar.width ? C.accentBar : null;
  const barSide = bar ? (bar.side || 'left') : null;
  const barW = barSide === 'left' || barSide === 'right' ? bar.width * s : 0;
  const barH = barSide === 'top' || barSide === 'bottom' ? bar.width * s : 0;
  const innerMax = Math.max(80 * s, maxWidth * s - padX * 2 - barW);
  const list = blocks.filter(Boolean);
  const ms = list.map((b) => b.measure(sctx, innerMax));
  const innerW = Math.max(minWidth * s - padX * 2 - barW, ...ms.map((m) => m.w));
  const gapPx = (st.sizes.blockGap ?? 10) * s;
  const innerH = ms.reduce((a, m) => a + m.h, 0) + gapPx * Math.max(0, ms.length - 1) + (gaps.extra || 0) * s;
  const w = Math.ceil(innerW + padX * 2 + barW), h = Math.ceil(innerH + padY * 2 + barH);
  const pad = shadowPad(st, s);
  const canvas = createCanvas(w + pad * 2, h + pad * 2);
  const ctx = canvas.getContext('2d');
  drawFrame(ctx, st, pad, pad, w, h, s, accent || st.colors.accent);
  const x0 = pad + padX + (barSide === 'left' ? barW : 0);
  let y = pad + padY + (barSide === 'top' ? barH : 0);
  list.forEach((b, i) => {
    const bx = align === 'center' ? x0 + (innerW - ms[i].w) / 2 : x0;
    b.draw(ctx, align === 'center' && !b.fullWidth ? bx : x0, y, align === 'center' ? (b.fullWidth ? innerW : ms[i].w) : innerW, ms[i]);
    y += ms[i].h + gapPx;
  });
  return { canvas, w, h, pad };
}

// ---------------------------------------------------------------------------
// Overlay types
// ---------------------------------------------------------------------------
function termCard(ov, st, s) {
  const t = ov.termId ? getTerm(ov.termId) : null;
  if (ov.termId && !t && !ov.text) throw new Error(`${ov.id}: unknown termId "${ov.termId}" (search with: fe term <words>)`);
  const cat = ov.category || t?.category || 'system';
  const catColor = st.categories?.[cat] || st.colors.accent;
  const title = ov.title || t?.term || ov.termId;
  const body = ov.text || localized(t, 'short') || '';
  const input = ov.input !== undefined ? ov.input : t?.input;
  const blocks = [
    chipsBlock(st, s, [{ text: ov.label || categoryLabel(cat), bg: catColor, fg: st.colors.chipText }]),
    headingBlock(st, s, title),
    input ? notationBlock(st, s, input, st.sizes.termNotation) : null,
    body ? richBlock(st, s, body) : null,
  ];
  if (ov.showRelated && t?.related?.length) {
    const names = t.related.map((id) => getTerm(id)?.term || id).slice(0, 4).join(' · ');
    blocks.push(richBlock(st, s, `${tr('related')}: ${names}`, { size: st.sizes.footer, color: st.colors.muted }));
  }
  return buildCard(st, s, blocks, { maxWidth: ov.width || st.widths.term, accent: st.card.accentFromCategory !== false ? catColor : st.colors.accent });
}

function noteCard(ov, st, s) {
  const variant = ov.variant || 'info';
  const v = st.notes?.[variant] || st.notes?.info || { color: st.colors.accent };
  return buildCard(st, s, [
    chipsBlock(st, s, [{ text: ov.label || tr(`note.${variant}`, v.label || 'Note'), bg: v.color, fg: st.colors.chipText }], ov.title),
    ov.text ? richBlock(st, s, ov.text) : null,
  ], { maxWidth: ov.width || st.widths.note, accent: v.color });
}

function textboxCard(ov, st, s) {
  return buildCard(st, s, [
    ov.title ? headingBlock(st, s, ov.title, { size: st.sizes.textboxTitle }) : null,
    ov.text ? richBlock(st, s, ov.text) : null,
    ov.bullets?.length ? bulletsBlock(st, s, ov.bullets) : null,
  ], { maxWidth: ov.width || st.widths.textbox });
}

function notationCard(ov, st, s, env) {
  return buildCard(st, s, [
    ov.label ? headingBlock(st, s, ov.label, { size: st.sizes.notationLabel }) : null,
    notationBlock(st, s, ov.input, ov.iconSize || st.sizes.notation),
    ov.caption ? richBlock(st, s, ov.caption, { size: st.sizes.caption, color: st.colors.muted }) : null,
  ], { maxWidth: ov.width || (env.W * 0.8) / s });
}

function framedataCard(ov, st, s) {
  const cells = [];
  const add = (label, v) => { if (v !== undefined && v !== null && v !== '') cells.push({ label, value: v }); };
  add('Startup', ov.startup); add('Block', ov.block); add('Hit', ov.hit); add('CH', ov.ch); add('Level', ov.level);
  (ov.extra || []).forEach((e) => add(e.label, e.value));
  return buildCard(st, s, [
    chipsBlock(st, s, [{ text: ov.label || tr('framedata.chip'), bg: st.categories?.['frame-data'] || st.colors.accent, fg: st.colors.chipText }], ov.character),
    ov.move ? headingBlock(st, s, ov.move, { size: st.sizes.textboxTitle }) : null,
    ov.input ? notationBlock(st, s, ov.input, st.sizes.termNotation) : null,
    cells.length ? gridBlock(st, s, cells) : null,
    ov.notes ? richBlock(st, s, ov.notes, { size: st.sizes.caption, color: st.colors.muted }) : null,
  ], { maxWidth: ov.width || st.widths.framedata, accent: st.categories?.['frame-data'] });
}

/**
 * Move clip (picture in picture). The card is a frame with a dark "screen" where the video plays: the renderer
 * returns its position as `video` ({x, y, w, h} in canvas px) and the compositor puts the clip there.
 * Attached to a framedata card (env.matchWidth): only the screen and the credit line, as wide as that card (capped).
 */
function videoBlock(st, s, aspect, widthPx, out) {
  return {
    fullWidth: true,
    measure(ctx, maxW) { const w = Math.min(maxW, widthPx); return { w, h: Math.round(w / aspect) }; },
    draw(ctx, x, y, innerW, m) {
      const vx = Math.round(x + (innerW - m.w) / 2), vy = Math.round(y), vw = Math.round(m.w), vh = m.h;
      ctx.fillStyle = '#000'; // the video covers this rect exactly (square corners)
      ctx.fillRect(vx, vy, vw, vh);
      out.video = { x: vx, y: vy, w: vw - (vw % 2), h: vh - (vh % 2) };
    },
  };
}

function clipCard(ov, st, s, env) {
  const aspect = env.clip?.aspect || 16 / 9;
  const attached = !!ov.attach;
  const width = Math.min(attached && env.matchWidth ? env.matchWidth / s : Infinity, ov.width || st.widths.clip || 440);
  const C = st.card, padX = C.padding[1], barW = C.accentBar && /left|right/.test(C.accentBar.side || 'left') ? C.accentBar.width : 0;
  const out = {};
  const card = buildCard(st, s, [
    attached ? null : chipsBlock(st, s, [{ text: tr('clip.chip'), bg: st.categories?.['frame-data'] || st.colors.accent, fg: st.colors.chipText }], ov.label),
    !attached && ov.caption ? richBlock(st, s, ov.caption, { size: st.sizes.caption, color: st.colors.muted }) : null,
    videoBlock(st, s, aspect, (width - padX * 2 - barW) * s, out),
    ov.credit === false ? null : richBlock(st, s, ov.credit || tr('clip.credit'), { size: st.sizes.footer, color: st.colors.muted }),
  ], { maxWidth: width, minWidth: width, accent: st.categories?.['frame-data'] });
  return { ...card, video: out.video };
}

function titleCard(ov, st, s) {
  const variant = ov.variant || 'chapter';
  const T = st.title?.[variant] || {};
  const tst = T.style ? styleFor(st, { styleOverride: T.style }) : st;
  if (variant === 'chapter') {
    const blocks = [
      ov.kicker ? chipsBlock(tst, s, [{ text: ov.kicker, bg: tst.colors.accent, fg: tst.colors.chipText }]) : null,
      headingBlock(tst, s, ov.text, { size: tst.sizes.title, fontKey: 'title', align: 'center' }),
      { ...ruleBlock(tst, s), fullWidth: false },
      ov.subtitle ? richBlock(tst, s, ov.subtitle, { size: tst.sizes.titleSub, color: tst.colors.muted, align: 'center' }) : null,
    ];
    return buildCard(tst, s, blocks, { maxWidth: ov.width || tst.widths.title, align: 'center' });
  }
  if (variant === 'banner') {
    return buildCard(tst, s, [headingBlock(tst, s, ov.text, { size: tst.sizes.banner, fontKey: 'title' }),
      ov.subtitle ? richBlock(tst, s, ov.subtitle, { size: tst.sizes.caption, color: tst.colors.muted }) : null],
    { maxWidth: ov.width || tst.widths.title });
  }
  // lowerthird
  return buildCard(tst, s, [
    headingBlock(tst, s, ov.text, { size: tst.sizes.lowerThird, fontKey: 'title' }),
    ov.subtitle ? richBlock(tst, s, ov.subtitle, { size: tst.sizes.body, color: tst.colors.muted }) : null,
  ], { maxWidth: ov.width || tst.widths.lowerthird });
}

function highlightCard(ov, st, s, env) {
  const H = st.highlight || {};
  const color = ov.color || H.color || st.colors.accent;
  const r = { x: ov.rect.x * env.W, y: ov.rect.y * env.H, w: ov.rect.w * env.W, h: ov.rect.h * env.H };
  const lw = (H.width ?? 4) * s;
  const glow = (H.glow ?? 14) * s;
  const chipH = st.sizes.chipHeight * s;
  const font = fontString(st.fonts.label, st.sizes.label * s);
  const pad = Math.ceil(glow + lw + 4);
  const labelAbove = ov.label ? r.y - chipH - 8 * s > 0 : false;
  const sctx = scratch();
  const labelW = ov.label ? measureChip(sctx, tf(st, ov.label, 'labelTransform'), font, chipH * 0.42) : 0;
  const extraTop = labelAbove ? chipH + 8 * s : 0;
  const extraBottom = ov.label && !labelAbove ? chipH + 8 * s : 0;
  const cw = Math.ceil(Math.max(r.w, labelW) + pad * 2), ch = Math.ceil(r.h + pad * 2 + extraTop + extraBottom);
  const canvas = createCanvas(cw, ch);
  const ctx = canvas.getContext('2d');
  const ox = pad, oy = pad + extraTop;
  ctx.shadowColor = color; ctx.shadowBlur = glow;
  ctx.lineWidth = lw; ctx.strokeStyle = color;
  const shape = ov.shape || H.shape || 'brackets';
  if (shape === 'ellipse') {
    ctx.beginPath(); ctx.ellipse(ox + r.w / 2, oy + r.h / 2, r.w / 2, r.h / 2, 0, 0, Math.PI * 2); ctx.stroke();
  } else if (shape === 'box') {
    ctx.beginPath(); roundRectPath(ctx, ox, oy, r.w, r.h, 6 * s); ctx.stroke();
  } else {
    const L = Math.min(r.w, r.h) * 0.28;
    ctx.beginPath();
    ctx.moveTo(ox, oy + L); ctx.lineTo(ox, oy); ctx.lineTo(ox + L, oy);
    ctx.moveTo(ox + r.w - L, oy); ctx.lineTo(ox + r.w, oy); ctx.lineTo(ox + r.w, oy + L);
    ctx.moveTo(ox + r.w, oy + r.h - L); ctx.lineTo(ox + r.w, oy + r.h); ctx.lineTo(ox + r.w - L, oy + r.h);
    ctx.moveTo(ox + L, oy + r.h); ctx.lineTo(ox, oy + r.h); ctx.lineTo(ox, oy + r.h - L);
    ctx.stroke();
    ctx.globalAlpha = 0.12; ctx.fillStyle = color; ctx.fillRect(ox, oy, r.w, r.h); ctx.globalAlpha = 1;
  }
  clearShadow(ctx);
  if (ov.label) {
    const ly = labelAbove ? pad : oy + r.h + 8 * s;
    drawChip(ctx, ox, ly, chipH, tf(st, ov.label, 'labelTransform'), { font, bg: color, fg: st.colors.chipText, padX: chipH * 0.42 });
  }
  return { canvas, w: cw - pad * 2, h: ch - pad * 2, pad, fixed: { x: r.x, y: r.y - extraTop } };
}

const RENDERERS = { term: termCard, note: noteCard, textbox: textboxCard, notation: notationCard, framedata: framedataCard, clip: clipCard, title: titleCard, highlight: highlightCard };
export const OVERLAY_TYPES = Object.keys(RENDERERS);

/**
 * Render one overlay. env = { style, W, H }. Returns { canvas, w, h, pad, fixed? }
 * (w/h = visible card size; canvas has `pad` px transparent margin for shadows/glow.)
 */
export function renderOverlay(ov, env) {
  const fn = RENDERERS[ov.type];
  if (!fn) throw new Error(`${ov.id}: unknown overlay type "${ov.type}". Use one of: ${OVERLAY_TYPES.join(', ')}`);
  const s = env.H / 1080;
  const st = styleFor(env.style, ov);
  return fn(ov, st, s, env);
}
