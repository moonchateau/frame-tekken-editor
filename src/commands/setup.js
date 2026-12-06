import fs from 'node:fs';
import path from 'node:path';
import { P, cacheDir, config } from '../lib/paths.js';
import { writeJSON, ensureDir, log, humanBytes } from '../lib/util.js';
import { detectToolchain } from '../lib/toolchain.js';
import { run } from '../lib/proc.js';

export async function doctor() {
  log.step('Detecting tools (ffmpeg, encoders, python, whisper, GPU, fonts)…');
  const tc = await detectToolchain();
  writeJSON(P.toolchain, tc);
  const yes = (b) => (b ? 'yes' : 'NO');
  const lines = [
    `Platform      ${tc.platform} (${tc.arch}), CPU ${tc.cpu.model} x${tc.cpu.threads}, RAM ${tc.ramGB} GB`,
    `Node          ${tc.node.version}`,
    `ffmpeg        ${tc.ffmpeg ? `${tc.ffmpeg.version} (${tc.ffmpeg.path})` : 'NOT FOUND (required) → install ffmpeg and add it to PATH'}`,
    tc.ffmpeg ? `  filters     whisper=${yes(tc.ffmpeg.filters.whisper)} drawtext=${yes(tc.ffmpeg.filters.drawtext)} subtitles=${yes(tc.ffmpeg.filters.subtitles)}` : null,
    tc.ffmpeg ? `  encoders    ${tc.ffmpeg.encoders.join(', ')}` : null,
    tc.ffmpeg ? `  hw tested   ${Object.entries(tc.ffmpeg.hwEncodersWorking).map(([k, v]) => `${k}=${v ? 'OK' : 'fail'}`).join(' ') || 'none'}` : null,
    `ffprobe       ${tc.ffprobe.path || 'NOT FOUND (required)'}`,
    `Python        ${tc.python ? `${tc.python.version} (${tc.python.cmd})` : 'not found (optional, needed for faster-whisper)'}`,
    tc.python ? `  packages    ${Object.entries(tc.python.packages).filter(([k]) => !k.includes('_version') && k !== 'ct2_cuda_devices').map(([k, v]) => `${k}=${v ? 'yes' : 'no'}`).join(' ')}` : null,
    `GPU           ${tc.gpus.map((g) => g.name).join(', ') || 'unknown'}`,
    `ggml models   ${tc.whisperGgmlModels.join(', ') || 'none (only needed for the ffmpeg whisper engine: fe models --ggml small)'}`,
    `Notation PNGs ${tc.notationAssets.length ? tc.notationAssets.join(' ') : 'none yet → vector fallback icons are used (drop PNGs in assets/notation/)'}`,
    `Disk free     project drive ${tc.disk.rootFreeGB} GB, home drive ${tc.disk.systemDriveFreeGB} GB`,
    '',
    `Capabilities  render=${yes(tc.capabilities.render)}  encoder=${tc.capabilities.bestEncoder}  transcribe=${tc.capabilities.transcribeEngine || 'NONE'}`,
  ].filter((l) => l !== null);
  lines.forEach((l) => log.info(l));
  if (tc.disk.systemDriveFreeGB !== null && tc.disk.systemDriveFreeGB < 5) log.warn(`Home/system drive has only ${tc.disk.systemDriveFreeGB} GB free. Model caches are kept in ${cacheDir()} (project drive) by default.`);
  log.ok(`Saved ${path.relative(P.root, P.toolchain)}`);
}

const GGML_URL = 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/';

/** Download speech models into .cache (keeps them off a small system drive). */
export async function models(opts) {
  const dir = cacheDir();
  if (opts.ggml) {
    const name = opts.ggml.startsWith('ggml-') ? opts.ggml : `ggml-${opts.ggml}.bin`;
    const out = path.join(ensureDir(path.join(dir, 'whisper')), name);
    if (fs.existsSync(out)) { log.ok(`Already present: ${out}`); return; }
    log.step(`Downloading ${name} …`);
    const res = await fetch(GGML_URL + name);
    if (!res.ok) throw new Error(`Download failed: HTTP ${res.status}`);
    const total = Number(res.headers.get('content-length') || 0);
    const tmp = out + '.part';
    const ws = fs.createWriteStream(tmp);
    let got = 0, lastPct = -10;
    for await (const chunk of res.body) {
      ws.write(chunk);
      got += chunk.length;
      const pct = total ? Math.floor((got / total) * 100) : 0;
      if (pct >= lastPct + 10) { lastPct = pct; log.info(`  ${pct}% (${humanBytes(got)})`); }
    }
    await new Promise((r) => ws.end(r));
    fs.renameSync(tmp, out);
    log.ok(`Saved ${out}`);
  }
  if (opts.fw) {
    const env = { HF_HOME: path.join(dir, 'huggingface') };
    log.step(`Pre-downloading faster-whisper model "${opts.fw}" into ${env.HF_HOME} …`);
    const r = await run('python', ['-c', `from faster_whisper import WhisperModel; WhisperModel(${JSON.stringify(opts.fw)}, device='cpu', compute_type='int8'); print('ok')`], { env });
    if (r.code !== 0) throw new Error(r.stderr.split('\n').slice(-8).join('\n'));
    log.ok('Model ready.');
  }
  if (!opts.ggml && !opts.fw) {
    log.info(`Usage: fe models --fw ${config().transcribe.model}   (faster-whisper, default engine)`);
    log.info(`       fe models --ggml small           (for the ffmpeg whisper filter engine)`);
  }
}
