/**
 * Time helpers. Overlay times in edit.json may be numbers (seconds) or strings:
 *   "75.2"  "1:15.2"  "01:15.2"  "0:01:15.200"
 */
export function parseTime(v, label = 'time') {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v !== 'string') throw new Error(`Invalid ${label}: ${JSON.stringify(v)}`);
  const s = v.trim().replace(',', '.');
  if (/^\d+(\.\d+)?$/.test(s)) return Number(s);
  const m = s.match(/^(?:(\d+):)?(\d{1,2}):(\d{1,2}(?:\.\d+)?)$/);
  if (!m) throw new Error(`Invalid ${label}: "${v}" (use seconds or [hh:]mm:ss[.ms])`);
  const h = Number(m[1] || 0), mi = Number(m[2]), se = Number(m[3]);
  return h * 3600 + mi * 60 + se;
}

export function isValidTime(v) {
  try { parseTime(v); return true; } catch { return false; }
}

const pad = (n, w = 2) => String(Math.floor(n)).padStart(w, '0');

/** 00:01:05.200 */
export function fmtTime(sec) {
  sec = Math.max(0, sec);
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  const ms = Math.round((s - Math.floor(s)) * 1000);
  return `${pad(h)}:${pad(m)}:${pad(s)}.${pad(ms === 1000 ? 999 : ms, 3)}`;
}

/** 1:05.2 or 1:01:05.2 — compact, for agent-readable listings */
export function fmtShort(sec) {
  sec = Math.max(0, sec);
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = (sec % 60);
  const ss = s.toFixed(1).padStart(4, '0');
  return h ? `${h}:${pad(m)}:${ss}` : `${m}:${ss}`;
}

/** 1:05.25 — two decimals (or `d`), for frame-level timing (hits, counters, dense sheets) */
export function fmtPrecise(sec, d = 2) {
  sec = Math.max(0, sec);
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  const ss = s.toFixed(d).padStart(d + 3, '0');
  return h ? `${h}:${pad(m)}:${ss}` : `${m}:${ss}`;
}

/** YouTube chapter style: 1:05 / 1:01:05 */
export function fmtChapter(sec) {
  sec = Math.floor(Math.max(0, sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

/** 00:01:05,200 (SRT) */
export function fmtSrt(sec) { return fmtTime(sec).replace('.', ','); }

/** Resolve start/end of an overlay (end or duration; counters: from their steps). */
export function overlaySpan(ov) {
  if (ov.type === 'counter' && Array.isArray(ov.steps)) {
    // counter: from its first step (or start) to end (or last step + hold, default 1 s)
    const ats = ov.steps.map((s, i) => parseTime(s.at, `steps[${i}].at of ${ov.id}`));
    if (!ats.length) throw new Error(`${ov.id}: counter needs at least one step`);
    const start = ov.start !== undefined ? parseTime(ov.start, `start of ${ov.id}`) : Math.min(...ats);
    const end = ov.end !== undefined ? parseTime(ov.end, `end of ${ov.id}`) : Math.max(...ats) + (ov.hold ?? 1.0);
    return { start, end };
  }
  const start = parseTime(ov.start, `start of ${ov.id}`);
  let end;
  if (ov.end !== undefined) end = parseTime(ov.end, `end of ${ov.id}`);
  else if (ov.duration !== undefined) end = start + parseTime(ov.duration, `duration of ${ov.id}`);
  else end = start + 5;
  return { start, end };
}
