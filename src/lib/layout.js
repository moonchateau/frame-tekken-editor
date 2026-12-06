/**
 * Screen layout for Tekken 8 footage with a bottom-center facecam.
 *
 *  ┌────────────────────────────────────────────────┐
 *  │ P1 HEALTH / HEAT   [TIMER]   P2 HEALTH / HEAT   │  <- HUD band (hudTop), never covered
 *  ├────────────────────────────────────────────────┤
 *  │ top-left           top-center         top-right │
 *  │                                                │
 *  │ mid-left             center           mid-right │
 *  │                                                │
 *  │ bottom-left      bottom-center     bottom-right │
 *  │                 ┌────────────┐                 │
 *  │                 │  FACECAM   │                 │  <- facecam rect, never covered
 *  └─────────────────┴────────────┴─────────────────┘
 */

import { parseTime } from './time.js';

export const ANCHORS = ['top-left', 'top-center', 'top-right', 'mid-left', 'center', 'mid-right', 'bottom-left', 'bottom-center', 'bottom-right'];

export function zonesPx(L, W, H) {
  const fc = L.facecam ? { x: L.facecam.x * W, y: L.facecam.y * H, w: L.facecam.w * W, h: L.facecam.h * H, name: 'facecam' } : null;
  const hud = { x: 0, y: 0, w: W, h: (L.hudTop || 0) * H, name: 'hud' };
  const avoid = (L.avoid || []).map((r, i) => ({ x: r.x * W, y: r.y * H, w: r.w * W, h: r.h * H, name: r.name || `avoid${i + 1}` }));
  return { facecam: fc, hud, avoid, all: [hud, fc, ...avoid].filter((z) => z && z.w > 0 && z.h > 0) };
}

export function intersects(a, b, pad = 0) {
  return a.x < b.x + b.w + pad && a.x + a.w + pad > b.x && a.y < b.y + b.h + pad && a.y + a.h + pad > b.y;
}

function anchorPos(anchor, w, h, W, H, L, Z) {
  const m = (L.margin ?? 0.025) * Math.min(W, H) * 1.0;
  const gap = (L.gap ?? 0.012) * H;
  const top = Z.hud.h + gap;
  const midY = Math.max(top, H * 0.47 - h / 2);
  const fc = Z.facecam;
  switch (anchor) {
    case 'top-left': return { x: m, y: top, dir: 1 };
    case 'top-center': return { x: (W - w) / 2, y: top, dir: 1 };
    case 'top-right': return { x: W - m - w, y: top, dir: 1 };
    case 'mid-left': return { x: m, y: midY, dir: 1 };
    case 'mid-right': return { x: W - m - w, y: midY, dir: 1 };
    case 'center': return { x: (W - w) / 2, y: Math.max(top, (H - h) / 2 - H * 0.04), dir: 1 };
    case 'bottom-left': return { x: m, y: H - m - h, dir: -1 };
    case 'bottom-right': return { x: W - m - w, y: H - m - h, dir: -1 };
    case 'bottom-center': {
      const x = (W - w) / 2;
      const y = fc && x < fc.x + fc.w && x + w > fc.x ? fc.y - gap - h : H - m - h;
      return { x, y, dir: -1 };
    }
    default: return { x: m, y: midY, dir: 1 };
  }
}

const MIRROR = {
  'top-left': ['top-right'], 'top-right': ['top-left'], 'mid-left': ['mid-right'], 'mid-right': ['mid-left'],
  'bottom-left': ['bottom-right'], 'bottom-right': ['bottom-left'], 'top-center': ['top-left', 'top-right'],
  center: ['mid-left', 'mid-right'], 'bottom-center': ['bottom-left', 'bottom-right'],
};

/** Which side the card enters from (for slide animations). */
export function anchorSide(anchor) {
  if (typeof anchor === 'object') return anchor.x < 0.4 ? 'left' : anchor.x > 0.6 ? 'right' : 'bottom';
  if (String(anchor).endsWith('left')) return 'left';
  if (String(anchor).endsWith('right')) return 'right';
  if (String(anchor).startsWith('top')) return 'top';
  return 'bottom';
}

/** edit.json "protect" zones (frame fractions + time span) → px rects. */
export function protectPx(protect, W, H) {
  return (protect || []).map((r, i) => ({ x: r.x * W, y: r.y * H, w: r.w * W, h: r.h * H, start: parseTime(r.start), end: parseTime(r.end), name: r.name || `protect${i + 1}` }));
}

const overlapsTime = (a, b) => a.start < b.end - 0.05 && a.end > b.start + 0.05;

/**
 * Place cards. items: [{ id, start, end, w, h, anchor, fixed?:{x,y}, allowHud? }] (w/h = card body px)
 * timed: [{ name, x, y, w, h, start, end }] px rects kept clear only while they are active (edit.json "protect":
 * the character or UI being talked about).
 * Fixed items (highlights) are placed first, so every card avoids a highlight that is on screen at the same time:
 * the highlight marks what the narrator is talking about.
 * Cards that overlap in time with the same screen area are stacked (top/mid anchors downward,
 * bottom anchors upward).
 * Items with `attach: <id>` (a move clip under its framedata card) go right against that card: `position` below
 * (default), above or beside, then the other two; if none fits they are placed like any card.
 * Returns { placed: [{...item, x, y}], warnings: [] }.
 */
export function placeAll(items, W, H, L, timed = []) {
  const Z = zonesPx(L, W, H);
  const gap = (L.gap ?? 0.012) * H;
  const placed = [];
  const warnings = [];
  const sorted0 = items.slice().sort((a, b) => a.start - b.start);
  // attached items right after their card, so nothing else takes the slot next to it
  const sorted = sorted0.filter((it) => !it.attach || !sorted0.some((p) => p.id === it.attach));
  for (const it of sorted0) {
    if (!it.attach) continue;
    const k = sorted.findIndex((p) => p.id === it.attach);
    if (k >= 0) sorted.splice(k + 1 + sorted.slice(k + 1).filter((p) => p.attach === it.attach).length, 0, it);
  }
  for (const it of sorted) {
    if (it.fixed) placed.push({ ...it, x: Math.round(it.fixed.x), y: Math.round(it.fixed.y) });
  }
  for (const it of sorted) {
    if (it.fixed) continue;
    let base;
    if (it.anchor && typeof it.anchor === 'object') base = { x: it.anchor.x * W, y: it.anchor.y * H, dir: it.anchor.y > 0.55 ? -1 : 1 };
    else base = anchorPos(it.anchor || 'mid-left', it.w, it.h, W, H, L, Z);
    const forbidden = [...Z.all.filter((z) => !(it.allowHud && z.name === 'hud')), ...timed.filter((z) => overlapsTime(z, it))];
    const concurrent = placed.filter((p) => overlapsTime(p, it));
    // try the anchor slot, then stack away from it; mid/center anchors search both directions
    const search = (bs, anchor) => {
      const twoWay = typeof anchor === 'string' && (anchor.startsWith('mid') || anchor === 'center');
      const offsets = twoWay ? [0, 1, -1, 2, -2, 3, -3] : [0, 1, 2, 3, 4, 5, 6];
      // also try snapping right next to each concurrent card (finer than whole card heights)
      const snaps = concurrent.flatMap((p) => [p.y + p.h + gap, p.y - gap - it.h]);
      const cands = [...offsets.map((k) => bs.y + bs.dir * k * (it.h + gap)), ...snaps];
      for (const y of cands) {
        const cand = { x: bs.x, y, w: it.w, h: it.h };
        if (cand.y < 0 || cand.y + cand.h > H) continue;
        if (forbidden.some((z) => intersects(cand, z))) continue;
        if (concurrent.some((p) => intersects(cand, p, gap * 0.5))) continue;
        return cand;
      }
      return null;
    };
    let chosen = null;
    const parent = it.attach ? placed.find((p) => p.id === it.attach) : null;
    if (parent) {
      const right = parent.x + parent.w / 2 > W / 2;
      const ax = right ? parent.x + parent.w - it.w : parent.x; // aligned to the card's outer edge
      const slots = {
        below: { x: ax, y: parent.y + parent.h + gap },
        above: { x: ax, y: parent.y - gap - it.h },
        beside: { x: right ? parent.x - gap - it.w : parent.x + parent.w + gap, y: parent.y },
      };
      const order = [it.position || 'below', 'below', 'above', 'beside'].filter((v, i, a) => slots[v] && a.indexOf(v) === i);
      for (const k of order) {
        const cand = { ...slots[k], w: it.w, h: it.h };
        if (cand.x < 0 || cand.y < 0 || cand.x + cand.w > W || cand.y + cand.h > H) continue;
        if (forbidden.some((z) => intersects(cand, z))) continue;
        if (concurrent.some((p) => p.id !== parent.id && intersects(cand, p, gap * 0.5))) continue;
        chosen = cand; break;
      }
    }
    if (!chosen) chosen = search(base, it.anchor);
    // side blocked (e.g. a protect zone or highlight around the character): try the other side of the frame
    if (!chosen && typeof it.anchor === 'string') {
      for (const alt of MIRROR[it.anchor] || []) {
        chosen = search(anchorPos(alt, it.w, it.h, W, H, L, Z), alt);
        if (chosen) break;
      }
    }
    if (!chosen) {
      chosen = { x: base.x, y: base.y };
      const hitsZone = forbidden.find((z) => intersects({ ...chosen, w: it.w, h: it.h }, z));
      const hitsCard = concurrent.find((p) => intersects({ ...chosen, w: it.w, h: it.h }, p));
      if (hitsZone) warnings.push({ id: it.id, code: 'zone-overlap', msg: `${it.id} overlaps the ${hitsZone.name} area at anchor ${JSON.stringify(it.anchor)} (card ${Math.round(it.w)}x${Math.round(it.h)}px). Shorten text, set a smaller "width", or move it.` });
      if (hitsCard && it.attach) warnings.push({ id: it.id, code: 'card-overlap', msg: `the clip of ${it.attach} has no room next to its card (below, above or beside) and overlaps ${hitsCard.id}. Set "clip": { "position": ... } or a smaller "width", move or shorten the other cards, or drop the clip.` });
      else if (hitsCard) warnings.push({ id: it.id, code: 'card-overlap', msg: hitsCard.ov?.type === 'highlight'
        ? `${it.id} covers highlight ${hitsCard.id} (what the narrator is talking about). Change anchor, width or timing.`
        : `${it.id} overlaps ${hitsCard.id} on screen while both are visible. Change anchor or timing.` });
    }
    chosen.x = Math.round(Math.max(0, Math.min(W - it.w, chosen.x)));
    chosen.y = Math.round(Math.max(0, Math.min(H - it.h, chosen.y)));
    placed.push({ ...it, x: chosen.x, y: chosen.y });
  }
  return { placed, warnings, zones: { ...Z, timed } };
}
