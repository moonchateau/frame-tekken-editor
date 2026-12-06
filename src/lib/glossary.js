import { P } from './paths.js';
import { readJSON } from './util.js';
import { localized, locale } from './i18n.js';

let _g = null, _c = null, _index = null;

export function glossary() {
  if (!_g) _g = readJSON(P.glossary);
  return _g;
}
export function characters() {
  if (!_c) _c = readJSON(P.characters);
  return _c;
}

export function categoryLabel(cat) {
  const c = glossary().categories?.[cat];
  return localized(c, 'label') || String(cat || 'Term').replace(/-/g, ' ');
}

/** lowercase, unify apostrophes/dashes, keep letters/digits/+, collapse spaces */
export function normalize(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/'s\b/g, '')
    .replace(/[^a-z0-9+]+/g, ' ')
    .trim();
}

export function getTerm(idOrName) {
  if (!idOrName) return null;
  const g = glossary();
  const n = normalize(idOrName);
  return g.terms.find((t) => t.id === idOrName)
    || g.terms.find((t) => normalize(t.term) === n)
    || g.terms.find((t) => (t.aliases || []).some((a) => normalize(a) === n))
    || null;
}

export function getCharacter(idOrName) {
  const n = normalize(idOrName);
  return characters().characters.find((c) => c.id === idOrName || normalize(c.name) === n || (c.aliases || []).some((a) => normalize(a) === n)) || null;
}

/** Substring/fuzzy search across ids, names, aliases and definitions. */
export function searchTerms(query, limit = 15) {
  const q = normalize(query);
  if (!q) return [];
  const score = (t) => {
    const names = [t.id, t.term, ...(t.aliases || [])].map(normalize);
    if (names.includes(q)) return 100;
    if (names.some((n) => n.startsWith(q))) return 80;
    if (names.some((n) => n.includes(q))) return 60;
    if (normalize(t.short).includes(q) || normalize(localized(t, 'short')).includes(q)) return 30;
    if (normalize(t.long).includes(q)) return 15;
    return 0;
  };
  return glossary().terms.map((t) => [score(t), t]).filter(([s]) => s > 0).sort((a, b) => b[0] - a[0]).slice(0, limit).map(([, t]) => t);
}

function buildIndex() {
  const entries = [];
  for (const t of glossary().terms) {
    const names = new Set([t.term, ...(t.aliases || [])].map(normalize).filter(Boolean));
    for (const n of names) entries.push({ kind: 'term', id: t.id, alias: n, tokens: n.split(' '), ref: t });
  }
  for (const c of characters().characters) {
    const names = new Set([c.name, c.short, ...(c.aliases || [])].map(normalize).filter(Boolean));
    for (const n of names) entries.push({ kind: 'character', id: c.id, alias: n, tokens: n.split(' '), ref: c });
  }
  entries.sort((a, b) => b.tokens.length - a.tokens.length || b.alias.length - a.alias.length);
  const byFirst = new Map();
  for (const e of entries) {
    if (!byFirst.has(e.tokens[0])) byFirst.set(e.tokens[0], []);
    byFirst.get(e.tokens[0]).push(e);
  }
  return byFirst;
}

/**
 * Find glossary + character mentions in a timed word list.
 * words: [{ w, start, end }]. Longest alias wins; matched tokens are consumed.
 * Returns [{ kind, id, alias, start, end, index }]
 */
export function findMentions(words) {
  if (!_index) _index = buildIndex();
  const toks = [];
  words.forEach((wd, wi) => {
    for (const t of normalize(wd.w).split(' ').filter(Boolean)) toks.push({ t, start: wd.start, end: wd.end, wi });
  });
  // Indonesian affixes glued to English terms: "dipunish", "ngeblock", "kepunish", "heatnya", "comboin".
  // Only used when the raw token is not itself a known first token.
  for (const tk of toks) if (!_index.has(tk.t)) { const b = stripAffixes(tk.t); if (b) tk.t = b; }
  const hits = [];
  let i = 0;
  while (i < toks.length) {
    const cands = _index.get(toks[i].t) || [];
    let matched = null;
    for (const e of cands) {
      if (i + e.tokens.length > toks.length) continue;
      let ok = true;
      for (let k = 1; k < e.tokens.length; k++) if (toks[i + k].t !== e.tokens[k]) { ok = false; break; }
      if (ok) { matched = e; break; }
    }
    if (matched) {
      const last = toks[i + matched.tokens.length - 1];
      hits.push({ kind: matched.kind, id: matched.id, alias: matched.alias, start: toks[i].start, end: last.end, index: toks[i].wi });
      i += matched.tokens.length;
    } else i++;
  }
  return hits;
}

const PREFIXES = ['nge', 'di', 'ke', 'ter', 'ng'];
const SUFFIXES = ['nya', 'in'];
/** "dipunish" -> "punish", "heatnya" -> "heat", "jinnya" -> "jin". Only if the stem is an indexed first token (>= 3 letters). */
export function stripAffixes(tok) {
  if (!_index) _index = buildIndex();
  if (tok.length < 5) return null;
  const tries = []; // [stem, allowCharacters]
  for (const p of PREFIXES) if (tok.startsWith(p)) tries.push([tok.slice(p.length), false]);
  for (const sfx of SUFFIXES) if (tok.endsWith(sfx)) tries.push([tok.slice(0, -sfx.length), sfx === 'nya']); // "kazuyanya"
  for (const p of PREFIXES) for (const sfx of SUFFIXES) if (tok.startsWith(p) && tok.endsWith(sfx)) tries.push([tok.slice(p.length, -sfx.length), false]);
  const ok = ([x, chars]) => x.length >= 3 && _index.has(x) && _index.get(x).some((e) => e.kind === 'term' || chars);
  return tries.find(ok)?.[0] || null;
}

/** Vocabulary prompt for speech recognition (helps Whisper spell Tekken terms/characters). */
export function asrPrompt(extraNames = []) {
  const g = glossary();
  const termNames = g.terms.filter((t) => t.asrHint).map((t) => t.term);
  const chars = characters().characters.map((c) => c.short || c.name);
  const words = [...new Set([...extraNames, ...termNames, ...chars])];
  // The prompt's own language steers Whisper: an Indonesian sentence keeps the transcript Indonesian,
  // and the English term list keeps Tekken terms spelled in English (code-switching, as commentators speak).
  let prompt = locale() === 'id'
    ? 'Komentar gameplay Tekken 8 dalam Bahasa Indonesia, istilah Tekken tetap bahasa Inggris. Tadi dia kena punish, terus masuk Heat, combo-nya nempel tembok. '
    : 'Tekken 8 gameplay commentary. ';
  for (const w of words) {
    if ((prompt + w).length > 820) break;
    prompt += w + ', ';
  }
  return prompt.replace(/, $/, '.');
}
