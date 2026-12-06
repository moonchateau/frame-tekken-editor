/**
 * Transcript format (projects/<slug>/transcript/transcript.json):
 * { engine, model, language, duration, createdAt,
 *   segments: [{ id, start, end, text, words:[{ w, start, end, p? }] }] }
 */
import fs from 'node:fs';
import { fmtShort, fmtSrt, parseTime } from './time.js';
import { writeJSON, writeText } from './util.js';

export function normalizeTranscript(raw, meta = {}) {
  const segments = (raw.segments || []).map((s, i) => {
    let words = (s.words || []).map((w) => ({ w: String(w.w ?? w.word ?? '').trim(), start: Number(w.start), end: Number(w.end), ...(w.p !== undefined ? { p: w.p } : {}) })).filter((w) => w.w);
    if (!words.length) words = synthWords(s.text, Number(s.start), Number(s.end));
    return { id: i + 1, start: Number(s.start), end: Number(s.end), text: String(s.text || '').trim(), words };
  });
  return { engine: raw.engine || meta.engine || 'unknown', model: raw.model || meta.model || null, language: raw.language || meta.language || null, duration: raw.duration || meta.duration || null, createdAt: new Date().toISOString(), segments };
}

/** Spread words evenly across a segment when the source has no word timings (SRT/VTT). */
export function synthWords(text, start, end) {
  const ws = String(text || '').split(/\s+/).filter(Boolean);
  if (!ws.length) return [];
  const total = ws.reduce((a, w) => a + w.length + 1, 0);
  let t = start;
  return ws.map((w) => {
    const d = ((end - start) * (w.length + 1)) / total;
    const o = { w, start: Math.round(t * 1000) / 1000, end: Math.round((t + d) * 1000) / 1000 };
    t += d;
    return o;
  });
}

export function allWords(tr) {
  return tr.segments.flatMap((s) => s.words.map((w) => ({ ...w, seg: s.id })));
}

/** Parse SRT or WebVTT text into segments. */
export function parseSubtitles(text) {
  const blocks = text.replace(/\r/g, '').replace(/^WEBVTT.*\n/, '').split(/\n\s*\n/);
  const segs = [];
  for (const b of blocks) {
    const lines = b.split('\n').filter((l) => l.trim() !== '');
    const ti = lines.findIndex((l) => l.includes('-->'));
    if (ti < 0) continue;
    const [a, z] = lines[ti].split('-->').map((x) => x.trim().split(' ')[0]);
    const text = lines.slice(ti + 1).join(' ').replace(/<[^>]+>/g, '').trim();
    if (!text) continue;
    segs.push({ start: parseTime(a.replace(',', '.')), end: parseTime(z.replace(',', '.')), text });
  }
  return { segments: segs };
}

export function writeTranscriptFiles(paths, tr) {
  writeJSON(paths.transcriptJson, tr);
  const txt = [
    `# Transcript (${tr.engine}${tr.model ? ' ' + tr.model : ''}) — ${tr.segments.length} segments`,
    '# Format: [start → end] text   (times are m:ss.s from the start of the footage)',
    '',
    ...tr.segments.map((s) => `[${fmtShort(s.start)} → ${fmtShort(s.end)}] ${s.text}`),
  ].join('\n') + '\n';
  writeText(paths.transcriptTxt, txt);
  const srt = tr.segments.map((s, i) => `${i + 1}\n${fmtSrt(s.start)} --> ${fmtSrt(s.end)}\n${s.text}\n`).join('\n');
  writeText(paths.transcriptSrt, srt);
}

export function readSubtitleFile(file) {
  const text = fs.readFileSync(file, 'utf8');
  if (file.toLowerCase().endsWith('.json')) return JSON.parse(text);
  return parseSubtitles(text);
}
