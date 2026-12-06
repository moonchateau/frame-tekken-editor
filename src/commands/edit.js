import fs from 'node:fs';
import { t as tr, localized } from '../lib/i18n.js';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { config } from '../lib/paths.js';
import { writeJSON, writeText, ensureDir, log } from '../lib/util.js';
import { loadProject } from '../lib/project.js';
import { validateProject } from '../lib/validate.js';
import { fmtShort, fmtChapter, parseTime, overlaySpan } from '../lib/time.js';
import { renderStills, renderVideo } from '../render/compose.js';
import { getTerm } from '../lib/glossary.js';
import { expandCounter } from '../lib/counter.js';

export async function validate(slug, { quiet = false } = {}) {
  const ctx = await loadProject(slug);
  const r = await validateProject(ctx);
  writeJSON(ctx.paths.validation, { at: new Date().toISOString(), errors: r.errors.length, warnings: r.warnings.length, details: r });
  if (!quiet || r.errors.length) {
    r.errors.forEach((e) => log.err(`${e.id ? e.id + ': ' : ''}${e.msg}`));
    r.warnings.forEach((w) => log.warn(`${w.id ? w.id + ': ' : ''}${w.msg}`));
    r.info.forEach((i) => log.info(`ℹ ${i.msg}`));
  }
  const msg = `${r.stats.active ?? 0} active overlays: ${r.errors.length} errors, ${r.warnings.length} warnings`;
  if (r.errors.length) { log.err(msg); process.exitCode = 1; } else log.ok(msg);
  return r;
}

/**
 * Composite preview stills.
 *  --at 75.2[,90,1:32]  specific times
 *  --cues               one still per overlay (at 60% of its duration; counters: one per step) + a QA grid
 */
export async function still(slug, opts = {}) {
  const ctx = await loadProject(slug);
  let times = [], names = [];
  if (opts.cues || opts.ids) {
    const ids = opts.ids ? String(opts.ids).split(',') : null;
    for (const ov of ctx.edit?.overlays || []) {
      if (ov.disabled || (ids && !ids.includes(ov.id))) continue;
      if (ov.type === 'counter') { // one still per step, so every label and box position gets checked
        for (const st of expandCounter(ov)) {
          times.push(Math.min(st.start + (st.end - st.start) * 0.5, ctx.media.duration - 0.05));
          names.push(`cue_${st.id.replace(/[^\w.-]/g, '_')}.png`);
        }
        continue;
      }
      const sp = overlaySpan(ov);
      times.push(Math.min(sp.start + (sp.end - sp.start) * 0.6, ctx.media.duration - 0.05));
      names.push(`cue_${ov.id.replace(/[^\w.-]/g, '_')}.png`);
    }
  } else if (opts.at !== undefined) {
    times = String(opts.at).split(',').map((t) => parseTime(t.trim()));
  } else throw new Error('Use --at <time[,time…]> or --cues');
  if (!times.length) throw new Error('Nothing to render.');
  const outDir = ensureDir(ctx.paths.stills);
  log.step(`Rendering ${times.length} still(s)…`);
  const { results, plan } = await renderStills(ctx, times, { outDir, zones: !!opts.zones, names, height: Number(opts.height || 1080) });
  plan.errors.forEach((e) => log.err(`${e.id}: ${e.msg}`));
  plan.warnings.forEach((w) => log.warn(w.msg));
  if (opts.cues && results.length > 1) {
    const cols = 3, tw = 640;
    const imgs = await Promise.all(results.map((r) => loadImage(r.file)));
    const th = Math.round((imgs[0].height * tw) / imgs[0].width);
    const per = 12;
    for (let p = 0; p * per < imgs.length; p++) {
      const chunk = imgs.slice(p * per, p * per + per);
      const canvas = createCanvas(cols * tw, Math.ceil(chunk.length / cols) * th);
      const c = canvas.getContext('2d');
      chunk.forEach((im, k) => c.drawImage(im, (k % cols) * tw, Math.floor(k / cols) * th, tw, th));
      const f = path.join(outDir, `cues_grid_${String(p + 1).padStart(2, '0')}.jpg`);
      fs.writeFileSync(f, canvas.toBuffer('image/jpeg', 88));
      log.ok(`QA grid: ${f}`);
    }
  }
  results.forEach((r) => log.info(`  ${fmtShort(r.t)}  ${r.file}${r.active.length ? '  [' + r.active.join(', ') + ']' : ''}`));
}

function outName(ctx, suffix) {
  const base = (ctx.project.title || ctx.slug).replace(/[^\w.-]+/g, '_').slice(0, 60);
  return path.join(ctx.paths.output, `${base}${suffix}.mp4`);
}

export async function preview(slug, opts = {}) {
  const ctx = await loadProject(slug);
  const v = await validateProject(ctx);
  if (v.errors.length) { v.errors.forEach((e) => log.err(`${e.id || ''} ${e.msg}`)); throw new Error('Fix validation errors first (fe validate).'); }
  const from = opts.from !== undefined ? parseTime(opts.from) : 0;
  const to = opts.to !== undefined ? parseTime(opts.to) : Math.min(ctx.media.duration, from + 60);
  const out = opts.out ? path.resolve(opts.out) : outName(ctx, `_preview_${fmtShort(from).replace(/[:.]/g, '-')}`);
  const r = await renderVideo(ctx, { from, to, out, preview: true, height: Number(opts.height || config().render.previewHeight), encoder: opts.encoder });
  log.ok(`Preview ${fmtShort(to - from)} → ${r.out} (${r.seconds.toFixed(0)}s)`);
}

export async function render(slug, opts = {}) {
  const ctx = await loadProject(slug);
  const v = await validateProject(ctx);
  if (v.errors.length) { v.errors.forEach((e) => log.err(`${e.id || ''} ${e.msg}`)); throw new Error('Fix validation errors first (fe validate).'); }
  const review = (ctx.edit.overlays || []).filter((o) => o.review && !o.disabled).length;
  if (review && !opts.allowReview) throw new Error(`${review} overlays still have review:true. Check them and remove the flag, or pass --allow-review.`);
  const from = opts.from !== undefined ? parseTime(opts.from) : 0;
  const to = opts.to !== undefined ? parseTime(opts.to) : ctx.media.duration;
  const out = opts.out ? path.resolve(opts.out) : outName(ctx, opts.from !== undefined || opts.to !== undefined ? `_part_${fmtShort(from).replace(/[:.]/g, '-')}` : '_edited');
  const r = await renderVideo(ctx, { from, to, out, encoder: opts.encoder, crf: opts.crf !== undefined ? Number(opts.crf) : undefined, preset: opts.preset, height: opts.height ? Number(opts.height) : null });
  // companion files: chapters + glossary of explained terms (for the YouTube description)
  const titles = (ctx.edit.overlays || []).filter((o) => o.type === 'title' && (o.variant || 'chapter') === 'chapter' && !o.disabled).map((o) => ({ t: overlaySpan(o).start, text: o.text }));
  if (titles.length) {
    if (titles[0].t > 0.5) titles.unshift({ t: 0, text: tr('intro') });
    writeText(out.replace(/\.mp4$/, '.chapters.txt'), titles.map((c) => `${fmtChapter(c.t)} ${c.text}`).join('\n') + '\n');
  }
  const terms = [...new Set((ctx.edit.overlays || []).filter((o) => o.type === 'term' && !o.disabled).map((o) => o.termId || o.title))];
  if (terms.length) {
    const lines = terms.map((id) => { const t = getTerm(id); return t ? `- **${t.term}**: ${localized(t, 'short')}` : `- ${id}`; });
    writeText(out.replace(/\.mp4$/, '.terms.md'), `# ${tr('terms.title')}\n\n${lines.join('\n')}\n`);
  }
  log.ok(`Rendered ${r.overlays} overlays → ${r.out} in ${Math.round(r.seconds)}s (${r.encoder})`);
}
