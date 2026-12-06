import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { P, ROOT, config, cacheDir } from '../lib/paths.js';
import { exists, mtime, writeJSON, readJSON, log, listFiles, ensureDir } from '../lib/util.js';
import { loadProject } from '../lib/project.js';
import { extractAudio, FFMPEG, filterPath } from '../lib/ffmpeg.js';
import { run } from '../lib/proc.js';
import { getToolchain } from '../lib/toolchain.js';
import { asrPrompt, getCharacter } from '../lib/glossary.js';
import { normalizeTranscript, writeTranscriptFiles, readSubtitleFile, parseSubtitles } from '../lib/transcript.js';
import { fmtShort } from '../lib/time.js';

async function ensureAudio(ctx) {
  if (exists(ctx.paths.audio) && mtime(ctx.paths.audio) >= mtime(ctx.source)) return ctx.paths.audio;
  log.step('Extracting 16 kHz mono audio…');
  await extractAudio(ctx.source, ctx.paths.audio);
  return ctx.paths.audio;
}

function setStatus(ctx, obj) { writeJSON(ctx.paths.transcribeStatus, { ...obj, updatedAt: new Date().toISOString() }); }

async function viaFasterWhisper(ctx, tc, opts) {
  if (!tc.python?.packages?.faster_whisper) throw new Error('faster-whisper not available (fe doctor). Install: pip install faster-whisper, or use --engine ffmpeg.');
  const cfg = config().transcribe;
  const model = opts.model || cfg.model;
  const out = path.join(ctx.paths.transcriptDir, 'raw_faster_whisper.json');
  const names = (ctx.project.characters || []).map((c) => getCharacter(c)?.short || c);
  const args = [path.join(P.tools, 'transcribe_fw.py'), '--audio', ctx.paths.audio, '--out', out, '--model', model,
    '--language', opts.language || cfg.language, '--compute-type', cfg.computeType, '--beam-size', String(cfg.beamSize),
    '--threads', String(Math.max(1, os.cpus().length - 2)), '--prompt', opts.noPrompt ? '' : asrPrompt(names)];
  if (cfg.vad) args.push('--vad');
  const env = { HF_HOME: process.env.HF_HOME || path.join(cacheDir(), 'huggingface'), PYTHONIOENCODING: 'utf-8' };
  log.step(`faster-whisper (${model}, CPU int8) — this can take a while for long footage. Progress:`);
  setStatus(ctx, { state: 'running', engine: 'faster-whisper', model });
  let lastPct = -10;
  const total = ctx.media.duration;
  const r = await run(tc.python.cmd, args, {
    env,
    onStderrLine: (line) => {
      const m = line.match(/^PROGRESS ([\d.]+) ([\d.]+)/);
      if (m) {
        const pct = Math.floor((Number(m[1]) / (Number(m[2]) || total)) * 100);
        if (pct >= lastPct + 10) { lastPct = pct - (pct % 10); log.info(`  transcribe: ${lastPct}% (${fmtShort(Number(m[1]))})`); setStatus(ctx, { state: 'running', engine: 'faster-whisper', model, progress: `${lastPct}%` }); }
      } else if (/^MODEL_LOADED/.test(line)) log.info(`  ${line.toLowerCase().replace('_', ' ')}`);
    },
  });
  if (r.code !== 0) {
    setStatus(ctx, { state: 'failed', engine: 'faster-whisper', error: r.stderr.slice(-2000) });
    throw new Error(`faster-whisper failed:\n${r.stderr.trim().split(/\r?\n/).slice(-12).join('\n')}`);
  }
  return readJSON(out);
}

async function viaFfmpegWhisper(ctx, tc, opts) {
  const cfg = config().transcribe;
  const dir = path.join(cacheDir(), 'whisper');
  const want = opts.ggml || cfg.ggmlModel;
  const models = listFiles(dir, (f) => f.endsWith('.bin'));
  const model = models.find((m) => path.basename(m) === want) || models[0];
  if (!model) throw new Error(`No ggml model in ${dir}. Run: fe models --ggml small`);
  ensureDir(ctx.paths.transcriptDir);
  const dest = path.join(ctx.paths.transcriptDir, 'raw_ffmpeg_whisper.srt');
  if (exists(dest)) fs.unlinkSync(dest);
  const rel = (p) => { const r = path.relative(ROOT, p); return path.isAbsolute(r) ? filterPath(r) : r.split(path.sep).join('/'); };
  const af = `whisper=model=${rel(model)}:language=${opts.language || cfg.language}:queue=20:destination=${rel(dest)}:format=srt`;
  log.step(`ffmpeg whisper filter (${path.basename(model)})…`);
  setStatus(ctx, { state: 'running', engine: 'ffmpeg-whisper', model: path.basename(model) });
  const r = await run(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-nostats', '-i', ctx.paths.audio, '-af', af, '-f', 'null', '-'], { cwd: ROOT });
  if (r.code !== 0) { setStatus(ctx, { state: 'failed', engine: 'ffmpeg-whisper', error: r.stderr.slice(-2000) }); throw new Error(`ffmpeg whisper failed:\n${r.stderr.slice(-1500)}`); }
  const parsed = parseSubtitles(fs.readFileSync(dest, 'utf8'));
  return { ...parsed, engine: 'ffmpeg-whisper', model: path.basename(model) };
}

export async function transcribe(slug, opts = {}) {
  const ctx = await loadProject(slug);
  if (!ctx.media.hasAudio) throw new Error('Footage has no audio stream.');
  if (exists(ctx.paths.transcriptJson) && !opts.force) {
    log.ok(`Transcript exists: ${path.relative(ctx.dir, ctx.paths.transcriptTxt)} (use --force to redo)`);
    return;
  }
  const tc = await getToolchain();
  let engine = opts.engine || config().transcribe.engine;
  if (engine === 'auto') engine = tc.capabilities.transcribeFasterWhisper ? 'faster-whisper' : (tc.capabilities.transcribeFfmpegWhisper ? 'ffmpeg' : null);
  if (!engine) throw new Error('No transcription engine. Install faster-whisper (pip install faster-whisper) or use ffmpeg with --enable-whisper + fe models --ggml small. Or import an existing SRT: fe import-transcript <slug> file.srt');
  await ensureAudio(ctx);
  const t0 = Date.now();
  const raw = engine === 'faster-whisper' ? await viaFasterWhisper(ctx, tc, opts) : await viaFfmpegWhisper(ctx, tc, opts);
  const tr = normalizeTranscript(raw, { duration: ctx.media.duration });
  writeTranscriptFiles(ctx.paths, tr);
  setStatus(ctx, { state: 'done', engine: tr.engine, model: tr.model, segments: tr.segments.length, seconds: Math.round((Date.now() - t0) / 1000) });
  log.ok(`Transcript: ${tr.segments.length} segments in ${Math.round((Date.now() - t0) / 1000)}s → transcript/transcript.txt (read this), transcript.json (word timings), transcript.srt`);
  log.info(`Next: fe scan ${ctx.slug}`);
}

export async function importTranscript(slug, file, opts = {}) {
  const ctx = await loadProject(slug, { requireSource: false });
  const raw = readSubtitleFile(path.resolve(file));
  const tr = normalizeTranscript(raw, { engine: opts.engine || 'imported' });
  writeTranscriptFiles(ctx.paths, tr);
  log.ok(`Imported ${tr.segments.length} segments from ${path.basename(file)}${raw.segments?.[0]?.words ? '' : ' (word timings estimated from segment timing)'}`);
}
