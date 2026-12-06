import fs from 'node:fs';
import { setLocale } from '../lib/i18n.js';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { config } from '../lib/paths.js';
import { ensureDir, writeText, log } from '../lib/util.js';
import { overlaySpan, fmtShort } from '../lib/time.js';
import { placeAll, anchorSide, zonesPx, protectPx, ANCHORS } from '../lib/layout.js';
import { runFfmpegWithProgress, extractFrame, ffmpegMajorVersion, ffprobe, mediaInfo } from '../lib/ffmpeg.js';
import { getToolchain } from '../lib/toolchain.js';
import { ensureFonts, fontString } from './fonts.js';
import { prepareIcons } from './icons.js';
import { loadStyle } from './styles.js';
import { renderOverlay } from './cards.js';
import { expandCounter } from '../lib/counter.js';
import { applyMoveRef, ensureClip } from '../lib/moves.js';

const DEFAULT_ANCHOR = {
  term: 'mid-left', note: 'mid-right', textbox: 'top-left', notation: 'mid-right', framedata: 'mid-right', clip: 'mid-right',
  title: { chapter: 'center', lowerthird: 'bottom-left', banner: 'top-center' },
};

/**
 * A framedata card with "clip" gets a move clip overlay attached under it (same time, same anchor).
 * clip: true | { speed, position, width, src, credit }
 */
export function clipForFramedata(ov) {
  const o = typeof ov.clip === 'object' && ov.clip ? ov.clip : {};
  const ref = ov.moveRef ? { character: ov.moveRef.character, input: ov.moveRef.input } : (ov.character && ov.input ? { character: ov.character, input: ov.input } : null);
  const c = { id: `${ov.id}#clip`, type: 'clip', start: ov.start, attach: ov.id, ...o };
  for (const k of ['end', 'duration', 'anchor', 'animation', 'style']) if (ov[k] !== undefined && c[k] === undefined) c[k] = ov[k];
  if (!c.src) c.moveRef = ref;
  return c;
}

const probeCache = new Map();
/** Resolve the video file of a clip overlay (downloads a move clip once) and probe it. */
async function resolveClip(ov, ctx) {
  let file;
  if (ov.src) {
    file = path.resolve(ctx.dir, ov.src);
    if (!fs.existsSync(file)) throw new Error(`clip src not found: ${ov.src}`);
  } else if (ov.moveVideo) {
    file = await ensureClip(ov.charId, ov.moveVideo);
  } else throw new Error('clip needs "moveRef" (character + input) or "src" (a video file in the project)');
  if (!probeCache.has(file)) probeCache.set(file, mediaInfo(await ffprobe(file)));
  const m = probeCache.get(file);
  if (!m.width || !m.duration) throw new Error(`clip has no video: ${file}`);
  return { file, aspect: m.width / m.height, duration: m.duration };
}

export function defaultAnchor(ov, edit) {
  const pick = (a) => (a && typeof a === 'object' && !('x' in a) ? a[ov.variant || 'chapter'] : a);
  return pick(edit?.defaults?.anchors?.[ov.type]) || pick(DEFAULT_ANCHOR[ov.type]) || 'mid-left';
}

/**
 * Render every overlay card and place it on a W x H frame.
 * Returns { items:[{id, ov, start, end, x, y, w, h, card, png?}], warnings, errors, style, zones }
 */
export async function planOverlays(ctx, { W, H, from = 0, to = Infinity, write = false } = {}) {
  ensureFonts();
  await prepareIcons();
  const edit = ctx.edit;
  if (!edit) throw new Error(`No edit.json in ${ctx.dir}. Create one with: fe draft ${ctx.slug}  (or write it by hand, see docs/EDIT-SCHEMA.md)`);
  setLocale(edit.locale);
  const style = loadStyle(edit.style || config().defaultStyle);
  const items = [], errors = [];
  // counters expand into frame-exact highlight steps (one focus box per counted moment)
  const counterColors = { tornado: style.counter?.tornadoColor, over: style.counter?.overColor };
  const expanded = [];
  for (const ov0 of edit.overlays || []) {
    // framedata "clip": the move's clip plays in a small window attached to the card
    const group = !ov0.disabled && ov0.type === 'framedata' && ov0.clip ? [ov0, clipForFramedata(ov0)] : [ov0];
    for (let ov of group) {
      if (!ov.disabled && ov.moveRef) { // fill frame data / move name from the move list (knowledge/tekken8/moves)
        const r = applyMoveRef(ov);
        if (r.error) { errors.push({ id: ov.id, msg: r.error }); continue; }
        ov = r.ov;
      }
      if (!ov.disabled && ov.type === 'clip') {
        try { ov = { ...ov, _clip: await resolveClip(ov, ctx) }; } catch (e) { errors.push({ id: ov.id, msg: e.message }); continue; }
      }
      expanded.push(ov);
    }
  }
  const expanded0 = expanded.splice(0);
  for (const ov of expanded0) {
    if (ov.disabled || ov.type !== 'counter') { expanded.push(ov); continue; }
    try { expanded.push(...expandCounter(ov, Object.fromEntries(Object.entries(counterColors).filter(([, v]) => v)))); }
    catch (e) { errors.push({ id: ov.id, msg: e.message }); }
  }
  const cardW = new Map();
  for (const ov of expanded) {
    if (ov.disabled) continue;
    let span;
    try { span = overlaySpan(ov); } catch (e) { errors.push({ id: ov.id, msg: e.message }); continue; }
    if (span.end <= from || span.start >= to) continue;
    let card;
    const env = { style, W, H, clip: ov._clip, matchWidth: ov.attach ? cardW.get(ov.attach) : undefined };
    try { card = renderOverlay(ov, env); } catch (e) { errors.push({ id: ov.id, msg: e.message }); continue; }
    cardW.set(ov.id, card.w);
    items.push({
      id: ov.id, ov, start: span.start, end: span.end, w: card.w, h: card.h,
      anchor: ov.anchor || defaultAnchor(ov, edit), fixed: card.fixed, allowHud: ov.allowHud || ov.type === 'highlight', card,
      attach: ov.attach, position: ov.position,
      video: ov._clip && card.video ? { ...card.video, file: ov._clip.file, duration: ov._clip.duration, speed: Number(ov.speed) || 1 } : null,
    });
  }
  const timed = protectPx(edit.protect, W, H).filter((z) => z.end > from && z.start < to);
  const { placed, warnings, zones } = placeAll(items, W, H, ctx.layout, timed);
  if (write) {
    ensureDir(ctx.paths.cards);
    for (const f of fs.readdirSync(ctx.paths.cards)) if (f.endsWith('.png')) fs.unlinkSync(path.join(ctx.paths.cards, f));
    placed.forEach((p, i) => {
      const file = path.join(ctx.paths.cards, `${String(i + 1).padStart(3, '0')}_${String(p.id).replace(/[^\w.-]/g, '_')}.png`);
      fs.writeFileSync(file, p.card.canvas.toBuffer('image/png'));
      p.png = file;
    });
  }
  return { items: placed, warnings, errors, style, zones };
}

function animOf(it, edit, style) {
  return it.ov.animation || edit?.defaults?.animation || style.animation?.default || 'fade';
}

/** Build the ffmpeg filtergraph text. Inputs: 0 = footage, 1..N = card PNGs (same order as items), then the clip
 * videos (N+1.., same order as the items that have one). */
export function buildGraph(plan, { from = 0, s = 1, baseFilter = null, finalFormat = 'yuv420p', edit }) {
  const lines = [];
  let cur = '[0:v]';
  if (baseFilter) { lines.push(`[0:v]${baseFilter}[base]`); cur = '[base]'; }
  const A = plan.style.animation || {};
  let nextVideo = plan.items.length + 1;
  plan.items.forEach((it, i) => {
    const idx = i + 1;
    const S = Math.max(0, it.start - from), E = it.end - from, dur = E - S;
    const anim = animOf(it, edit, plan.style);
    const entering = it.start >= from;
    const fi = anim === 'none' ? 0 : Math.min(A.in ?? 0.25, dur / 3);
    const fo = anim === 'none' ? 0 : Math.min(A.out ?? 0.2, dur / 3);
    let chain = `[${idx}:v]format=rgba`;
    if (fi > 0 && entering) chain += `,fade=t=in:st=0:d=${fi.toFixed(3)}:alpha=1`;
    if (fo > 0) chain += `,fade=t=out:st=${(dur - fo).toFixed(3)}:d=${fo.toFixed(3)}:alpha=1`;
    chain += `,setpts=PTS-STARTPTS+${S.toFixed(3)}/TB[c${idx}]`;
    lines.push(chain);
    const X = it.x - it.card.pad, Y = it.y - it.card.pad;
    let xe = String(X), ye = String(Y);
    if ((anim === 'slide' || anim === 'pop') && fi > 0 && entering) {
      const D = Math.round((anim === 'pop' ? (A.popDistance ?? 24) : (A.slideDistance ?? 60)) * s);
      const p = `pow(max(0,1-(t-${S.toFixed(3)})/${fi.toFixed(3)}),3)`;
      const side = anim === 'pop' ? 'bottom' : (it.fixed ? 'bottom' : anchorSide(it.anchor));
      if (side === 'left') xe = `${X}-${D}*${p}`;
      else if (side === 'right') xe = `${X}+${D}*${p}`;
      else if (side === 'top') ye = `${Y}-${D}*${p}`;
      else ye = `${Y}+${D}*${p}`;
    }
    const out = `[v${idx}]`;
    lines.push(`${cur}[c${idx}]overlay=x='${xe}':y='${ye}':eval=frame:eof_action=pass:enable='between(t,${S.toFixed(3)},${E.toFixed(3)})'${out}`);
    cur = out;
    if (it.video) { // the move clip plays in the card's screen, looped, with the card's fades
      const v = it.video, vi = nextVideo++;
      let vc = `[${vi}:v]setpts=(PTS-STARTPTS)/${v.speed},scale=${v.w}:${v.h}:flags=bicubic,format=yuva420p`;
      if (fi > 0 && entering) vc += `,fade=t=in:st=0:d=${fi.toFixed(3)}:alpha=1`;
      if (fo > 0) vc += `,fade=t=out:st=${(dur - fo).toFixed(3)}:d=${fo.toFixed(3)}:alpha=1`;
      vc += `,setpts=PTS+${S.toFixed(3)}/TB[m${idx}]`;
      lines.push(vc);
      lines.push(`${cur}[m${idx}]overlay=x='(${xe})+${v.x}':y='(${ye})+${v.y}':eval=frame:eof_action=pass:enable='between(t,${S.toFixed(3)},${E.toFixed(3)})'[w${idx}]`);
      cur = `[w${idx}]`;
    }
  });
  lines.push(`${cur}format=${finalFormat}[vout]`);
  return lines.join(';\n') + '\n';
}

export async function resolveEncoder(name) {
  const cfg = config().render;
  let enc = name || cfg.encoder || 'auto';
  if (enc === 'auto') {
    const tc = await getToolchain();
    enc = tc.capabilities?.bestEncoder || 'x264';
  }
  return enc;
}

function encoderArgs(enc, { preview, crf, preset }) {
  const cfg = config().render;
  switch (enc) {
    case 'qsv':
      return { args: ['-c:v', 'h264_qsv', '-preset', preview ? 'veryfast' : (preset || cfg.qsv.preset), '-global_quality', String(crf ?? (preview ? 28 : cfg.qsv.globalQuality))], fmt: 'nv12' };
    case 'nvenc':
      return { args: ['-c:v', 'h264_nvenc', '-preset', preview ? 'p2' : (preset || cfg.nvenc.preset), '-rc', 'vbr', '-cq', String(crf ?? (preview ? 28 : cfg.nvenc.cq)), '-b:v', '0'], fmt: 'yuv420p' };
    case 'amf':
      return { args: ['-c:v', 'h264_amf', '-quality', preview ? 'speed' : 'quality', '-rc', 'cqp', '-qp_i', String(crf ?? 20), '-qp_p', String((crf ?? 20) + 2)], fmt: 'yuv420p' };
    default:
      return { args: ['-c:v', 'libx264', '-preset', preview ? 'veryfast' : (preset || cfg.x264.preset), '-crf', String(crf ?? (preview ? 26 : cfg.x264.crf)), '-pix_fmt', 'yuv420p'], fmt: 'yuv420p' };
  }
}

/**
 * Render the edited video (or a range of it).
 * opts: { from, to, out, encoder, height, preview, crf, preset }
 */
export async function renderVideo(ctx, opts = {}) {
  const media = ctx.media;
  if (!media?.width) throw new Error('Footage has no video stream / not probed.');
  const from = Math.max(0, opts.from || 0);
  const to = Math.min(opts.to ?? media.duration, media.duration);
  if (to <= from) throw new Error(`Empty range ${from}..${to}`);
  let W = media.width, H = media.height, baseFilter = null;
  if (opts.height && opts.height !== media.height) {
    H = opts.height;
    W = Math.round((media.width * H) / media.height / 2) * 2;
    baseFilter = `scale=${W}:${H}:flags=bicubic`;
  }
  const plan = await planOverlays(ctx, { W, H, from, to, write: true });
  if (plan.errors.length) throw new Error('Cannot render, overlay errors:\n' + plan.errors.map((e) => `  ${e.id}: ${e.msg}`).join('\n'));
  plan.warnings.forEach((w) => log.warn(w.msg));

  const enc = await resolveEncoder(opts.encoder);
  const { args: vargs, fmt } = encoderArgs(enc, opts);
  const graph = buildGraph(plan, { from, s: H / 1080, baseFilter, finalFormat: fmt, edit: ctx.edit });
  ensureDir(ctx.paths.renderWork);
  const graphFile = path.join(ctx.paths.renderWork, opts.preview ? 'graph-preview.txt' : 'graph.txt');
  writeText(graphFile, graph);

  const fps = media.fpsRational && media.fpsRational !== '0/0' ? media.fpsRational : String(media.fps || 60);
  const rel = (p) => path.relative(ctx.dir, p).split(path.sep).join('/');
  const args = ['-y'];
  if (from > 0) args.push('-ss', from.toFixed(3));
  if (to < media.duration || from > 0) args.push('-t', (to - from).toFixed(3));
  args.push('-i', ctx.source);
  for (const it of plan.items) {
    const dur = it.end - Math.max(it.start, from);
    args.push('-loop', '1', '-framerate', fps, '-t', dur.toFixed(3), '-i', rel(it.png));
  }
  for (const it of plan.items.filter((x) => x.video)) {
    const dur = it.end - Math.max(it.start, from);
    args.push('-stream_loop', '-1', '-t', (dur / it.video.speed + 0.1).toFixed(3), '-i', rel(it.video.file));
  }
  const major = await ffmpegMajorVersion();
  args.push(...(major >= 7 ? ['-/filter_complex', rel(graphFile)] : ['-filter_complex_script', rel(graphFile)]));
  args.push('-map', '[vout]', '-map', '0:a?', ...vargs);
  const partial = from > 0 || to < media.duration;
  if (config().render.audio === 'copy' && !opts.preview && !partial) args.push('-c:a', 'copy');
  else args.push('-c:a', 'aac', '-b:a', opts.preview ? '128k' : '192k');
  args.push('-movflags', '+faststart', opts.out);
  ensureDir(path.dirname(opts.out));
  writeText(path.join(ctx.paths.renderWork, opts.preview ? 'command-preview.txt' : 'command.txt'), ['ffmpeg', ...args].map((a) => (/[\s;']/.test(a) ? `"${a}"` : a)).join(' ') + '\n');
  log.step(`Rendering ${plan.items.length} overlays, ${fmtShort(to - from)} of footage, ${W}x${H}, encoder ${enc} → ${rel(opts.out)}`);
  const r = await runFfmpegWithProgress(args, { cwd: ctx.dir, duration: to - from, label: opts.preview ? 'preview' : 'render' });
  return { out: opts.out, seconds: r.seconds, overlays: plan.items.length, encoder: enc, plan };
}

// ---------------------------------------------------------------------------
// Stills (fast visual QA for agents: a frame with the overlays composited)
// ---------------------------------------------------------------------------
export function drawZones(cctx, layout, W, H, items = [], timed = []) {
  const Z = zonesPx(layout, W, H);
  const s = H / 1080;
  cctx.save();
  cctx.lineWidth = 3 * s;
  cctx.font = `700 ${Math.round(20 * s)}px sans-serif`;
  const box = (r, color, label) => {
    cctx.fillStyle = color.replace('1)', '0.18)');
    cctx.fillRect(r.x, r.y, r.w, r.h);
    cctx.strokeStyle = color;
    cctx.setLineDash([10 * s, 6 * s]);
    cctx.strokeRect(r.x, r.y, r.w, r.h);
    cctx.setLineDash([]);
    cctx.fillStyle = color;
    cctx.fillText(label, r.x + 8 * s, r.y + 24 * s);
  };
  if (Z.hud.h) box(Z.hud, 'rgba(255,80,80,1)', 'HUD (keep clear)');
  if (Z.facecam) box(Z.facecam, 'rgba(80,160,255,1)', 'FACECAM (keep clear)');
  Z.avoid.forEach((a) => box(a, 'rgba(255,200,0,1)', a.name));
  timed.forEach((a) => box(a, 'rgba(255,90,220,1)', `protect: ${a.name}`));
  // 10% grid with labels to help estimate normalized coordinates
  cctx.strokeStyle = 'rgba(255,255,255,0.25)';
  cctx.lineWidth = 1;
  cctx.fillStyle = 'rgba(255,255,255,0.8)';
  cctx.font = `${Math.round(15 * s)}px sans-serif`;
  for (let i = 1; i < 10; i++) {
    cctx.beginPath(); cctx.moveTo((W * i) / 10, 0); cctx.lineTo((W * i) / 10, H); cctx.stroke();
    cctx.beginPath(); cctx.moveTo(0, (H * i) / 10); cctx.lineTo(W, (H * i) / 10); cctx.stroke();
    cctx.fillText(`x${i / 10}`, (W * i) / 10 + 3, H - 6);
    cctx.fillText(`y${i / 10}`, 3, (H * i) / 10 - 4);
  }
  for (const it of items) {
    cctx.strokeStyle = 'rgba(0,255,140,0.9)';
    cctx.strokeRect(it.x, it.y, it.w, it.h);
    cctx.fillStyle = 'rgba(0,255,140,0.9)';
    cctx.fillText(it.id, it.x + 4, it.y + it.h + 16 * s);
  }
  cctx.restore();
  return ANCHORS;
}

/**
 * Composite stills at the given times. One plan for all times (identical placement to the video render).
 * opts: { height=1080, zones=false, outDir, names? }  Returns [{ t, file, active:[ids] }]
 */
export async function renderStills(ctx, times, { height = 1080, zones = false, outDir, names = [] } = {}) {
  const media = ctx.media;
  const H = Math.min(height, media.height);
  const W = Math.round((media.width * H) / media.height / 2) * 2;
  const plan = ctx.edit ? await planOverlays(ctx, { W, H }) : { items: [], warnings: [], errors: [] };
  ensureDir(outDir);
  const results = [];
  for (let i = 0; i < times.length; i++) {
    const t = times[i];
    const framePath = path.join(outDir, `_frame_${i}.png`);
    await extractFrame(ctx.source, t, framePath, { height: H });
    const img = await loadImage(framePath);
    const canvas = createCanvas(W, H);
    const c = canvas.getContext('2d');
    c.drawImage(img, 0, 0, W, H);
    const active = plan.items.filter((it) => it.start <= t && it.end > t);
    for (const it of active) {
      c.drawImage(it.card.canvas, it.x - it.card.pad, it.y - it.card.pad);
      if (it.video) { // the clip frame playing at time t (looped)
        const v = it.video;
        const off = Math.min(((t - it.start) * v.speed) % v.duration, Math.max(0, v.duration - 0.05));
        const vf = path.join(outDir, `_clip_${i}.png`);
        await extractFrame(v.file, off, vf, { width: v.w });
        c.drawImage(await loadImage(vf), it.x - it.card.pad + v.x, it.y - it.card.pad + v.y, v.w, v.h);
        fs.unlinkSync(vf);
      }
    }
    if (zones) drawZones(c, ctx.layout, W, H, active, (plan.zones?.timed || []).filter((z) => z.start <= t && z.end > t));
    const s = H / 1080;
    c.font = fontString({ family: ['Consolas', 'Inter'], weight: 700 }, 22 * s);
    const label = `${fmtShort(t)}${active.length ? '  ' + active.map((a) => a.id).join(', ') : ''}`;
    const tw = c.measureText(label).width;
    c.fillStyle = 'rgba(0,0,0,0.65)';
    c.fillRect(0, H - 34 * s, tw + 20 * s, 34 * s);
    c.fillStyle = '#fff';
    c.textBaseline = 'middle';
    c.fillText(label, 10 * s, H - 17 * s);
    const file = path.join(outDir, names[i] || `still_${String(t.toFixed(2)).replace('.', '_')}s.png`);
    fs.writeFileSync(file, canvas.toBuffer('image/png'));
    fs.unlinkSync(framePath);
    results.push({ t, file, active: active.map((a) => a.id) });
  }
  return { results, plan };
}
