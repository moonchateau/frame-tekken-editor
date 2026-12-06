/** Low-level canvas painting helpers shared by cards and icons. */

/** fill = "#hex" | "rgba(...)" | { gradient: [c1, c2, ...], angle: deg } */
export function makeFill(ctx, fill, x, y, w, h) {
  if (!fill) return null;
  if (typeof fill === 'string') return fill;
  if (fill.gradient) {
    const ang = ((fill.angle ?? 90) * Math.PI) / 180;
    const cx = x + w / 2, cy = y + h / 2;
    const len = (Math.abs(w * Math.cos(ang)) + Math.abs(h * Math.sin(ang))) / 2;
    const g = ctx.createLinearGradient(cx - Math.cos(ang) * len, cy - Math.sin(ang) * len, cx + Math.cos(ang) * len, cy + Math.sin(ang) * len);
    const stops = fill.gradient;
    stops.forEach((c, i) => g.addColorStop(stops.length === 1 ? 0 : i / (stops.length - 1), c));
    return g;
  }
  return fill.color || null;
}

/**
 * Build the card outline path.
 * shape: rounded | sharp | angled (cut corners) | slant (parallelogram) | comic (sharp, used with thick border)
 */
export function shapePath(ctx, shape, x, y, w, h, r = 12, cut = 18) {
  ctx.beginPath();
  switch (shape) {
    case 'angled': {
      const c = Math.min(cut, h / 2, w / 4);
      ctx.moveTo(x, y);
      ctx.lineTo(x + w - c, y);
      ctx.lineTo(x + w, y + c);
      ctx.lineTo(x + w, y + h);
      ctx.lineTo(x + c, y + h);
      ctx.lineTo(x, y + h - c);
      ctx.closePath();
      break;
    }
    case 'slant': {
      const c = Math.min(cut, w / 6);
      ctx.moveTo(x + c, y);
      ctx.lineTo(x + w, y);
      ctx.lineTo(x + w - c, y + h);
      ctx.lineTo(x, y + h);
      ctx.closePath();
      break;
    }
    case 'sharp':
    case 'comic':
      ctx.rect(x, y, w, h);
      break;
    case 'pill':
      roundRectPath(ctx, x, y, w, h, h / 2);
      break;
    default:
      roundRectPath(ctx, x, y, w, h, r);
  }
}

export function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.arcTo(x + w, y, x + w, y + rr, rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
  ctx.lineTo(x + rr, y + h);
  ctx.arcTo(x, y + h, x, y + h - rr, rr);
  ctx.lineTo(x, y + rr);
  ctx.arcTo(x, y, x + rr, y, rr);
  ctx.closePath();
}

export function setShadow(ctx, sh, s = 1) {
  if (!sh) { clearShadow(ctx); return; }
  ctx.shadowColor = sh.color || 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = (sh.blur || 0) * s;
  ctx.shadowOffsetX = (sh.x || 0) * s;
  ctx.shadowOffsetY = (sh.y || 0) * s;
}

export function clearShadow(ctx) {
  ctx.shadowColor = 'rgba(0,0,0,0)';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;
}

/** Pill / chip with centered label. Returns width. */
export function drawChip(ctx, x, y, h, text, { font, bg, fg, padX, radius, border } = {}) {
  ctx.font = font;
  const tw = ctx.measureText(text).width;
  const w = tw + padX * 2;
  ctx.beginPath();
  roundRectPath(ctx, x, y, w, h, radius ?? h / 2);
  if (bg) { ctx.fillStyle = makeFill(ctx, bg, x, y, w, h); ctx.fill(); }
  if (border) { ctx.lineWidth = border.width; ctx.strokeStyle = border.color; ctx.stroke(); }
  ctx.fillStyle = fg;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(text, x + padX, y + h / 2 + h * 0.04);
  return w;
}

export function measureChip(ctx, text, font, padX) {
  ctx.font = font;
  return ctx.measureText(text).width + padX * 2;
}
