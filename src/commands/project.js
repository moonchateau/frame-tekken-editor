import fs from 'node:fs';
import path from 'node:path';
import { resolveProjectDir, projectPaths } from '../lib/paths.js';
import { ensureDir, exists, writeJSON, writeText, readJSON, log, humanBytes, fileSize, mtime, listFiles } from '../lib/util.js';
import { loadProject, emptyEdit, findSource, relToProject } from '../lib/project.js';
import { fmtShort } from '../lib/time.js';
import { ffprobe, mediaInfo } from '../lib/ffmpeg.js';

const BRIEF = `# Brief editing

<!-- Opsional. Diisi oleh kreator. Agent editor membaca file ini lebih dulu. Video dan semua teks di layar: Bahasa Indonesia (istilah Tekken tetap bahasa Inggris). -->

- **Judul / topik video:**
- **Karakter yang tampil:**
- **Target penonton:** <!-- pemula / menengah / high-level -->
- **Style preset:** frame-tekken   <!-- fe styles -->
- **Istilah yang wajib dijelaskan:**
- **Jangan dianotasi:**
- **Catatan tambahan:**
`;

const NOTES = `# Editor notes (written by the agent)

## Video summary
<!-- 3-6 sentences: what the commentary covers, who is playing, the main lessons. -->

## Outline / chapters
<!-- m:ss  Chapter title (write chapter titles in Bahasa Indonesia; Tekken terms stay English) -->

## Terms to explain (first mention)
<!-- m:ss  term-id  why -->

## Open questions for the creator
`;

export async function newProject(slug, opts = {}) {
  const dir = resolveProjectDir(slug);
  const p = projectPaths(dir);
  for (const d of [p.dir, p.footage, p.transcriptDir, p.work, p.output]) ensureDir(d);
  if (opts.source) {
    const src = path.resolve(opts.source);
    if (!exists(src)) throw new Error(`Source not found: ${src}`);
    const dest = path.join(p.footage, path.basename(src));
    if (!exists(dest)) {
      if (opts.move) fs.renameSync(src, dest);
      else if (opts.copy) { log.step(`Copying ${humanBytes(fileSize(src))} → footage/ …`); fs.copyFileSync(src, dest); }
    }
    if (!opts.move && !opts.copy) {
      const project = exists(p.projectJson) ? readJSON(p.projectJson) : {};
      project.source = src; // reference in place (absolute path)
      writeJSON(p.projectJson, project);
    }
  }
  if (!exists(p.brief)) writeText(p.brief, BRIEF);
  if (!exists(p.notes)) writeText(p.notes, NOTES);
  const project = exists(p.projectJson) ? readJSON(p.projectJson) : {};
  project.title = project.title || opts.title || slug;
  project.topic = project.topic || 'Tekken 8';
  project.characters = project.characters || [];
  project.createdAt = project.createdAt || new Date().toISOString();
  project.layout = project.layout || {};
  writeJSON(p.projectJson, project);
  if (!exists(p.editJson)) writeJSON(p.editJson, emptyEdit(opts.style));
  log.ok(`Project ready: ${dir}`);
  const src = findSource(p, project);
  if (src) {
    await probe(slug);
  } else {
    log.info(`Next: put the raw footage in ${p.footage} then run: fe probe ${path.basename(dir)}`);
  }
}

export async function probe(slug) {
  const ctx = await loadProject(slug, { probe: false });
  const m = { ...mediaInfo(await ffprobe(ctx.source)), _source: relToProject(ctx.paths, ctx.source), _sourceSize: fileSize(ctx.source) };
  ctx.project.media = m;
  ctx.project.source = ctx.project.source || relToProject(ctx.paths, ctx.source);
  writeJSON(ctx.paths.projectJson, ctx.project);
  log.ok(`${path.basename(ctx.source)}: ${m.width}x${m.height} @ ${m.fps} fps, ${fmtShort(m.duration)} long, video ${m.videoCodec}, audio ${m.audioCodec || 'none'}, ${humanBytes(m.sizeBytes)}`);
  if (!m.hasAudio) log.warn('No audio stream: transcription is impossible; edit from frames only.');
  if (m.rotation) log.warn(`Video has rotation metadata (${m.rotation}°).`);
}

export async function list() {
  const root = path.dirname(resolveProjectDir('x'));
  if (!exists(root)) { log.info('No projects yet.'); return; }
  const dirs = fs.readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory() && !d.name.startsWith('_') && !d.name.startsWith('.'));
  if (!dirs.length) log.info('No projects yet. Create one: fe new <slug>');
  for (const d of dirs) {
    const p = projectPaths(path.join(root, d.name));
    const pj = exists(p.projectJson) ? readJSON(p.projectJson) : {};
    const ej = exists(p.editJson) ? readJSON(p.editJson) : null;
    log.info(`${d.name.padEnd(28)} ${pj.media ? fmtShort(pj.media.duration).padStart(8) : '   (no footage)'}  overlays: ${ej ? ej.overlays.length : '-'}  transcript: ${exists(p.transcriptJson) ? 'yes' : 'no'}`);
  }
}

function briefFilled(file) {
  if (!exists(file)) return false;
  return fs.readFileSync(file, 'utf8').replace(/<!--[\s\S]*?-->/g, '').split(/\r?\n/)
    .map((l) => l.match(/^- \*\*([^*]+):\*\*\s*(.*)$/)).filter(Boolean)
    .some((m) => m[2].trim() && !/^style preset$/i.test(m[1].trim()));
}

/** Pipeline state + the next suggested command. Agents call this to resume work. */
export async function status(slug) {
  const ctx = await loadProject(slug, { requireSource: false });
  const p = ctx.paths;
  const outs = listFiles(p.output, (f) => f.endsWith('.mp4'));
  const ej = ctx.edit;
  const review = ej ? ej.overlays.filter((o) => o.review).length : 0;
  const val = exists(p.validation) ? readJSON(p.validation) : null;
  const tstat = exists(p.transcribeStatus) ? readJSON(p.transcribeStatus) : null;
  const steps = [
    ['footage', !!ctx.source, ctx.source ? `${path.basename(ctx.source)} ${ctx.media ? `${ctx.media.width}x${ctx.media.height} ${fmtShort(ctx.media.duration)}` : ''}` : `missing → put video in ${p.footage}`],
    ['brief.md', briefFilled(p.brief), 'creator brief (optional, read it first if filled)'],
    ['transcript', exists(p.transcriptJson), exists(p.transcriptJson) ? `${readJSON(p.transcriptJson).segments.length} segments` : (tstat && tstat.state === 'running' ? `RUNNING ${tstat.progress || ''}` : 'fe transcribe')],
    ['scan', exists(p.scanJson) && mtime(p.scanJson) >= mtime(p.transcriptJson), 'term/character/notation hits (fe scan)'],
    ['notes.md', exists(p.notes) && fs.readFileSync(p.notes, 'utf8').replace(/<!--[\s\S]*?-->/g, '').replace(/#.*\n/g, '').trim().length > 0, 'agent summary + outline'],
    ['edit.json', !!ej && ej.overlays.length > 0, ej ? `${ej.overlays.length} overlays, style ${ej.style}${review ? `, ${review} need review` : ''}` : 'missing'],
    ['validated', !!val && val.errors === 0 && mtime(p.validation) >= mtime(p.editJson), val ? `${val.errors} errors, ${val.warnings} warnings (${mtime(p.validation) >= mtime(p.editJson) ? 'current' : 'STALE'})` : 'fe validate'],
    ['rendered', outs.length > 0 && outs.some((o) => mtime(o) >= mtime(p.editJson)), outs.map((o) => path.basename(o)).join(', ') || 'fe render'],
  ];
  log.info(`Project ${ctx.slug} (${ctx.dir})`);
  for (const [k, ok, d] of steps) log.info(`  [${ok ? 'x' : ' '}] ${k.padEnd(11)} ${d}`);
  const next = !ctx.source ? `Put footage in ${p.footage}`
    : !exists(p.transcriptJson) ? `fe transcribe ${ctx.slug}`
    : !(exists(p.scanJson) && mtime(p.scanJson) >= mtime(p.transcriptJson)) ? `fe scan ${ctx.slug}`
    : !(ej && ej.overlays.length) ? `Write notes.md, then fe draft ${ctx.slug} (or author edit.json)`
    : review ? `Review the ${review} overlays flagged review:true in edit.json`
    : !(val && val.errors === 0 && mtime(p.validation) >= mtime(p.editJson)) ? `fe validate ${ctx.slug}`
    : `fe still ${ctx.slug} --cues   then   fe render ${ctx.slug}`;
  log.info(`Next: ${next}`);
}
