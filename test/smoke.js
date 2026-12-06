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
import { placeAll } from '../src/lib/layout.js';
import { renderOverlay } from '../src/render/cards.js';
import { listStyles, loadStyle } from '../src/render/styles.js';
import { prepareIcons } from '../src/render/icons.js';
import { SAMPLE_CARDS, SAMPLE_TITLES } from '../src/commands/gallery.js';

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

console.log('end-to-end (generated clip)');
const smokeRoot = path.join(ROOT, '.cache', 'smoke');
fs.rmSync(smokeRoot, { recursive: true, force: true });
const proj = path.join(smokeRoot, 'projects', 'smoke');
fs.mkdirSync(path.join(proj, 'footage'), { recursive: true });
const env = { ...process.env, FE_PROJECTS_DIR: path.join(smokeRoot, 'projects') };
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
  ];
  fs.writeFileSync(path.join(proj, 'edit.json'), JSON.stringify(edit, null, 2));
  assert.match(fe('validate', 'smoke'), /0 errors/);
});
t('fe still --cues', () => {
  fe('still', 'smoke', '--cues');
  assert.ok(fs.existsSync(path.join(proj, 'work', 'stills', 'cues_grid_01.jpg')));
});
t('fe render (x264)', () => {
  fe('render', 'smoke', '--encoder', 'x264', '--preset', 'ultrafast');
  const outs = fs.readdirSync(path.join(proj, 'output')).filter((f) => f.endsWith('.mp4'));
  assert.equal(outs.length, 1);
  const probe = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path.join(proj, 'output', outs[0])], { encoding: 'utf8' });
  assert.ok(Math.abs(Number(probe.stdout) - 4) < 0.3, `duration ${probe.stdout}`);
});

console.log(process.exitCode ? '\nSMOKE TEST FAILED' : `\nall ${passed} checks passed`);
