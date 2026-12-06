/**
 * Tekken notation parser.
 *
 * Input examples:  "df1,2"  "f,F+2"  "b+1+2"  "ws4"  "SS 2"  "qcf+2"  "1+2:1"  "uf4,4"  "H.2+3"  "d/f+1"
 * Output tokens:
 *   { t:'dir',  v:'df', held:false }   direction (uppercase in input = held)
 *   { t:'btn',  v:['1','2'] }          one press (several buttons = simultaneous, i.e. 1+2)
 *   { t:'sep' }                        "," next input in sequence
 *   { t:'plus' }                       "+" between a direction and a button (df+1)
 *   { t:'op',   v:'~'|':'|'*'|'>' }    ~ immediately, : just frame, * hold, > cancel into
 *   { t:'chip', v:'WS' }               prefix / stance / state label (WS, FC, SS, H., ZEN...)
 *   { t:'text', v:'(' }                literal text
 */

export const DIRECTIONS = ['ub', 'uf', 'db', 'df', 'u', 'd', 'b', 'f', 'n'];
export const BUTTONS = ['1', '2', '3', '4'];
const DIR_SET = new Set(DIRECTIONS);

export const MOTIONS = {
  qcf: ['d', 'df', 'f'],
  qcb: ['d', 'db', 'b'],
  hcf: ['b', 'db', 'd', 'df', 'f'],
  hcb: ['f', 'df', 'd', 'db', 'b'],
};

/** Known prefixes rendered as chips (uppercase). Anything else alphabetic also becomes a chip. */
export const KNOWN_CHIPS = {
  ws: 'While Standing (rising from crouch)', wr: 'While Running', fc: 'Full Crouch', ss: 'Sidestep',
  ssl: 'Sidestep Left', ssr: 'Sidestep Right', sw: 'Sidewalk', swl: 'Sidewalk Left', swr: 'Sidewalk Right',
  bt: 'Back Turned', cd: 'Crouch Dash', ch: 'Counter Hit', jf: 'Just Frame', 'h.': 'During Heat',
  'r.': 'During Rage', 't!': 'Tornado', 'w!': 'Wall splat/bound', 'f!': 'Floor break', 'bb!': 'Balcony break',
  ff: 'Forward dash', bb: 'Backdash', fcdf: 'Full crouch then down-forward', iws: 'Instant while standing',
};

function splitDirs(lower) {
  // split "dfdf" / "ff" style runs into directions (greedy two-letter first)
  const out = [];
  let i = 0;
  while (i < lower.length) {
    const two = lower.slice(i, i + 2);
    if (['ub', 'uf', 'db', 'df'].includes(two)) { out.push(two); i += 2; continue; }
    const one = lower[i];
    if (['u', 'd', 'b', 'f', 'n'].includes(one)) { out.push(one); i += 1; continue; }
    return null;
  }
  return out;
}

export function parseNotation(input) {
  const s = String(input || '').replace(/([udUD])\/([fbFB])/g, '$1$2').trim();
  const raw = [];
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) { i++; continue; }
    if (ch === ',') { raw.push({ t: 'sep' }); i++; continue; }
    if (ch === '+') { raw.push({ t: 'plus' }); i++; continue; }
    if ('~:*>'.includes(ch)) { raw.push({ t: 'op', v: ch }); i++; continue; }
    if ('()[]/|'.includes(ch)) { raw.push({ t: 'text', v: ch }); i++; continue; }
    if (/\d/.test(ch)) {
      let j = i; while (j < s.length && /\d/.test(s[j])) j++;
      const run = s.slice(i, j);
      if (run.length === 1 && BUTTONS.includes(run)) raw.push({ t: 'btn', v: [run] });
      else raw.push({ t: 'text', v: run });
      i = j; continue;
    }
    if (/[A-Za-z]/.test(ch)) {
      let j = i; while (j < s.length && /[A-Za-z]/.test(s[j])) j++;
      if (j < s.length && (s[j] === '.' || s[j] === '!')) j++;
      const run = s.slice(i, j);
      const lower = run.toLowerCase();
      i = j;
      // x2 / x3 repetition
      if (lower === 'x' && /\d/.test(s[i] || '')) {
        let k = i; while (k < s.length && /\d/.test(s[k])) k++;
        raw.push({ t: 'chip', v: 'x' + s.slice(i, k) }); i = k; continue;
      }
      if (/[.!]$/.test(run)) { raw.push({ t: 'chip', v: run.toUpperCase() }); continue; }
      if (MOTIONS[lower]) { MOTIONS[lower].forEach((d) => raw.push({ t: 'dir', v: d, held: false, motion: lower })); continue; }
      if (DIR_SET.has(lower)) { raw.push({ t: 'dir', v: lower, held: lower !== 'n' && run === run.toUpperCase() }); continue; }
      const parts = lower.length <= 4 && !KNOWN_CHIPS[lower] ? splitDirs(lower) : null;
      if (parts) {
        // keep case per original letters: uppercase segment = held
        let k = 0;
        for (const p of parts) {
          const orig = run.slice(k, k + p.length); k += p.length;
          raw.push({ t: 'dir', v: p, held: p !== 'n' && orig === orig.toUpperCase() });
        }
        continue;
      }
      raw.push({ t: 'chip', v: run.toUpperCase() });
      continue;
    }
    raw.push({ t: 'text', v: ch }); i++;
  }
  // merge "1+2" into one simultaneous press
  const out = [];
  for (let k = 0; k < raw.length; k++) {
    const tok = raw[k];
    const prev = out[out.length - 1];
    if (tok.t === 'btn' && prev && prev.t === 'plus' && out[out.length - 2]?.t === 'btn') {
      out.pop();
      out[out.length - 1] = { t: 'btn', v: [...out[out.length - 1].v, ...tok.v] };
      continue;
    }
    out.push(tok);
  }
  return out;
}

export function notationToString(tokens) {
  return tokens.map((t) => {
    switch (t.t) {
      case 'dir': return t.held ? t.v.toUpperCase() : t.v;
      case 'btn': return t.v.join('+');
      case 'sep': return ',';
      case 'plus': return '+';
      case 'op': return t.v;
      default: return t.v;
    }
  }).join('');
}

/** Icon keys a token list needs (for asset checks): e.g. ['df','1','2'] */
export function iconKeys(tokens) {
  const keys = new Set();
  for (const t of tokens) {
    if (t.t === 'dir' && t.v !== 'n') keys.add(t.v);
    if (t.t === 'btn') t.v.forEach((b) => keys.add(b));
  }
  return [...keys];
}

// ---------------------------------------------------------------------------
// Spoken notation detection ("down forward one two" -> "df+1,2")
// ---------------------------------------------------------------------------
// English + Bahasa Indonesia (commentators mix both: "df satu dua", "bawah depan 2", "d f one").
const BTN_WORDS = { one: '1', '1': '1', two: '2', '2': '2', three: '3', '3': '3', four: '4', '4': '4', satu: '1', dua: '2', tiga: '3', empat: '4' };
// only accepted inside an already-started sequence ("one two" is often transcribed "1 too")
const HOMOPHONES = { too: '2', to: '2', for: '4', won: '1' };
const ID_DIR = { depan: 'f', belakang: 'b', bawah: 'd', atas: 'u' };
// a lone Indonesian direction right after a preposition is ordinary speech ("di bawah satu menit"), not an input
const ID_PREP = new Set(['di', 'ke', 'dari', 'yang', 'paling', 'lebih']);
const PLUS_WORDS = new Set(['plus', 'and', 'tambah']);
const DIR_WORDS = { forward: 'f', back: 'b', down: 'd', up: 'u', df: 'df', db: 'db', uf: 'uf', ub: 'ub', 'd/f': 'df', 'd/b': 'db', 'u/f': 'uf', 'u/b': 'ub' };

/**
 * words: [{ w, start, end }] (raw transcript words). Returns candidates
 * [{ start, end, input, spoken }]. Conservative: needs direction+button, or button "plus" button.
 */
export function detectSpokenNotation(words) {
  const toks = [];
  for (const wd of words) {
    const w = String(wd.w || '').toLowerCase().replace(/[^a-z0-9+/]/g, '');
    if (!w) continue;
    toks.push({ w, start: wd.start, end: wd.end, raw: wd.w });
  }
  const out = [];
  let i = 0;
  const readDir = (k) => {
    const a = toks[k]?.w, b = toks[k + 1]?.w;
    if ((a === 'down' || a === 'up') && (b === 'forward' || b === 'back')) return { v: (a === 'down' ? 'd' : 'u') + (b === 'forward' ? 'f' : 'b'), n: 2 };
    if ((a === 'd' || a === 'u') && (b === 'f' || b === 'b')) return { v: a + b, n: 2 }; // spelled "d f"
    // Indonesian: "bawah depan" / "depan bawah" = df, "atas belakang" = ub, ...
    if (ID_DIR[a] && ID_DIR[b] && 'du'.includes(ID_DIR[a]) !== 'du'.includes(ID_DIR[b])) {
      const v = 'du'.includes(ID_DIR[a]) ? ID_DIR[a] + ID_DIR[b] : ID_DIR[b] + ID_DIR[a];
      return { v, n: 2 };
    }
    if (ID_DIR[a] && !ID_PREP.has(toks[k - 1]?.w)) return { v: ID_DIR[a], n: 1 };
    if (a === 'ws' || a === 'fc') return { v: a, n: 1, chip: true }; // "ws dua
    const m = a && a.match(/^(df|db|uf|ub|d\/f|d\/b|u\/f|u\/b)$/);
    if (m) return { v: DIR_WORDS[m[1]], n: 1 };
    if (a && DIR_WORDS[a] && ['forward', 'back', 'down', 'up'].includes(a)) return { v: DIR_WORDS[a], n: 1 };
    return null;
  };
  const readAttached = (k) => {
    const a = toks[k]?.w;
    const m = a && a.match(/^(df|db|uf|ub|ws|fc|ss|d|b|f|u)\+?([1-4](?:\+[1-4])*)$/);
    return m ? { dir: m[1], btns: m[2].split('+'), n: 1 } : null;
  };
  const readBtn = (k) => (toks[k] && BTN_WORDS[toks[k].w] ? { v: BTN_WORDS[toks[k].w], n: 1 } : null);
  while (i < toks.length) {
    let k = i, parts = [], ok = false;
    const att = readAttached(k);
    const dir = att ? null : readDir(k);
    if (att) {
      parts.push((['ws', 'fc', 'ss'].includes(att.dir) ? att.dir.toUpperCase() + ' ' : att.dir) + att.btns.join('+'));
      k += 1; ok = true;
    } else if (dir) {
      let j = k + dir.n;
      if (PLUS_WORDS.has(toks[j]?.w)) j++;
      const b = readBtn(j);
      if (b) { parts.push(dir.chip ? `${dir.v.toUpperCase()} ${b.v}` : `${dir.v}+${b.v}`); k = j + 1; ok = true; }
    } else {
      const b1 = readBtn(k);
      if (b1 && PLUS_WORDS.has(toks[k + 1]?.w) && readBtn(k + 2)) {
        parts.push(`${b1.v}+${readBtn(k + 2).v}`); k += 3; ok = true;
      }
    }
    if (!ok) { i++; continue; }
    // continuation: ", 2" / "plus 2" / "two" within 0.8 s
    while (k < toks.length) {
      const gap = toks[k].start - toks[k - 1].end;
      if (gap > 0.8) break;
      if (PLUS_WORDS.has(toks[k].w) && readBtn(k + 1)) { parts[parts.length - 1] += '+' + readBtn(k + 1).v; k += 2; continue; }
      const b = readBtn(k) || (HOMOPHONES[toks[k].w] ? { v: HOMOPHONES[toks[k].w], n: 1 } : null);
      if (b) { parts.push(b.v); k += 1; continue; }
      break;
    }
    out.push({
      start: toks[i].start, end: toks[k - 1].end, input: parts.join(','),
      spoken: toks.slice(i, k).map((t) => t.raw).join(' '),
    });
    i = k;
  }
  return out;
}
