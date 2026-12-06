/**
 * Tekken 8 move list (frame data, properties, move names, video clips), synced from TekkenDocs:
 *   https://tekkendocs.com/api/t8/characters            character list
 *   https://tekkendocs.com/api/t8/<character>/framedata  moves of one character
 * Data credit: tekkendocs.com and rbnorway.org (data originally from wavu.wiki). Stored in knowledge/tekken8/moves/.
 */
import fs from 'node:fs';
import path from 'node:path';
import { P, cacheDir } from './paths.js';

/** Folder of the move lists (FE_MOVES_DIR overrides it, e.g. for tests). Read on every call. */
export const movesDir = () => process.env.FE_MOVES_DIR || path.join(P.knowledge, 'moves');
export const API = 'https://tekkendocs.com/api/t8';
export const SOURCE = {
  name: 'TekkenDocs',
  url: 'https://tekkendocs.com',
  credit: 'Frame data: tekkendocs.com and rbnorway.org (from wavu.wiki)',
};
const VIDEO_CDN = 'https://tekkendocs.b-cdn.net/t8/videos';
const WAVU_FILE = 'https://wavu.wiki/t/Special:FilePath/';
// TekkenDocs serves clips at <cdn>/<char>/<file><suffix>.mp4; most characters use "-426"
const VIDEO_SUFFIX = { asuka: '-640', jun: '', reina: '', 'roger-jr': '-640', generic: '-640' };

/** Normalize an input for matching: "df+3+4, 1, 2" = "df3+4,1,2" = "DF34,1,2"; "SS.4,1" = "ss 4,1"; "u/f+4" = "uf4". */
export function normCommand(s) {
  return String(s || '').toLowerCase().replace(/[\s+:./]/g, '');
}

/** Channel style for on-screen text: no "+" between a direction and a button ("df+3+4,1,2" -> "df3+4,1,2", "uf+3+4" -> "uf3+4"). */
export function channelCommand(s) {
  return String(s || '').replace(/(^|[^A-Za-z])(uf|ub|df|db|UF|UB|DF|DB|u|d|f|b|U|D|F|B)\+(?=\d)/g, '$1$2');
}

export const USER_AGENT = 'frame-editor (Tekken video overlay tool)';

/** Video URLs of a move: TekkenDocs CDN (small clip) and the wavu.wiki original. */
export function videoUrls(charId, file) {
  if (!file) return null;
  const base = String(file).replace(/^File:/, '').replace(/\.mp4$/i, '');
  const enc = (x) => encodeURIComponent(x).replace(/%2B/g, '+').replace(/%2C/g, ',');
  return {
    file: `${base}.mp4`,
    tekkendocs: `${VIDEO_CDN}/${charId}/${enc(base + (VIDEO_SUFFIX[charId] ?? '-426'))}.mp4`,
    wavu: `${WAVU_FILE}${enc(base)}.mp4`,
  };
}

/** Keep the fields an editor needs, in a stable order. */
export function slimMove(m, charId) {
  const o = {
    id: m.id, command: m.command, name: m.name || '', hitLevel: m.hitLevel || '', damage: m.damage || '',
    startup: m.startup || '', block: m.block || '', hit: m.hit || '', counterHit: m.counterHit || '',
    recovery: m.recovery || '', notes: (m.notes || '').replace(/\r\n/g, '\n'),
  };
  if (m.recoveryState) o.recoveryState = m.recoveryState;
  if (m.tags && Object.keys(m.tags).length) o.tags = m.tags;
  const v = videoUrls(charId, m.video);
  if (v) o.video = v;
  return o;
}

/** One move per line: readable diffs when a patch changes the data. */
export function serializeCharacter(doc) {
  const { moves, ...head } = doc;
  const h = JSON.stringify(head, null, 2).replace(/\n}$/, '');
  return `${h},\n  "moves": [\n${moves.map((m) => '    ' + JSON.stringify(m)).join(',\n')}\n  ]\n}\n`;
}

const cache = new Map();
export function movesFile(charId) { return path.join(movesDir(), `${charId}.json`); }

export function loadCharacterMoves(charId) {
  const id = String(charId || '').toLowerCase().trim().replace(/\s+/g, '-');
  if (cache.has(id)) return cache.get(id);
  const f = movesFile(id);
  const doc = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null;
  cache.set(id, doc);
  return doc;
}
export function clearMovesCache() { cache.clear(); }

export function movesIndex() {
  const f = path.join(movesDir(), 'index.json');
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null;
}

/** Resolve a character id from an id, display name or alias ("devil jin", "dvj", "Jack-8"). */
export function resolveCharacterId(q) {
  const idx = movesIndex();
  const k = String(q || '').toLowerCase().trim();
  const slug = k.replace(/[\s_]+/g, '-');
  if (!idx) return slug;
  const c = idx.characters.find((c) => c.id === slug || c.displayName.toLowerCase() === k || (c.aliasList || []).map((a) => a.toLowerCase()).includes(k));
  return c ? c.id : slug;
}

/**
 * Find moves of a character by input or name.
 * Exact input match first, then strings that start with the input (df1 -> df1,2), then names containing the query.
 * Returns { exact:[], longer:[], byName:[] }
 */
export function findMoves(charId, query) {
  const doc = loadCharacterMoves(charId);
  if (!doc) return null;
  const q = normCommand(query);
  const qName = String(query).toLowerCase().trim();
  const exact = [], longer = [], byName = [];
  for (const m of doc.moves) {
    const c = normCommand(m.command);
    if (c === q) exact.push(m);
    else if (q && c.startsWith(q) && /^[,*~]/.test(c.slice(q.length))) longer.push(m);
    else if (qName.length >= 3 && m.name && m.name.toLowerCase().includes(qName)) byName.push(m);
  }
  return { exact, longer, byName, character: doc.character };
}

/** The best single move for an input/name, or null. */
export function getMove(charId, query) {
  const r = findMoves(charId, query);
  if (!r) return null;
  return r.exact[0] || (r.byName.length === 1 ? r.byName[0] : null);
}

/** First-hit startup of a string ("i13~14, i20" -> "i13~14"). */
export const firstStartup = (s) => String(s || '').split(',')[0].trim();
/** Hit levels as the framedata card writes them ("m, h" -> "m,h"). */
export const levels = (s) => String(s || '').replace(/\s+/g, '');

/**
 * Card fields from the database for a framedata/notation overlay with "moveRef": { "character", "input" }.
 * Only fills what the overlay doesn't set itself.
 */
export function applyMoveRef(ov) {
  const ref = ov.moveRef;
  if (!ref) return { ov };
  const charId = resolveCharacterId(ref.character);
  const doc = loadCharacterMoves(charId);
  if (!doc) return { ov, error: `moveRef: no move list for "${ref.character}". Run: fe sync-moves ${charId}` };
  const m = getMove(charId, ref.input);
  if (!m) return { ov, error: `moveRef: ${doc.character.name} has no move "${ref.input}". Search: fe move ${charId} ${ref.input}` };
  const out = { ...ov };
  const set = (k, v) => { if ((out[k] === undefined || out[k] === '') && v !== undefined && v !== '') out[k] = v; };
  if (ov.type === 'framedata') {
    set('character', doc.character.name);
    set('move', m.name || undefined);
    set('input', m.command);
    const fields = ref.fields || ['startup', 'block', 'hit', 'ch', 'level'];
    if (fields.includes('startup')) set('startup', firstStartup(m.startup));
    if (fields.includes('block')) set('block', m.block);
    if (fields.includes('hit')) set('hit', m.hit);
    if (fields.includes('ch') && m.counterHit && m.counterHit !== m.hit) set('ch', m.counterHit);
    if (fields.includes('level')) set('level', levels(m.hitLevel));
    if (fields.includes('damage') && m.damage) out.extra = [...(out.extra || []), { label: 'Damage', value: m.damage }];
  } else if (ov.type === 'notation') {
    set('input', m.command);
    set('caption', m.name || undefined);
    set('label', `${doc.character.name} ${channelCommand(m.command)}`);
  } else if (ov.type === 'clip') {
    if (!m.video && !ov.src) return { ov, error: `moveRef: ${doc.character.name} ${m.command} has no video clip in the move list. Use "src" with your own clip.` };
    set('label', `${doc.character.name} ${channelCommand(m.command)}`);
    set('caption', m.name || undefined);
    out.charId = charId;
    out.moveVideo = m.video;
  }
  return { ov: out, move: m, character: doc.character };
}

/** Local path of a move's clip (in the cache; downloaded by ensureClip). */
export function clipPath(charId, video) {
  return path.join(cacheDir(), 'moves', charId, video.file.replace(/[^\w.+,-]/g, '_'));
}

/** Download a move's clip once (TekkenDocs CDN, then wavu.wiki). Returns the local path. */
export async function ensureClip(charId, video) {
  const out = clipPath(charId, video);
  if (fs.existsSync(out) && fs.statSync(out).size > 0) return out;
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const tried = [];
  for (const url of [video.tekkendocs, video.wavu].filter(Boolean)) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, redirect: 'follow' });
      if (!r.ok || !/video|octet/.test(r.headers.get('content-type') || '')) { tried.push(`${url} (HTTP ${r.status})`); continue; }
      fs.writeFileSync(out, Buffer.from(await r.arrayBuffer()));
      return out;
    } catch (e) { tried.push(`${url} (${e.message})`); }
  }
  throw new Error(`Could not download the clip ${video.file}: ${tried.join('; ')}`);
}

/** Differences between two syncs of one character (patch changes). */
export function diffMoves(oldDoc, newDoc) {
  const KEYS = ['command', 'name', 'hitLevel', 'damage', 'startup', 'block', 'hit', 'counterHit', 'recovery'];
  const before = new Map((oldDoc?.moves || []).map((m) => [m.id, m]));
  const after = new Map((newDoc?.moves || []).map((m) => [m.id, m]));
  const added = [], removed = [], changed = [];
  for (const [id, m] of after) {
    const o = before.get(id);
    if (!o) { added.push(m); continue; }
    const d = KEYS.filter((k) => (o[k] || '') !== (m[k] || '')).map((k) => ({ field: k, from: o[k] || '', to: m[k] || '' }));
    if (d.length) changed.push({ id, command: m.command, name: m.name, changes: d });
  }
  for (const [id, m] of before) if (!after.has(id)) removed.push(m);
  return { added, removed, changed };
}
