import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export function readJSON(file, fallback = undefined) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^﻿/, ''));
  } catch (err) {
    if (fallback !== undefined && err.code === 'ENOENT') return fallback;
    if (err.code === 'ENOENT') throw new Error(`File not found: ${file}`);
    throw new Error(`Cannot parse JSON ${file}: ${err.message}`);
  }
}

export function writeJSON(file, data) {
  ensureDir(path.dirname(file));
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8');
}

export function writeText(file, text) {
  ensureDir(path.dirname(file));
  fs.writeFileSync(file, text, 'utf8');
}

export function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function exists(p) {
  try { fs.accessSync(p); return true; } catch { return false; }
}

export function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

/** Deep merge (objects merged, arrays and scalars replaced). Returns a new object. */
export function deepMerge(...objs) {
  const out = {};
  for (const o of objs) {
    if (!isPlainObject(o)) continue;
    for (const [k, v] of Object.entries(o)) {
      if (isPlainObject(v) && isPlainObject(out[k])) out[k] = deepMerge(out[k], v);
      else if (isPlainObject(v)) out[k] = deepMerge(v);
      else out[k] = Array.isArray(v) ? v.slice() : v;
    }
  }
  return out;
}

export function hash(obj, len = 12) {
  return crypto.createHash('sha1').update(typeof obj === 'string' ? obj : JSON.stringify(obj)).digest('hex').slice(0, len);
}

export function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

export function round(v, d = 3) { const m = 10 ** d; return Math.round(v * m) / m; }

const VIDEO_EXT = new Set(['.mp4', '.mkv', '.mov', '.avi', '.webm', '.m4v', '.flv', '.ts', '.wmv']);
export function isVideoFile(f) { return VIDEO_EXT.has(path.extname(f).toLowerCase()); }

export function listFiles(dir, filter = () => true) {
  if (!exists(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isFile() && filter(d.name))
    .map((d) => path.join(dir, d.name));
}

export function mtime(p) { try { return fs.statSync(p).mtimeMs; } catch { return 0; } }

export function fileSize(p) { try { return fs.statSync(p).size; } catch { return 0; } }

export function humanBytes(n) {
  if (!n) return '0 B';
  const u = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(u.length - 1, Math.floor(Math.log(n) / Math.log(1024)));
  return `${(n / 1024 ** i).toFixed(i ? 1 : 0)} ${u[i]}`;
}

/** Console helpers. Output is kept terse on purpose: agents read it. */
export const log = {
  info: (...a) => console.log(...a),
  step: (...a) => console.log('»', ...a),
  ok: (...a) => console.log('✔', ...a),
  warn: (...a) => console.log('⚠', ...a),
  err: (...a) => console.error('✖', ...a),
};

export function wordCount(s) {
  return String(s || '').replace(/\[[^\]]*\]/g, ' x ').split(/\s+/).filter(Boolean).length;
}
