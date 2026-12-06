import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { loadProject } from '../lib/project.js';
import { extractFrame } from '../lib/ffmpeg.js';
import { ensureDir, log } from '../lib/util.js';
import { fmtShort, fmtPrecise, parseTime } from '../lib/time.js';
import { fontString } from '../render/fonts.js';
import { renderStills } from '../render/compose.js';

async function pool(items, n, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); }
  }));
  return out;
}

/**
 * Contact sheets: a grid of timestamped thumbnails, so an agent can "watch" the footage cheaply.
 * opts: { every (s), from, to, cols, rows, width (thumb px), crop "x,y,w,h" (fractions: zoom on the fighters) }
 * With --every under 0.1 s the labels show hundredths (frame-level timing, e.g. to find a wall-splat contact frame).
 */
export async function sheet(slug, opts = {}) {
  const ctx = await loadProject(slug);
  const every = Number(opts.every || 20);
  const from = opts.from ? parseTime(opts.from) : 0;
  const to = Math.min(opts.to ? parseTime(opts.to) : ctx.media.duration, ctx.media.duration - 0.05);
  const cols = Number(opts.cols || 4), rows = Number(opts.rows || 4);
  const tw = Number(opts.width || 480);
  let crop = null;
  if (opts.crop) {
    const [x, y, w, h] = String(opts.crop).split(',').map(Number);
    if ([x, y, w, h].some((v) => !Number.isFinite(v)) || x < 0 || y < 0 || w <= 0 || h <= 0 || x + w > 1.001 || y + h > 1.001) throw new Error('--crop must be x,y,w,h fractions of the frame, e.g. 0.4,0.1,0.5,0.7');
    crop = { x, y, w, h };
  }
  const fmtT = every < 0.1 ? fmtPrecise : fmtShort;
  const times = [];
  for (let k = 0; from + k * every <= to + 1e-9; k++) times.push(Math.round((from + k * every) * 1000) / 1000);
  if (!times.length) throw new Error('No frames in range.');
  const tmp = ensureDir(path.join(ctx.paths.frames, '_sheet_tmp'));
  log.step(`Extracting ${times.length} frames (every ${every}s)…`);
  const files = await pool(times, 4, (t, k) => extractFrame(ctx.source, t, path.join(tmp, `f${k}.jpg`), { width: tw, crop }));
  const first = await loadImage(files[0]);
  const th = Math.round((first.height * tw) / first.width);
  const per = cols * rows;
  ensureDir(ctx.paths.sheets);
  const outs = [];
  for (let page = 0; page * per < files.length; page++) {
    const chunk = files.slice(page * per, page * per + per);
    const r = Math.ceil(chunk.length / cols);
    const canvas = createCanvas(cols * tw, r * th);
    const c = canvas.getContext('2d');
    c.fillStyle = '#000'; c.fillRect(0, 0, canvas.width, canvas.height);
    for (let k = 0; k < chunk.length; k++) {
      const img = await loadImage(chunk[k]);
      const x = (k % cols) * tw, y = Math.floor(k / cols) * th;
      c.drawImage(img, x, y, tw, th);
      const label = fmtT(times[page * per + k]);
      c.font = fontString({ family: ['Consolas', 'Inter'], weight: 700 }, Math.max(14, tw / 22));
      const w = c.measureText(label).width + 12;
      c.fillStyle = 'rgba(0,0,0,0.7)'; c.fillRect(x, y, w, Math.max(14, tw / 22) + 10);
      c.fillStyle = '#ffd400'; c.textBaseline = 'top'; c.fillText(label, x + 6, y + 5);
      c.strokeStyle = '#000'; c.strokeRect(x, y, tw, th);
    }
    const out = path.join(ctx.paths.sheets, `sheet_${String(page + 1).padStart(3, '0')}_${fmtT(times[page * per]).replace(/[:.]/g, '-')}.jpg`);
    fs.writeFileSync(out, canvas.toBuffer('image/jpeg', 85));
    outs.push(out);
  }
  fs.rmSync(tmp, { recursive: true, force: true });
  log.ok(`${outs.length} contact sheet(s) in ${path.relative(ctx.dir, ctx.paths.sheets)}:`);
  outs.forEach((o) => log.info('  ' + o));
}

/** Single raw frame (optionally with layout zones + 10% grid drawn on top). */
export async function frame(slug, opts = {}) {
  const ctx = await loadProject(slug);
  const t = parseTime(opts.at ?? 0);
  const outDir = ensureDir(ctx.paths.frames);
  if (opts.zones) {
    const { results } = await renderStills({ ...ctx, edit: null }, [t], { outDir, zones: true, names: [`zones_${t.toFixed(2).replace('.', '_')}s.png`] });
    log.ok(results[0].file);
    log.info('Red = HUD band, blue = facecam (from project.json "layout"). Adjust layout.facecam {x,y,w,h} (fractions) if the box does not match the real camera.');
    return;
  }
  const out = path.join(outDir, `frame_${t.toFixed(2).replace('.', '_')}s.png`);
  await extractFrame(ctx.source, t, out, { height: opts.height ? Number(opts.height) : (ctx.media.height > 1080 ? 1080 : null) });
  log.ok(out);
}
