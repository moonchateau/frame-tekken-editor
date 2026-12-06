import fs from 'node:fs';
import path from 'node:path';
import { GlobalFonts } from '@napi-rs/canvas';
import { P } from '../lib/paths.js';

let registered = false;
let familySet = null;

/** Register every .ttf/.otf under assets/fonts (recursively). System fonts are available automatically. */
export function ensureFonts() {
  if (registered) return;
  registered = true;
  const walk = (dir) => {
    if (!fs.existsSync(dir)) return;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(ttf|otf|ttc)$/i.test(e.name)) GlobalFonts.registerFromPath(p);
    }
  };
  walk(P.fonts);
  familySet = new Set(GlobalFonts.families.map((f) => f.family));
}

export function hasFamily(name) { ensureFonts(); return familySet.has(name); }

/** First available family from a list (style JSON lists fallbacks). */
export function pickFamily(list) {
  ensureFonts();
  const arr = Array.isArray(list) ? list : [list];
  for (const f of arr) if (familySet.has(f)) return f;
  return 'sans-serif';
}

/** CSS font string for canvas. spec = { family:[...], weight, italic } */
export function fontString(spec, sizePx) {
  const fam = pickFamily(spec.family);
  const famCss = fam === 'sans-serif' ? fam : `"${fam}"`;
  return `${spec.italic ? 'italic ' : ''}${spec.weight || 400} ${Math.round(sizePx * 100) / 100}px ${famCss}`;
}

export function listFamilies() { ensureFonts(); return [...familySet].sort(); }
