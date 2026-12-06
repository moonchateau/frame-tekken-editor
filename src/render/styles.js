import fs from 'node:fs';
import path from 'node:path';
import { P } from '../lib/paths.js';
import { readJSON, deepMerge, exists } from '../lib/util.js';

const cache = new Map();

export function listStyles() {
  return fs.readdirSync(P.styles)
    .filter((f) => f.endsWith('.json') && !f.startsWith('_'))
    .map((f) => {
      const s = readJSON(path.join(P.styles, f));
      return { name: path.basename(f, '.json'), label: s.label || f, description: s.description || '', bestFor: s.bestFor || '' };
    });
}

/** Style = styles/_base.json deep-merged with styles/<name>.json (and an optional "extends"). */
export function loadStyle(name) {
  if (cache.has(name)) return cache.get(name);
  const file = path.join(P.styles, `${name}.json`);
  if (!exists(file)) {
    const avail = listStyles().map((s) => s.name).join(', ');
    throw new Error(`Unknown style "${name}". Available: ${avail}`);
  }
  const own = readJSON(file);
  const parent = own.extends ? loadStyle(own.extends) : readJSON(path.join(P.styles, '_base.json'));
  const merged = deepMerge(parent, own);
  merged.name = name;
  cache.set(name, merged);
  return merged;
}

/** Apply per-overlay overrides: { accent: "#hex" } or a full "styleOverride" object. */
export function styleFor(base, ov) {
  if (!ov.accent && !ov.styleOverride) return base;
  const o = deepMerge({}, ov.styleOverride || {});
  if (ov.accent) o.colors = { ...(o.colors || {}), accent: ov.accent };
  return deepMerge(base, o);
}
