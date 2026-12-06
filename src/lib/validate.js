import path from 'node:path';
import Ajv from 'ajv';
import { P } from './paths.js';
import { readJSON, wordCount } from './util.js';
import { overlaySpan, fmtShort, parseTime } from './time.js';
import { getTerm } from './glossary.js';
import { localized } from './i18n.js';
import { parseNotation, iconKeys } from './notation.js';
import { planOverlays } from '../render/compose.js';
import { iconStatus, prepareIcons } from '../render/icons.js';
import { plainText } from '../render/richtext.js';
import { counterProblems } from './counter.js';
import { applyMoveRef, getMove, resolveCharacterId, loadCharacterMoves, firstStartup, levels } from './moves.js';

let _validate = null;
function schemaValidator() {
  if (!_validate) {
    const ajv = new Ajv({ allErrors: true, strict: false });
    _validate = ajv.compile(readJSON(path.join(P.schemas, 'edit.schema.json')));
  }
  return _validate;
}

/**
 * Frame data must come from the video or the move list, never be invented.
 * moveRef: must resolve. Typed-in numbers (framedata with character + input/moveRef) are compared with the move list.
 */
function checkFrameData(ov, errors, warnings) {
  if (ov.moveRef) {
    const r = applyMoveRef(ov);
    if (r.error) { errors.push({ id: ov.id, msg: r.error }); return; }
  }
  if (ov.type !== 'framedata') return;
  const charQ = ov.moveRef?.character || ov.character;
  const inputQ = ov.moveRef?.input || ov.input || ov.move;
  if (!charQ || !inputQ) return;
  const charId = resolveCharacterId(charQ);
  const doc = loadCharacterMoves(charId);
  if (!doc) return;
  const m = getMove(charId, inputQ);
  if (!m) { warnings.push({ id: ov.id, msg: `${doc.character.name} "${inputQ}" is not in the move list: check the input (fe move ${charId} ${inputQ})` }); return; }
  const norm = (v) => String(v ?? '').replace(/\s+/g, '').toLowerCase();
  const want = { startup: firstStartup(m.startup), block: m.block, hit: m.hit, ch: m.counterHit || m.hit, level: levels(m.hitLevel) };
  const diffs = Object.entries(want).filter(([k, v]) => ov[k] !== undefined && ov[k] !== '' && v && norm(ov[k]) !== norm(v)).map(([k, v]) => `${k} ${ov[k]} (move list: ${v})`);
  if (diffs.length) warnings.push({ id: ov.id, msg: `frame data differs from the move list for ${doc.character.name} ${m.command}: ${diffs.join(', ')}. Use the move list (moveRef) unless the video shows other numbers (older patch?). Data from ${doc.fetchedAt.slice(0, 10)}.` });
}

export function readingSeconds(ov) {
  const t = getTerm(ov.termId);
  const text = [ov.title || (ov.type === 'term' ? t?.term : ''), ov.text || (ov.type === 'term' ? localized(t, 'short') : ''),
    ...(ov.bullets || []), ov.caption, ov.subtitle, ov.notes, ov.move].filter(Boolean).map(plainText).join(' ');
  const words = wordCount(text);
  const icons = ov.input ? parseNotation(ov.input).length * 0.12 : 0;
  return 1.0 + words / 4.0 + icons; // ~240 wpm (viewer also hears it) + glance time
}

/**
 * Validate edit.json: schema, timing, glossary refs, notation, reading time, layout collisions.
 * Returns { errors:[], warnings:[], info:[], stats }
 */
export async function validateProject(ctx) {
  const errors = [], warnings = [], info = [];
  await prepareIcons();
  const edit = ctx.edit;
  if (!edit) return { errors: [{ msg: 'edit.json missing' }], warnings, info, stats: {} };
  const v = schemaValidator();
  if (!v(edit)) {
    for (const e of v.errors) {
      if (e.keyword === 'if') continue;
      const where = e.instancePath || '/';
      const m = where.match(/^\/overlays\/(\d+)/);
      const id = m ? edit.overlays[Number(m[1])]?.id : null;
      errors.push({ id, msg: `schema ${where}: ${e.message}${e.params?.allowedValues ? ' ' + JSON.stringify(e.params.allowedValues) : ''}${e.params?.additionalProperty ? ` ("${e.params.additionalProperty}")` : ''}` });
    }
  }
  const dur = ctx.media?.duration || Infinity;
  const ids = new Set();
  const spans = [];
  const icons = iconStatus();
  const missingIcons = new Set();
  for (const ov of edit.overlays || []) {
    if (ids.has(ov.id)) errors.push({ id: ov.id, msg: `duplicate id "${ov.id}"` });
    ids.add(ov.id);
    if (ov.disabled) continue;
    let sp;
    try { sp = overlaySpan(ov); } catch (e) { errors.push({ id: ov.id, msg: e.message }); continue; }
    spans.push({ id: ov.id, ...sp, type: ov.type });
    if (sp.end <= sp.start) errors.push({ id: ov.id, msg: `end (${fmtShort(sp.end)}) must be after start (${fmtShort(sp.start)})` });
    if (sp.start >= dur) errors.push({ id: ov.id, msg: `starts at ${fmtShort(sp.start)}, after the footage ends (${fmtShort(dur)})` });
    else if (sp.end > dur + 0.01) warnings.push({ id: ov.id, msg: `ends after the footage (${fmtShort(dur)}); it will be cut` });
    if (ov.type === 'term' && ov.termId && !getTerm(ov.termId)) {
      if (ov.text) warnings.push({ id: ov.id, msg: `termId "${ov.termId}" not in glossary (custom text used)` });
      else errors.push({ id: ov.id, msg: `termId "${ov.termId}" not in glossary. Search: fe term <words>` });
    }
    const len = sp.end - sp.start;
    if (ov.type === 'counter') {
      for (const p of counterProblems(ov)) (p.warn ? warnings : errors).push({ id: ov.id, msg: p.msg });
    }
    if (ov.type !== 'highlight' && ov.type !== 'counter') {
      const need = readingSeconds(ov);
      if (len < need * 0.9) warnings.push({ id: ov.id, msg: `on screen ${len.toFixed(1)}s but needs ~${need.toFixed(1)}s to read. Extend it or shorten the text.` });
      if (len > 25) warnings.push({ id: ov.id, msg: `on screen ${len.toFixed(1)}s, unusually long` });
    }
    const textInputs = [ov.input, ...(String(ov.text || '') + String(ov.caption || '')).match(/\[[^\]]+\]/g) || []].filter(Boolean);
    for (const raw of textInputs) {
      const toks = parseNotation(String(raw).replace(/^\[|\]$/g, ''));
      if (!toks.length) warnings.push({ id: ov.id, msg: `empty notation "${raw}"` });
      for (const k of iconKeys(toks)) if (icons.missing.includes(k)) missingIcons.add(k);
    }
    checkFrameData(ov, errors, warnings);
    if (ov.review) warnings.push({ id: ov.id, msg: 'still flagged review:true (auto-drafted, check wording/timing then remove the flag)' });
  }
  // protect zones (edit.json): areas kept clear while the character / UI is being talked about
  (edit.protect || []).forEach((z, i) => {
    const name = z.name || `protect${i + 1}`;
    let a, b;
    try { a = parseTime(z.start); b = parseTime(z.end); } catch (e) { errors.push({ id: name, msg: `protect zone: ${e.message}` }); return; }
    if (b <= a) errors.push({ id: name, msg: 'protect zone: end must be after start' });
    if (z.x + z.w > 1.001 || z.y + z.h > 1.001) warnings.push({ id: name, msg: 'protect zone reaches outside the frame (x+w or y+h > 1)' });
  });
  // concurrency (highlights and counters are boxes around what is discussed, not text: they don't count)
  const maxC = ctx.layout.maxConcurrent || 2;
  const events = spans.filter((sp) => sp.type !== 'highlight' && sp.type !== 'counter').flatMap((s) => [[s.start, 1, s.id], [s.end, -1, s.id]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let live = 0; const flagged = new Set();
  const active = new Set();
  for (const [t, d, id] of events) {
    if (d > 0) { active.add(id); live++; } else { active.delete(id); live--; }
    if (live > maxC && !flagged.has(id)) { flagged.add(id); warnings.push({ id, msg: `${live} overlays on screen at ${fmtShort(t)} (${[...active].join(', ')}), max recommended ${maxC}` }); }
  }
  // render + layout check (catches text overflow / facecam collisions)
  let stats = { overlays: (edit.overlays || []).length, active: spans.length };
  if (ctx.media?.width && !errors.length) {
    const plan = await planOverlays(ctx, { W: ctx.media.width, H: ctx.media.height });
    plan.errors.forEach((e) => errors.push(e));
    plan.warnings.forEach((w) => warnings.push(w));
    stats.placed = plan.items.length;
  }
  if (missingIcons.size) info.push({ msg: `notation PNGs missing for: ${[...missingIcons].join(', ')} → vector fallback icons will be drawn (add PNGs to assets/notation/)` });
  return { errors, warnings, info, stats };
}
