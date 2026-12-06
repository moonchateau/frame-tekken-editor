import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { run, which } from './proc.js';
import { P, ROOT, cacheDir } from './paths.js';
import { readJSON, writeJSON, exists, listFiles } from './util.js';
import { FFMPEG, FFPROBE } from './ffmpeg.js';

function freeBytes(p) {
  try {
    const s = fs.statfsSync(p);
    return s.bavail * s.bsize;
  } catch { return null; }
}

async function testEncoder(enc) {
  const r = await run(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=black:s=320x240:d=0.3',
    '-c:v', enc, '-f', 'null', '-'], { timeoutMs: 20000 });
  return r.code === 0;
}

async function detectPython() {
  for (const cmd of ['python', 'py', 'python3']) {
    const r = await run(cmd, ['--version']);
    if (r.code === 0) {
      const version = (r.stdout + r.stderr).trim().replace(/^Python\s*/i, '');
      const probe = await run(cmd, ['-c', [
        'import json, importlib.util as u',
        'out={}',
        "for m in ['faster_whisper','ctranslate2','whisper','torch','numpy','PIL','cv2','scenedetect','onnxruntime']:",
        '    out[m]=bool(u.find_spec(m))',
        'try:',
        '    import faster_whisper; out["faster_whisper_version"]=faster_whisper.__version__',
        'except Exception: pass',
        'try:',
        '    import ctranslate2; out["ct2_cuda_devices"]=ctranslate2.get_cuda_device_count()',
        'except Exception: pass',
        'print(json.dumps(out))',
      ].join('\n')]);
      let packages = {};
      try { packages = JSON.parse(probe.stdout.trim().split(/\r?\n/).pop()); } catch { /* ignore */ }
      return { cmd, path: await which(cmd), version, packages };
    }
  }
  return null;
}

async function detectGpus() {
  if (process.platform === 'win32') {
    const r = await run('powershell', ['-NoProfile', '-Command',
      'Get-CimInstance Win32_VideoController | Select-Object Name,DriverVersion | ConvertTo-Json -Compress']);
    try {
      const j = JSON.parse(r.stdout);
      return (Array.isArray(j) ? j : [j]).map((g) => ({ name: g.Name, driver: g.DriverVersion }));
    } catch { return []; }
  }
  const r = await run('nvidia-smi', ['--query-gpu=name,driver_version', '--format=csv,noheader']);
  return r.code === 0 ? r.stdout.trim().split(/\r?\n/).map((l) => ({ name: l.split(',')[0].trim(), driver: l.split(',')[1]?.trim() })) : [];
}

/** Full detection. Takes ~5-15 s (encoder tests). */
export async function detectToolchain() {
  const tc = { detectedAt: new Date().toISOString(), platform: `${process.platform} ${os.release()}`, arch: process.arch };
  tc.cpu = { model: os.cpus()[0]?.model?.trim(), threads: os.cpus().length };
  tc.ramGB = Math.round(os.totalmem() / 1024 ** 3 * 10) / 10;
  tc.node = { version: process.version, path: process.execPath };

  const ffPath = await which(FFMPEG);
  if (ffPath || FFMPEG !== 'ffmpeg') {
    const v = await run(FFMPEG, ['-hide_banner', '-version']);
    const filters = (await run(FFMPEG, ['-hide_banner', '-filters'])).stdout;
    const encoders = (await run(FFMPEG, ['-hide_banner', '-encoders'])).stdout;
    const has = (txt, name) => new RegExp(`\\s${name}\\s`).test(txt);
    const encList = ['libx264', 'libx265', 'h264_qsv', 'hevc_qsv', 'h264_nvenc', 'h264_amf', 'h264_mf', 'libsvtav1'].filter((e) => has(encoders, e));
    const working = {};
    for (const e of ['h264_qsv', 'h264_nvenc', 'h264_amf']) if (encList.includes(e)) working[e] = await testEncoder(e);
    tc.ffmpeg = {
      path: ffPath,
      version: (v.stdout.match(/ffmpeg version (\S+)/) || [])[1] || null,
      major: Number(((v.stdout.match(/ffmpeg version n?(\d+)/) || [])[1]) || 0),
      filters: Object.fromEntries(['whisper', 'drawtext', 'subtitles', 'ass', 'overlay', 'xfade', 'loudnorm', 'scdet'].map((f) => [f, has(filters, f)])),
      encoders: encList,
      hwEncodersWorking: working,
    };
  } else tc.ffmpeg = null;
  tc.ffprobe = { path: await which(FFPROBE) };

  tc.python = await detectPython();
  tc.gpus = await detectGpus();
  tc.git = { path: await which('git') };
  tc.imagemagick = { path: await which('magick') };

  const ggmlDir = path.join(cacheDir(), 'whisper');
  tc.whisperGgmlModels = listFiles(ggmlDir, (f) => f.endsWith('.bin')).map((f) => path.basename(f));
  tc.notationAssets = listFiles(P.notationAssets, (f) => /\.(png|webp)$/i.test(f)).map((f) => path.basename(f));
  tc.disk = { rootDir: ROOT, rootFreeGB: gb(freeBytes(ROOT)), systemDriveFreeGB: gb(freeBytes(os.homedir())) };

  tc.capabilities = summarize(tc);
  return tc;
}

function gb(b) { return b == null ? null : Math.round(b / 1024 ** 3 * 10) / 10; }

function summarize(tc) {
  const c = {};
  c.render = !!tc.ffmpeg;
  const hw = tc.ffmpeg?.hwEncodersWorking || {};
  c.bestEncoder = hw.h264_nvenc ? 'nvenc' : hw.h264_qsv ? 'qsv' : hw.h264_amf ? 'amf' : (tc.ffmpeg?.encoders?.includes('libx264') ? 'x264' : null);
  c.transcribeFasterWhisper = !!tc.python?.packages?.faster_whisper;
  c.transcribeFfmpegWhisper = !!tc.ffmpeg?.filters?.whisper;
  c.transcribeEngine = c.transcribeFasterWhisper ? 'faster-whisper' : (c.transcribeFfmpegWhisper && tc.whisperGgmlModels.length ? 'ffmpeg-whisper' : null);
  c.notationPngs = tc.notationAssets.length;
  return c;
}

export function loadToolchain() {
  return exists(P.toolchain) ? readJSON(P.toolchain) : null;
}

export async function getToolchain({ refresh = false } = {}) {
  let tc = refresh ? null : loadToolchain();
  if (!tc) {
    tc = await detectToolchain();
    writeJSON(P.toolchain, tc);
  }
  return tc;
}
