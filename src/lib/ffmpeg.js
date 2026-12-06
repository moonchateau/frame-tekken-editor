import path from 'node:path';
import { run, runOk } from './proc.js';
import { ensureDir, log } from './util.js';
import { fmtShort } from './time.js';

export const FFMPEG = process.env.FE_FFMPEG || 'ffmpeg';
export const FFPROBE = process.env.FE_FFPROBE || 'ffprobe';

export async function ffprobe(file) {
  const r = await runOk(FFPROBE, ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file]);
  return JSON.parse(r.stdout);
}

function parseRate(r) {
  if (!r || r === '0/0') return null;
  const [a, b] = String(r).split('/').map(Number);
  return b ? a / b : a;
}

/** Condense ffprobe output into what the pipeline needs. */
export function mediaInfo(probe) {
  const v = (probe.streams || []).find((s) => s.codec_type === 'video' && !(s.disposition && s.disposition.attached_pic));
  const a = (probe.streams || []).find((s) => s.codec_type === 'audio');
  const fps = v ? (parseRate(v.avg_frame_rate) || parseRate(v.r_frame_rate)) : null;
  let rotation = 0;
  if (v) {
    const sd = (v.side_data_list || []).find((d) => d.rotation !== undefined);
    rotation = sd ? Number(sd.rotation) : Number((v.tags && v.tags.rotate) || 0);
  }
  return {
    duration: Number(probe.format?.duration || v?.duration || 0),
    width: v?.width || null,
    height: v?.height || null,
    fps: fps ? Math.round(fps * 1000) / 1000 : null,
    fpsRational: v?.avg_frame_rate || v?.r_frame_rate || null,
    videoCodec: v?.codec_name || null,
    pixFmt: v?.pix_fmt || null,
    audioCodec: a?.codec_name || null,
    audioSampleRate: a ? Number(a.sample_rate) : null,
    audioChannels: a?.channels || null,
    hasAudio: !!a,
    bitrate: Number(probe.format?.bit_rate || 0) || null,
    sizeBytes: Number(probe.format?.size || 0) || null,
    container: probe.format?.format_name || null,
    rotation,
  };
}

export async function ffmpegMajorVersion() {
  const r = await run(FFMPEG, ['-hide_banner', '-version']);
  const m = r.stdout.match(/ffmpeg version (?:n)?(\d+)/);
  return m ? Number(m[1]) : 0;
}

/** Extract one frame at time t (seconds). width: optional downscale. crop: {x,y,w,h} fractions, applied first. */
export async function extractFrame(src, t, out, { width = null, height = null, crop = null } = {}) {
  ensureDir(path.dirname(out));
  const vf = [];
  if (crop) vf.push(`crop=trunc(iw*${crop.w}/2)*2:trunc(ih*${crop.h}/2)*2:trunc(iw*${crop.x}):trunc(ih*${crop.y})`);
  if (width) vf.push(`scale=${width}:-2:flags=lanczos`);
  else if (height) vf.push(`scale=-2:${height}:flags=lanczos`);
  const args = ['-hide_banner', '-loglevel', 'error', '-y', '-ss', String(Math.max(0, t)), '-i', src, '-frames:v', '1'];
  if (vf.length) args.push('-vf', vf.join(','));
  args.push(out);
  await runOk(FFMPEG, args);
  return out;
}

/** 16 kHz mono PCM wav for speech recognition. */
export async function extractAudio(src, out, { rate = 16000 } = {}) {
  ensureDir(path.dirname(out));
  await runOk(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', '-i', src, '-vn', '-ac', '1', '-ar', String(rate), '-c:a', 'pcm_s16le', out]);
  return out;
}

/**
 * Run ffmpeg with machine-readable progress. Prints a line every ~10% so agent logs stay short.
 */
export async function runFfmpegWithProgress(args, { cwd, duration = 0, label = 'ffmpeg' } = {}) {
  const full = ['-hide_banner', '-nostats', '-loglevel', 'error', '-progress', 'pipe:1', ...args];
  let lastPct = -10;
  const started = Date.now();
  const r = await run(FFMPEG, full, {
    cwd,
    onStdoutLine: (line) => {
      const m = line.match(/^out_time_(?:us|ms)=(\d+)/);
      if (m && duration > 0) {
        const sec = Number(m[1]) / 1e6;
        const pct = Math.min(100, Math.floor((sec / duration) * 100));
        if (pct >= lastPct + 10) {
          lastPct = pct - (pct % 10);
          const el = (Date.now() - started) / 1000;
          const speed = el > 0 ? (sec / el).toFixed(2) : '?';
          log.info(`  ${label}: ${String(lastPct).padStart(3)}%  (${fmtShort(sec)} / ${fmtShort(duration)}, ${speed}x realtime)`);
        }
      }
    },
  });
  if (r.code !== 0) {
    const tail = r.stderr.trim().split(/\r?\n/).slice(-20).join('\n');
    throw new Error(`ffmpeg failed (code ${r.code}):\n${tail}`);
  }
  return { seconds: (Date.now() - started) / 1000 };
}

/** Escape a path for use inside an ffmpeg filter option value. */
export function filterPath(p) {
  return p.replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'");
}
