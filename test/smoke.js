/**
 * Smoke test: unit checks + an end-to-end run on a generated 4-second clip.
 *   npm test          (≈ 30–60 s)
 * Uses .cache/smoke as a throwaway projects folder (FE_PROJECTS_DIR), so real projects are untouched.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT } from '../src/lib/paths.js';
import { parseTime, fmtShort } from '../src/lib/time.js';
import { parseNotation, notationToString, detectSpokenNotation } from '../src/lib/notation.js';
import { findMentions, getTerm, glossary, characters, categoryLabel } from '../src/lib/glossary.js';
import { locale, localized, t as tr } from '../src/lib/i18n.js';
import { placeAll, intersects } from '../src/lib/layout.js';
import { renderOverlay } from '../src/render/cards.js';
import { listStyles, loadStyle } from '../src/render/styles.js';
import { prepareIcons } from '../src/render/icons.js';
import { SAMPLE_CARDS, SAMPLE_TITLES } from '../src/commands/gallery.js';
import { expandCounter, counterProblems } from '../src/lib/counter.js';
import { detectHits, hudFor, DEFAULT_HUD } from '../src/lib/hits.js';
import { overlaySpan, fmtPrecise } from '../src/lib/time.js';
import { normCommand, channelCommand, findMoves, getMove, applyMoveRef, resolveCharacterId, diffMoves, clearMovesCache } from '../src/lib/moves.js';

const MOVES_FIXTURE = path.join(ROOT, 'test', 'fixtures', 'moves');
process.env.FE_MOVES_DIR = MOVES_FIXTURE; // small fixed move list, so a patch never breaks the tests
clearMovesCache();

let passed = 0;
const t = (name, fn) => {
  try { fn(); passed++; console.log(`  ok  ${name}`); } catch (e) { console.error(`  FAIL ${name}\n${e.stack}`); process.exitCode = 1; }
};

console.log('unit');
t('parseTime', () => {
  assert.equal(parseTime(12.5), 12.5);
  assert.equal(parseTime('75.2'), 75.2);
  assert.equal(parseTime('1:15.5'), 75.5);
  assert.equal(parseTime('0:01:15.5'), 75.5);
  assert.throws(() => parseTime('abc'));
  assert.equal(fmtShort(75.5), '1:15.5');
});
t('parseNotation', () => {
  assert.equal(notationToString(parseNotation('df1,2')), 'df1,2');
  assert.deepEqual(parseNotation('1+2')[0], { t: 'btn', v: ['1', '2'] });
  assert.equal(parseNotation('f,F+2')[2].held, true);
  assert.equal(parseNotation('d/f+1')[0].v, 'df');
  assert.equal(parseNotation('qcf+2').filter((x) => x.t === 'dir').length, 3);
  assert.equal(parseNotation('ws4')[0].t, 'chip');
  assert.equal(parseNotation('H.2+3')[0].v, 'H.');
  assert.equal(parseNotation('f,n,d,df:2').filter((x) => x.t === 'op')[0].v, ':');
});
t('detectSpokenNotation', () => {
  const words = 'Jin punishes with down forward 1 too then'.split(' ').map((w, i) => ({ w, start: i * 0.3, end: i * 0.3 + 0.25 }));
  const c = detectSpokenNotation(words);
  assert.equal(c.length, 1);
  assert.equal(c[0].input, 'df+1,2');
  // Bahasa Indonesia
  const id = (str) => detectSpokenNotation(str.split(' ').map((w, i) => ({ w, start: i * 0.3, end: i * 0.3 + 0.25 }))).map((x) => x.input);
  assert.deepEqual(id('punish pakai bawah depan satu dua'), ['df+1,2']);
  assert.deepEqual(id('dia tekan dua tambah tiga'), ['2+3']);
  assert.deepEqual(id('di bawah satu menit'), [], 'preposition + direction is not an input');
});
t('glossary integrity', () => {
  const g = glossary();
  const ids = new Set(g.terms.map((x) => x.id));
  assert.equal(ids.size, g.terms.length, 'duplicate ids');
  for (const term of g.terms) {
    assert.ok(term.short && term.short.length <= 130, `short text too long: ${term.id}`);
    const idShort = term.i18n?.id?.short;
    assert.ok(idShort && idShort.length <= 140, `missing/too long Indonesian card text: ${term.id}`);
    for (const r of term.related || []) assert.ok(ids.has(r), `bad related ${term.id} -> ${r}`);
    assert.ok(g.categories[term.category], `unknown category ${term.category}`);
  }
  assert.ok(characters().characters.length >= 40);
});
t('findMentions', () => {
  const words = 'He used Heat Burst then a Korean backdash vs Kazuya'.split(' ').map((w, i) => ({ w, start: i, end: i + 0.5 }));
  const ids = findMentions(words).map((m) => m.id);
  assert.ok(ids.includes('heat-burst'));
  assert.ok(ids.includes('korean-backdash'));
  assert.ok(ids.includes('kazuya'));
  assert.ok(!ids.includes('heat'), 'longest match should win');
  assert.equal(getTerm('KBD').id, 'korean-backdash');
  const idWords = 'tadi dipunish Kazuyanya terus combo-nya nempel tembok darah putih-nya hilang'.split(' ').map((w, i) => ({ w, start: i, end: i + 0.5 }));
  const idIds = findMentions(idWords).map((m) => m.id);
  for (const want of ['punish', 'kazuya', 'wall-splat', 'recoverable-health']) assert.ok(idIds.includes(want), `Indonesian: ${want} in ${idIds}`);
});
t('locale: Indonesian card text + labels', () => {
  assert.equal(locale(), 'id');
  assert.match(localized(getTerm('heat-burst'), 'short'), /Aktivasi Heat/);
  assert.equal(tr('note.warning'), 'Hati-hati');
  assert.equal(categoryLabel('defense'), 'Bertahan');
});
t('layout avoids facecam + HUD and stacks', () => {
  const L = { facecam: { x: 0.36, y: 0.7, w: 0.28, h: 0.3 }, hudTop: 0.16, margin: 0.025, gap: 0.012 };
  const items = [
    { id: 'a', start: 0, end: 5, w: 600, h: 300, anchor: 'mid-left' },
    { id: 'b', start: 1, end: 6, w: 600, h: 300, anchor: 'mid-left' },
    { id: 'c', start: 0, end: 5, w: 500, h: 200, anchor: 'bottom-center' },
  ];
  const { placed, warnings } = placeAll(items, 1920, 1080, L);
  assert.equal(warnings.length, 0, JSON.stringify(warnings));
  const a = placed.find((p) => p.id === 'a'), b = placed.find((p) => p.id === 'b'), c = placed.find((p) => p.id === 'c');
  assert.ok(b.y >= a.y + a.h || b.y + b.h <= a.y, 'a and b must not overlap');
  assert.ok(c.y + c.h <= 0.7 * 1080, 'bottom-center must sit above the facecam');
  assert.ok(a.y >= 0.16 * 1080, 'below HUD');
});
t('layout: protect zones (timed) and highlights are kept clear', () => {
  const L = { facecam: { x: 0.36, y: 0.7, w: 0.28, h: 0.3 }, hudTop: 0.16 };
  const hit = (p, r) => p.x < r.x + r.w && p.x + p.w > r.x && p.y < r.y + r.h && p.y + p.h > r.y;
  // protect the right half of the frame from 10 to 20 s (e.g. the character at the wall)
  const zone = { name: 'jin', x: 960, y: 0, w: 960, h: 1080, start: 10, end: 20 };
  const card = (id, start, end) => ({ id, start, end, w: 400, h: 150, anchor: 'top-right' });
  const r1 = placeAll([card('during', 12, 15), card('after', 25, 28)], 1920, 1080, L, [zone]);
  const during = r1.placed.find((p) => p.id === 'during'), after = r1.placed.find((p) => p.id === 'after');
  assert.ok(!hit(during, zone), 'card must move out of an active protect zone (to the other side)');
  assert.equal(r1.warnings.length, 0, JSON.stringify(r1.warnings));
  assert.ok(after.x > 960, 'protect zone is not enforced outside its time span');
  // a highlight that starts later still pushes an earlier card away (highlights are placed first)
  const hl = { id: 'hl', start: 13, end: 15, w: 300, h: 300, fixed: { x: 1500, y: 190 }, ov: { type: 'highlight' } };
  const r2 = placeAll([card('early', 12, 16), hl], 1920, 1080, L);
  const early = r2.placed.find((p) => p.id === 'early'), box = r2.placed.find((p) => p.id === 'hl');
  assert.ok(!hit(early, box) || r2.warnings.some((w) => /covers highlight/.test(w.msg)), 'card must not cover a highlight');
});
t('notation: commas hidden by default, ">" separates moves', () => {
  for (const s of listStyles()) assert.notEqual(loadStyle(s.name).notation.separator, 'comma', `${s.name} shows commas`);
  assert.equal(parseNotation('df1,1>1+2').filter((x) => x.t === 'op')[0].v, '>');
});

t('counter: labels, Tornado keeps the count, limit marks Drop, frame-exact steps', () => {
  const ov = { id: 'c', type: 'counter', rect: { x: 0.5, y: 0.2, w: 0.2, h: 0.4 }, labels: { hit: 'Wall Hit {n}' }, limit: 3,
    steps: [{ at: 63.25 }, { at: '1:03.40', kind: 'tornado' }, { at: 63.65 }, { at: 64.25 }, { at: 64.6 }, { at: 64.9, kind: 'total' }], end: 66 };
  const st = expandCounter(ov);
  assert.deepEqual(st.map((x) => x.label), ['Wall Hit 1', 'Tornado (1 Hit)', 'Wall Hit 2', 'Wall Hit 3', 'Wall Hit 4 (Drop)', 'Total 4 Hit']);
  assert.equal(st[1].color, '#16A34A');
  assert.equal(st[4].color, '#F59E0B');
  assert.ok(st.every((x, i) => x.end === (st[i + 1]?.start ?? 66)), 'each step lasts until the next one');
  assert.ok(st.every((x) => x.animation === 'none' && x.type === 'highlight' && x.rect));
  assert.deepEqual(overlaySpan(ov), { start: 63.25, end: 66 });
  assert.deepEqual(overlaySpan({ ...ov, end: undefined }), { start: 63.25, end: 65.9 }, 'no end: last step + 1 s');
  assert.equal(counterProblems(ov).length, 0);
  assert.ok(counterProblems({ ...ov, rect: undefined }).some((p) => /rect/.test(p.msg)));
  assert.ok(counterProblems({ ...ov, end: 64 }).some((p) => /end/.test(p.msg)));
  assert.equal(expandCounter({ ...ov, from: 2, limit: undefined, steps: [{ at: 1 }] })[0].label, 'Wall Hit 3', 'from = count before the first step');
});
t('hits: steps found to the frame, short flashes ignored', () => {
  let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const N = 150, L = 40, series = {};
  for (const name of Object.keys(DEFAULT_HUD.rois)) {
    let level = 80;
    series[name] = Array.from({ length: N }, (_, f) => {
      if (f === 40 || f === 100) level += 50; // a number changes and stays (a hit)
      const flash = f >= 70 && f < 73 ? 90 : 0; // a 3-frame flash that goes away (not a hit)
      return Uint8Array.from({ length: L }, () => Math.min(255, level + flash + Math.round(rnd() * 8)));
    });
  }
  const hits = detectHits(series, { fps: 60, from: 10 });
  const frames = hits.map((h) => h.frame);
  assert.ok(frames.some((f) => Math.abs(f - 40) <= 1) && frames.some((f) => Math.abs(f - 100) <= 1), `steps at 40/100, got ${frames}`);
  assert.ok(!frames.some((f) => f >= 67 && f <= 76), `flash must be ignored, got ${frames}`);
  assert.ok(Math.abs(hits[0].t - (10 + hits[0].frame / 60)) < 1e-3);
  assert.ok(hudFor('p2').rois.health.x < 0.5, 'p2 attacker: defender health on the left');
  assert.equal(fmtPrecise(63.25), '1:03.25');
});

console.log('render every overlay type in every style');
await prepareIcons();
for (const s of listStyles()) {
  t(`style ${s.name}`, () => {
    const style = loadStyle(s.name);
    for (const ov of [...SAMPLE_CARDS, ...SAMPLE_TITLES]) {
      const r = renderOverlay(ov, { style, W: 1920, H: 1080 });
      assert.ok(r.w > 20 && r.h > 20 && r.canvas.width >= r.w, `${ov.id} size`);
    }
    const small = renderOverlay(SAMPLE_CARDS[0], { style, W: 1280, H: 720 });
    assert.ok(small.w < renderOverlay(SAMPLE_CARDS[0], { style, W: 1920, H: 1080 }).w, 'scales with resolution');
  });
}

t('move list: input matching and channel notation', () => {
  assert.equal(normCommand('df+3+4, 1, 2'), normCommand('df3+4,1,2'));
  assert.equal(normCommand('u/f+4'), 'uf4');
  assert.equal(channelCommand('df+3+4,1,2'), 'df3+4,1,2');
  assert.equal(channelCommand('uf+3+4'), 'uf3+4');
  assert.equal(channelCommand('f,n,d,df+2'), 'f,n,d,df2');
  assert.equal(channelCommand('H.WRA.d+3+4'), 'H.WRA.d3+4');
  assert.equal(channelCommand('1+2'), '1+2');
});
t('move list: lookup by input, alias and name', () => {
  assert.equal(resolveCharacterId('Rei'), 'reina');
  assert.equal(resolveCharacterId('kaz'), 'kazuya');
  assert.equal(getMove('reina', 'df1,1').name, 'Muso Tensho');
  const r = findMoves('reina', 'df1');
  assert.equal(r.exact[0].command, 'df+1');
  assert.ok(r.longer.some((m) => m.command === 'df+1,1'), 'strings that continue df1');
  assert.equal(getMove('kazuya', 'wind god').command, 'f,n,d,df+2');
  assert.equal(getMove('reina', 'df9'), null);
});
t('move list: moveRef fills only empty card fields', () => {
  const fd = applyMoveRef({ id: 'a', type: 'framedata', moveRef: { character: 'reina', input: 'df1,1' }, hit: '+8' }).ov;
  assert.equal(fd.character, 'Reina');
  assert.equal(fd.move, 'Muso Tensho');
  assert.equal(fd.startup, 'i13~14');
  assert.equal(fd.block, '-4');
  assert.equal(fd.hit, '+8', 'own value kept');
  assert.equal(fd.level, 'm,h');
  const dmg = applyMoveRef({ id: 'b', type: 'framedata', moveRef: { character: 'reina', input: 'df1,1', fields: ['block', 'damage'] } }).ov;
  assert.equal(dmg.startup, undefined);
  assert.ok(dmg.extra.some((x) => x.label === 'Damage'));
  const nt = applyMoveRef({ id: 'c', type: 'notation', moveRef: { character: 'kazuya', input: 'df3+4,1,2' } }).ov;
  assert.equal(nt.label, 'Kazuya df3+4,1,2');
  assert.equal(nt.caption, 'Kyogeki Goutsuiken');
  assert.match(applyMoveRef({ id: 'd', type: 'framedata', moveRef: { character: 'reina', input: 'df9' } }).error, /no move/);
  assert.match(applyMoveRef({ id: 'e', type: 'framedata', moveRef: { character: 'nobody', input: '1' } }).error, /sync-moves/);
});
t('layout: a clip attached to its card goes below it (above / beside when blocked), outer edges aligned', () => {
  const L = { hudTop: 0.1, facecam: { x: 0.4, y: 0.8, w: 0.2, h: 0.2 }, margin: 0.025, gap: 0.012 };
  const card = { id: 'fd', start: 0, end: 5, w: 500, h: 250, anchor: 'mid-right' };
  const clip = { id: 'fd#clip', start: 0, end: 5, w: 440, h: 300, anchor: 'mid-right', attach: 'fd' };
  const other = { id: 'n', start: 0.5, end: 5, w: 300, h: 100, anchor: 'mid-right' }; // same anchor, comes later
  let { placed } = placeAll([other, clip, card], 1920, 1080, L);
  const p = Object.fromEntries(placed.map((x) => [x.id, x]));
  assert.ok(!intersects(p.n, p['fd#clip']) && !intersects(p.n, p.fd), 'the later card stacks around both');
  assert.equal(p['fd#clip'].x + p['fd#clip'].w, p.fd.x + p.fd.w, 'right edges aligned');
  assert.ok(Math.abs(p['fd#clip'].y - (p.fd.y + p.fd.h + 0.012 * 1080)) < 1.5, 'right under the card');
  ({ placed } = placeAll([card, { ...clip, h: 600 }], 1920, 1080, L));
  const q = Object.fromEntries(placed.map((x) => [x.id, x]));
  assert.ok(q['fd#clip'].x + q['fd#clip'].w <= q.fd.x, 'too tall for below/above: beside the card');
});
t('move list: patch diff', () => {
  const a = { moves: [{ id: 'x', command: 'df+1', block: '-3' }, { id: 'y', command: '1' }] };
  const b = { moves: [{ id: 'x', command: 'df+1', block: '-4' }, { id: 'z', command: '2' }] };
  const d = diffMoves(a, b);
  assert.deepEqual(d.changed[0].changes, [{ field: 'block', from: '-3', to: '-4' }]);
  assert.equal(d.added[0].id, 'z');
  assert.equal(d.removed[0].id, 'y');
});

console.log('end-to-end (generated clip)');
const smokeRoot = path.join(ROOT, '.cache', 'smoke');
fs.rmSync(smokeRoot, { recursive: true, force: true });
const proj = path.join(smokeRoot, 'projects', 'smoke');
fs.mkdirSync(path.join(proj, 'footage'), { recursive: true });
const env = { ...process.env, FE_PROJECTS_DIR: path.join(smokeRoot, 'projects'), FE_MOVES_DIR: MOVES_FIXTURE, FE_CACHE_DIR: path.join(smokeRoot, 'cache') };
const fe = (...args) => {
  const r = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'fe.js'), ...args], { env, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`fe ${args.join(' ')} failed:\n${r.stdout}\n${r.stderr}`);
  return r.stdout;
};
t('generate clip', () => {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=s=1280x720:r=30:d=4',
    '-f', 'lavfi', '-i', 'sine=f=440:d=4', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest',
    path.join(proj, 'footage', 'clip.mp4')], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  // move clips without the network: a local clip ("src") and the fixture's Reina df+1,1 clip already in the cache
  const mk = (out, d) => spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', `testsrc=s=426x240:r=60:d=${d}`,
    '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', out], { encoding: 'utf8' });
  fs.mkdirSync(path.join(proj, 'clips'), { recursive: true });
  fs.mkdirSync(path.join(smokeRoot, 'cache', 'moves', 'reina'), { recursive: true });
  assert.equal(mk(path.join(proj, 'clips', 'move.mp4'), 1.5).status, 0);
  assert.equal(mk(path.join(smokeRoot, 'cache', 'moves', 'reina', 'Reina-df+1,1.mp4'), 1.8).status, 0);
});
t('fe new + probe', () => { assert.match(fe('new', 'smoke'), /1280x720/); });
t('fe import-transcript + scan', () => {
  fs.writeFileSync(path.join(smokeRoot, 't.srt'), '1\n00:00:00,500 --> 00:00:03,500\nDia pakai Heat Burst, terus bawah depan satu dua.\n');
  fe('import-transcript', 'smoke', path.join(smokeRoot, 't.srt'));
  const out = fe('scan', 'smoke');
  assert.match(out, /1 notation candidates/);
});
t('fe draft + validate', () => {
  fe('draft', 'smoke');
  const edit = JSON.parse(fs.readFileSync(path.join(proj, 'edit.json'), 'utf8'));
  assert.ok(edit.overlays.some((o) => o.termId === 'heat-burst'));
  edit.overlays = [
    { id: 'term', type: 'term', start: 0.3, end: 3.8, termId: 'heat-burst' },
    { id: 'n', type: 'notation', start: 1, end: 3.9, input: 'df1,2', label: 'Punish' },
    { id: 'hl', type: 'highlight', start: 0.5, end: 2, rect: { x: 0.1, y: 0.02, w: 0.3, h: 0.05 }, label: 'HUD' },
    { id: 'cnt', type: 'counter', rect: { x: 0.55, y: 0.3, w: 0.3, h: 0.5 }, labels: { hit: 'Wall Hit {n}' }, limit: 2,
      steps: [{ at: 1.0 }, { at: 1.4, kind: 'tornado' }, { at: 1.8 }, { at: 2.3 }], end: 3.0 },
    { id: 'fd', type: 'framedata', start: 2.0, end: 3.9, anchor: 'mid-left', moveRef: { character: 'reina', input: 'df1,1' }, clip: true },
    { id: 'cl', type: 'clip', start: 0.2, end: 1.9, anchor: 'mid-left', src: 'clips/move.mp4', speed: 0.5, credit: false },
  ];
  fs.writeFileSync(path.join(proj, 'edit.json'), JSON.stringify(edit, null, 2));
  assert.match(fe('validate', 'smoke'), /0 errors/);
});
t('fe validate: unknown moveRef is an error, numbers that differ from the move list warn', () => {
  const f = path.join(proj, 'edit.json');
  const keep = fs.readFileSync(f, 'utf8');
  const edit = JSON.parse(keep);
  edit.overlays.push({ id: 'bad', type: 'framedata', start: 0.2, end: 1, moveRef: { character: 'reina', input: 'df9' } });
  fs.writeFileSync(f, JSON.stringify(edit));
  const r = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'fe.js'), 'validate', 'smoke'], { env, encoding: 'utf8' });
  assert.notEqual(r.status, 0);
  assert.match(r.stdout + r.stderr, /bad: moveRef: Reina has no move "df9"/);
  edit.overlays.pop();
  edit.overlays.push({ id: 'off', type: 'framedata', start: 0.2, end: 1, character: 'Kazuya', input: 'df3+4,1,2', startup: 'i18', block: '-12' });
  fs.writeFileSync(f, JSON.stringify(edit));
  assert.match(fe('validate', 'smoke'), /off: frame data differs from the move list.*block -12 \(move list: -19\)/);
  fs.writeFileSync(f, keep);
});
t('fe move (lookup + card)', () => {
  const out = fe('move', 'rei', 'df1,1', '--card');
  assert.match(out, /Muso Tensho/);
  assert.match(out, /"moveRef":\{"character":"reina","input":"df\+1,1"\}/);
  assert.match(out, /"label":"Reina df1,1"/);
  assert.match(out, /tekkendocs\.com/);
});
t('fe still --cues', () => {
  fe('still', 'smoke', '--cues');
  assert.ok(fs.existsSync(path.join(proj, 'work', 'stills', 'cues_grid_01.jpg')));
  for (let i = 1; i <= 4; i++) assert.ok(fs.existsSync(path.join(proj, 'work', 'stills', `cue_cnt_${i}.png`)), `counter step ${i} still`);
  assert.ok(fs.existsSync(path.join(proj, 'work', 'stills', 'cue_fd.png')), 'moveRef framedata still');
  assert.ok(fs.existsSync(path.join(proj, 'work', 'stills', 'cue_cl.png')), 'clip still');
});
t('fe hits (candidates + HUD sheet) and fe sheet --crop', () => {
  const out = fe('hits', 'smoke', '--from', '0.5', '--to', '2.5', '--counter', 'c1');
  assert.match(out, /HUD sheet|hit candidate|No hit candidates/);
  assert.ok(fs.readdirSync(path.join(proj, 'work', 'hits')).some((f) => /^hud_.*.jpg$/.test(f)));
  assert.match(fe('hits', 'smoke', '--show-rois', '--at', '1'), /rois_/);
  assert.match(fe('sheet', 'smoke', '--from', '1', '--to', '1.3', '--every', '0.05', '--crop', '0.4,0.1,0.5,0.7'), /contact sheet/);
});
t('fe render (x264)', () => {
  fe('render', 'smoke', '--encoder', 'x264', '--preset', 'ultrafast');
  const graph = fs.readFileSync(path.join(proj, 'work', 'render', 'graph.txt'), 'utf8');
  assert.equal((graph.match(/setpts=\(PTS-STARTPTS\)\//g) || []).length, 2, 'two clip videos in the graph');
  const cmd = fs.readFileSync(path.join(proj, 'work', 'render', 'command.txt'), 'utf8');
  assert.match(cmd, /-stream_loop -1/);
  const outs = fs.readdirSync(path.join(proj, 'output')).filter((f) => f.endsWith('.mp4'));
  assert.equal(outs.length, 1);
  const probe = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path.join(proj, 'output', outs[0])], { encoding: 'utf8' });
  assert.ok(Math.abs(Number(probe.stdout) - 4) < 0.3, `duration ${probe.stdout}`);
});

console.log(process.exitCode ? '\nSMOKE TEST FAILED' : `\nall ${passed} checks passed`);
