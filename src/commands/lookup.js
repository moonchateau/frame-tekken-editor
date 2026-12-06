import path from 'node:path';
import { locale, localized } from '../lib/i18n.js';
import fs from 'node:fs';
import { createCanvas } from '@napi-rs/canvas';
import { P, config } from '../lib/paths.js';
import { ensureDir, log } from '../lib/util.js';
import { searchTerms, getTerm, characters, getCharacter, categoryLabel } from '../lib/glossary.js';
import { parseNotation, notationToString } from '../lib/notation.js';
import { listStyles, loadStyle } from '../render/styles.js';
import { ensureFonts, listFamilies } from '../render/fonts.js';
import { prepareIcons, iconStatus } from '../render/icons.js';
import { renderOverlay } from '../render/cards.js';

export async function styles() {
  for (const s of listStyles()) log.info(`${s.name.padEnd(20)} ${s.label} — ${s.description}\n${' '.repeat(21)}best for: ${s.bestFor}`);
  log.info(`\nDefault: ${config().defaultStyle}. Set per project in edit.json "style". Previews: docs/style-gallery/index.html (fe gallery).`);
}

export async function term(query, opts = {}) {
  const exact = getTerm(query);
  const list = exact && !opts.all ? [exact] : searchTerms(query);
  if (!list.length) { log.info(`No glossary match for "${query}". Use a "textbox"/"note", or a term card with custom title+text.`); return; }
  for (const t of list) {
    log.info(`${t.id}  [${categoryLabel(t.category)}]  ${t.term}${t.input ? `   input: ${t.input}` : ''}`);
    log.info(`   card (${locale()}): ${localized(t, 'short')}`);
    if (locale() !== 'en') log.info(`   english ref: ${t.short}`);
    if (opts.long || list.length === 1) log.info(`   long:  ${t.long}\n   aliases: ${(t.aliases || []).join(', ')}\n   related: ${(t.related || []).join(', ')}`);
  }
}

export async function chars(query) {
  const list = query ? [getCharacter(query)].filter(Boolean) : characters().characters;
  if (!list.length) { log.info(`No character "${query}".`); return; }
  for (const c of list) {
    log.info(`${c.id.padEnd(12)} ${c.name} — ${c.style} (${c.origin}) [${c.roster}]${c.verify ? ' (verify)' : ''}`);
    if (query) {
      log.info(`   stances: ${(c.stances || []).map((s) => `${s.abbr}=${s.name}`).join(', ') || '—'}`);
      log.info(`   playstyle: ${c.playstyle}`);
      log.info(`   aliases: ${(c.aliases || []).join(', ')}`);
    }
  }
}

/** Render a notation string to a PNG to check how it will look. */
export async function notation(input, opts = {}) {
  ensureFonts();
  await prepareIcons();
  const toks = parseNotation(input);
  log.info(`parsed: ${notationToString(toks)}  →  ${JSON.stringify(toks)}`);
  const st = loadStyle(opts.style || config().defaultStyle);
  const card = renderOverlay({ id: 'n', type: 'notation', start: 0, end: 1, input, label: opts.label }, { style: st, W: 1920, H: 1080 });
  const pad = 30;
  const canvas = createCanvas(card.canvas.width + pad * 2, card.canvas.height + pad * 2);
  const c = canvas.getContext('2d');
  c.fillStyle = '#5a6b82'; c.fillRect(0, 0, canvas.width, canvas.height);
  c.drawImage(card.canvas, pad, pad);
  const out = opts.out ? path.resolve(opts.out) : path.join(ensureDir(path.join(P.root, 'work')), `notation_${input.replace(/[^\w+]+/g, '_').slice(0, 40)}.png`);
  ensureDir(path.dirname(out));
  fs.writeFileSync(out, canvas.toBuffer('image/png'));
  const st2 = iconStatus();
  log.ok(out);
  if (st2.missing.length) log.info(`(vector fallback used for: ${st2.missing.join(' ')} — add PNGs to assets/notation/)`);
}

export async function fonts() {
  const fams = listFamilies();
  log.info(`${fams.length} font families available. Bundled (assets/fonts): Inter, DM Sans, Oswald, Bebas Neue, Rajdhani, Bangers, Teko, Anton, Comic Neue, Orbitron, Barlow, Barlow Condensed.`);
  log.info(fams.join(', '));
}
