/**
 * fe hits <slug> --from <t> --to <t>
 *
 * Finds the frames where hits land, for frame-exact counters:
 *  1. hit candidates from the practice-mode HUD (lib/hits.js), printed with a strength score
 *  2. HUD readout sheets: the combo counter + defender HEALTH every 0.05 s with exact time labels.
 *     Reading "3 Hit Combo -> 4 Hit Combo" on the sheet confirms (or corrects) each candidate.
 * Splats/wall contact don't change the HUD: use `fe sheet --every 0.05 --crop ...` around the hit for those.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { config } from '../lib/paths.js';
import { loadProject } from '../lib/project.js';
import { FFMPEG, extractFrame } from '../lib/ffmpeg.js';
import { ensureDir, writeJSON, deepMerge, log } from '../lib/util.js';
import { parseTime, fmtPrecise } from '../lib/time.js';
import { DEFAULT_HUD, hudFor, detectHits, groupHits } from '../lib/hits.js';
import { fontString } from '../render/fonts.js';

const MAX_RANGE = 180; // seconds per run (memory: every frame of the HUD regions is kept)

/** Run ffmpeg and split its raw video output into frames of `frameSize` bytes. */
function readFrames(args, frameSize) {
  return new Promise((resolve, reject) => {
    const ff = spawn(FFMPEG, ['-hide_banner', '-loglevel', 'error', ...args], { windowsHide: true });
    const frames = [];
    let pend = Buffer.alloc(0), err = '';
    ff.stdout.on('data', (d) => {
      pend = pend.length ? Buffer.concat([pend, d]) : d;
      let off = 0;
      while (pend.length - off >= frameSize) { frames.push(Buffer.from(pend.subarray(off, off + frameSize))); off += frameSize; }
      pend = Buffer.from(pend.subarray(off));
    });
    ff.stderr.on('data', (d) => { err += d; });
    ff.on('error', reject);
    ff.on('close', (code) => (code === 0 ? resolve(frames) : reject(new Error(`ffmpeg failed (${code}): ${err.trim().split(/\r?\n/).slice(-5).join('\n')}`))));
  });
}

const px = (r, W, H) => {
  const x = Math.max(0, Math.round(r.x * W)), y = Math.max(0, Math.round(r.y * H));
  return { x, y, w: Math.max(2, Math.min(W - x, Math.round(r.w * W))), h: Math.max(2, Math.min(H - y, Math.round(r.h * H))) };
};

/** Grayscale pixels of each HUD region, every frame of the range. */
async function hudSeries(ctx, rois, from, to) {
  const { width: W, height: H } = ctx.media;
  const R = Object.entries(rois).map(([name, r]) => ({ name, ...px(r, W, H) }));
  const Hm = Math.max(...R.map((r) => r.h));
  const TW = R.reduce((a, r) => a + r.w, 0);
  const fc = `[0:v]format=gray,split=${R.length}${R.map((_, i) => `[s${i}]`).join('')};`
    + R.map((r, i) => `[s${i}]crop=${r.w}:${r.h}:${r.x}:${r.y},pad=${r.w}:${Hm}:0:0[c${i}]`).join(';')
    + (R.length > 1 ? `;${R.map((_, i) => `[c${i}]`).join('')}hstack=inputs=${R.length}[out]` : ';[c0]null[out]');
  const frames = await readFrames(['-ss', from.toFixed(3), '-t', (to - from).toFixed(3), '-i', ctx.source,
    '-filter_complex', fc, '-map', '[out]', '-f', 'rawvideo', 'pipe:1'], TW * Hm);
  const series = {};
  let ox = 0;
  for (const r of R) {
    series[r.name] = frames.map((f) => {
      const v = new Uint8Array(r.w * r.h);
      for (let y = 0; y < r.h; y++) f.copy(v, y * r.w, y * TW + ox, y * TW + ox + r.w);
      return v;
    });
    ox += r.w;
  }
  return series;
}

/** HUD readout sheets: combo counter + health crops every `every` s, labelled, candidates outlined. */
async function hudSheets(ctx, sheetCrops, from, to, every, hits, outDir) {
  const { width: W, height: H } = ctx.media;
  const TW = 240;
  const crops = Object.values(sheetCrops).map((r) => px(r, W, H));
  const hs = crops.map((c) => Math.round((c.h * TW) / c.w / 2) * 2);
  const TH = hs.reduce((a, b) => a + b, 0);
  const fc = `[0:v]fps=${(1 / every).toFixed(4)},split=${crops.length}${crops.map((_, i) => `[s${i}]`).join('')};`
    + crops.map((c, i) => `[s${i}]crop=${c.w}:${c.h}:${c.x}:${c.y},scale=${TW}:${hs[i]}[c${i}]`).join(';')
    + (crops.length > 1 ? `;${crops.map((_, i) => `[c${i}]`).join('')}vstack=inputs=${crops.length},format=rgba[out]` : ';[c0]format=rgba[out]');
  const frames = await readFrames(['-ss', from.toFixed(3), '-t', (to - from).toFixed(3), '-i', ctx.source,
    '-filter_complex', fc, '-map', '[out]', '-f', 'rawvideo', 'pipe:1'], TW * TH * 4);
  const cols = 10, rowsPerPage = 8, per = cols * rowsPerPage, LH = 24;
  const font = fontString({ family: ['Consolas', 'Inter'], weight: 700 }, 17);
  const marked = new Map();
  for (const h of hits) {
    const k = Math.round((h.t - from) / every);
    if (k >= 0 && k < frames.length) marked.set(k, h);
  }
  const files = [];
  for (let p = 0; p * per < frames.length; p++) {
    const chunk = frames.slice(p * per, p * per + per);
    const canvas = createCanvas(cols * TW, Math.ceil(chunk.length / cols) * (TH + LH));
    const c = canvas.getContext('2d');
    c.fillStyle = '#000'; c.fillRect(0, 0, canvas.width, canvas.height);
    chunk.forEach((buf, j) => {
      const k = p * per + j;
      const x = (j % cols) * TW, y = Math.floor(j / cols) * (TH + LH);
      const img = c.createImageData(TW, TH);
      img.data.set(buf);
      c.putImageData(img, x, y + LH);
      const h = marked.get(k);
      c.fillStyle = h ? (h.strength === 'strong' ? '#E20049' : '#B45309') : '#222';
      c.fillRect(x, y, TW, LH);
      c.font = font; c.textBaseline = 'middle'; c.fillStyle = h ? '#fff' : '#ffd400';
      c.fillText(`${fmtPrecise(from + k * every)}${h ? `  HIT? ${h.score}` : ''}`, x + 6, y + LH / 2);
      if (h) { c.strokeStyle = c.fillStyle = h.strength === 'strong' ? '#E20049' : '#B45309'; c.lineWidth = 4; c.strokeRect(x + 2, y + 2, TW - 4, TH + LH - 4); }
      c.strokeStyle = '#000'; c.lineWidth = 1; c.strokeRect(x, y, TW, TH + LH);
    });
    const f = path.join(outDir, `hud_${fmtPrecise(from).replace(/[:.]/g, '-')}_p${p + 1}.jpg`);
    fs.writeFileSync(f, canvas.toBuffer('image/jpeg', 90));
    files.push(f);
  }
  return files;
}

/** A frame with the HUD regions drawn, to check (and calibrate) them on new footage. */
async function showRois(ctx, hud, t, outDir) {
  const tmp = path.join(outDir, '_roi_frame.png');
  await extractFrame(ctx.source, t, tmp);
  const img = await loadImage(tmp);
  const W = img.width, H = img.height;
  const canvas = createCanvas(W, H);
  const c = canvas.getContext('2d');
  c.drawImage(img, 0, 0);
  c.lineWidth = 3; c.font = '700 18px sans-serif';
  const draw = (r, color, label) => { const p = px(r, W, H); c.strokeStyle = c.fillStyle = color; c.strokeRect(p.x, p.y, p.w, p.h); c.fillText(label, p.x, p.y + p.h + 18); };
  Object.entries(hud.sheet).forEach(([k, r]) => draw(r, 'rgba(255,212,0,0.9)', `sheet:${k}`));
  Object.entries(hud.rois).forEach(([k, r]) => draw(r, 'rgba(0,255,140,1)', k));
  const out = path.join(outDir, `rois_${fmtPrecise(t).replace(/[:.]/g, '-')}.png`);
  fs.writeFileSync(out, canvas.toBuffer('image/png'));
  fs.unlinkSync(tmp);
  return out;
}

export const _hudSeries = hudSeries; // for tests/evaluation

export async function hits(slug, opts = {}) {
  const ctx = await loadProject(slug);
  const media = ctx.media;
  const cfg = deepMerge(deepMerge({ hud: DEFAULT_HUD, side: 'p1', threshold: 3, every: 0.05 }, config().hits || {}), ctx.project.hits || {});
  const side = opts.side || cfg.side;
  const hud = hudFor(side, cfg.hud);
  const outDir = ensureDir(path.join(ctx.paths.work, 'hits'));

  if (opts.showRois) {
    const t = parseTime(opts.at ?? opts.from ?? 0);
    const f = await showRois(ctx, hud, t, outDir);
    log.ok(f);
    log.info('Green = detection regions (HUD numbers), yellow = sheet crops. If they miss the numbers, set "hits": { "hud": { "rois": {...}, "sheet": {...} } } in project.json (fractions), or --side p2 when the attacker is on the right.');
    return;
  }
  if (opts.from === undefined || opts.to === undefined) throw new Error('Give a range: fe hits <slug> --from 1:02 --to 1:06 (max 3 minutes; a combo demo is usually 3-10 s).');
  const from = Math.max(0, parseTime(opts.from));
  const to = Math.min(parseTime(opts.to), media.duration);
  if (to - from < 0.3) throw new Error('Range too short.');
  if (to - from > MAX_RANGE) throw new Error(`Range is ${Math.round(to - from)} s; max ${MAX_RANGE} s per run. Split it.`);
  const fps = media.fps || 60;
  const threshold = Number(opts.threshold ?? cfg.threshold);

  log.step(`Reading the HUD ${fmtPrecise(from)}–${fmtPrecise(to)} (${side === 'p2' ? 'attacker on the right' : 'attacker on the left'})…`);
  const series = await hudSeries(ctx, hud.rois, from, to);
  const found = detectHits(series, { fps, from, threshold });
  const groups = groupHits(found);

  const every = Number(opts.every ?? cfg.every);
  let sheets = [];
  if (opts.sheet !== false) {
    if ((to - from) / every > 400) log.warn(`Sheet skipped: ${Math.round((to - from) / every)} tiles. Use a range under ${Math.floor(400 * every)} s, or --every 0.1.`);
    else sheets = await hudSheets(ctx, hud.sheet, from, to, every, found, outDir);
  }
  const result = { slug: ctx.slug, from, to, fps, side, threshold, createdAt: new Date().toISOString(), hits: found, sheets: sheets.map((f) => path.relative(ctx.dir, f)) };
  const jsonFile = path.join(outDir, `hits_${fmtPrecise(from).replace(/[:.]/g, '-')}.json`);
  writeJSON(jsonFile, result);

  if (!found.length) log.warn('No hit candidates. Check the regions with: fe hits <slug> --show-rois --at <time during a combo>');
  else {
    log.ok(`${found.length} hit candidate(s) in ${groups.length} group(s) (strong ≥ 4.5, weak ≥ ${threshold}). Candidates, not facts: confirm on the HUD sheet.`);
    groups.forEach((g, gi) => {
      log.info(`  group ${gi + 1}`);
      g.forEach((h) => log.info(`    ${fmtPrecise(h.t).padStart(8)}  ${h.t.toFixed(3).padStart(8)}s  ${h.strength.padEnd(6)} ${String(h.score).padStart(4)}  (${Object.entries(h.parts).map(([k, v]) => `${k} ${v}`).join(', ')})`));
    });
  }
  sheets.forEach((f) => log.info(`HUD sheet: ${f}`));
  log.info(`JSON: ${path.relative(process.cwd(), jsonFile)}`);
  log.info('Confirm every candidate on the HUD sheet: a hit is where the combo count or HEALTH number changes. Candidates can be early/late by 1-3 frames, can be health resets after a combo (HEALTH jumps up), or extra damage ticks without a new hit. Real hits can be missed: read the sheet, not just the list.');

  if (opts.counter) {
    const steps = found.filter((h) => h.strength === 'strong' || opts.weak).map((h) => ({ at: Math.round(h.t * 100) / 100 }));
    const skeleton = { id: String(opts.counter), type: 'counter', rect: { x: 0.45, y: 0.2, w: 0.25, h: 0.5 }, labels: { hit: 'Hit {n}' }, steps, end: Math.round((to + 0.5) * 100) / 100 };
    log.info('Counter skeleton (set rect around the character, fix kinds/labels, remove steps that are not hits):');
    console.log(JSON.stringify(skeleton, null, 2));
  }
  return result;
}
