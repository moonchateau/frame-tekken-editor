/**
 * fe sync-moves [characters...]   download / update the Tekken 8 move lists from TekkenDocs
 * fe move <character> [input|name...]   look up a move: frame data, properties, name, video clip
 */
import fs from 'node:fs';
import path from 'node:path';
import { ensureDir, writeJSON, log } from '../lib/util.js';
import { runOk } from '../lib/proc.js';
import { FFMPEG, ffprobe, mediaInfo } from '../lib/ffmpeg.js';
import {
  API, SOURCE, movesDir, slimMove, serializeCharacter, loadCharacterMoves, clearMovesCache, movesIndex, movesFile,
  resolveCharacterId, findMoves, diffMoves, firstStartup, levels, channelCommand, ensureClip, USER_AGENT as UA,
} from '../lib/moves.js';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJSON(url, tries = 3) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    } catch (e) {
      if (i >= tries) throw new Error(`${url}: ${e.message}`);
      await sleep(1500 * i);
    }
  }
}

export async function syncMoves(chars = [], opts = {}) {
  ensureDir(movesDir());
  log.step('Fetching the character list from TekkenDocs…');
  const { characters } = await getJSON(`${API}/characters`);
  const wanted = chars.length ? chars.map(resolveCharacterId) : characters.map((c) => c.id);
  const unknown = wanted.filter((id) => !characters.some((c) => c.id === id));
  if (unknown.length) throw new Error(`Unknown character(s): ${unknown.join(', ')}. Known: ${characters.map((c) => c.id).join(', ')}`);
  const now = new Date().toISOString();
  const report = [];
  let total = 0;
  for (const id of wanted) {
    const info = characters.find((c) => c.id === id);
    const data = await getJSON(`${API}/${id}/framedata`);
    const moves = (data.framesNormal || []).map((m) => slimMove(m, id));
    const doc = {
      character: { id, name: info.displayName, wavuName: info.wavuName, aliases: info.aliasList || [] },
      source: { ...SOURCE, api: `${API}/${id}/framedata`, page: `${SOURCE.url}/t8/${id}` },
      fetchedAt: now,
      stances: data.stances || [],
      moves,
    };
    const old = fs.existsSync(movesFile(id)) ? JSON.parse(fs.readFileSync(movesFile(id), 'utf8')) : null;
    const d = old ? diffMoves(old, doc) : null;
    fs.writeFileSync(movesFile(id), serializeCharacter(doc));
    total += moves.length;
    const note = !d ? 'new' : `${d.changed.length} changed, ${d.added.length} added, ${d.removed.length} removed`;
    log.info(`  ${info.displayName.padEnd(16)} ${String(moves.length).padStart(4)} moves  (${note})`);
    if (d && (d.changed.length || d.added.length || d.removed.length)) report.push({ name: info.displayName, ...d });
    await sleep(Number(opts.delay ?? 400)); // be gentle with the site
  }
  // index: keep entries of characters not synced this time
  const prev = movesIndex();
  const byId = new Map((prev?.characters || []).map((c) => [c.id, c]));
  for (const id of wanted) {
    const info = characters.find((c) => c.id === id);
    const doc = JSON.parse(fs.readFileSync(movesFile(id), 'utf8'));
    byId.set(id, { id, displayName: info.displayName, wavuName: info.wavuName, aliasList: info.aliasList || [], moves: doc.moves.length, fetchedAt: now });
  }
  const order = characters.map((c) => c.id);
  writeJSON(path.join(movesDir(), 'index.json'), {
    source: SOURCE, syncedAt: now,
    characters: [...byId.values()].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)),
  });
  if (report.length) {
    const f = path.join(movesDir(), 'CHANGES.md');
    const head = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '# Move list changes\n\nWritten by `fe sync-moves` when TekkenDocs data changes (patches, corrections).\n';
    const lines = [`\n## ${now.slice(0, 10)}\n`];
    for (const r of report) {
      lines.push(`### ${r.name}`);
      r.changed.forEach((c) => lines.push(`- \`${c.command}\`${c.name ? ` ${c.name}` : ''}: ${c.changes.map((x) => `${x.field} ${x.from || '–'} → ${x.to || '–'}`).join('; ')}`));
      r.added.forEach((m) => lines.push(`- added \`${m.command}\`${m.name ? ` ${m.name}` : ''}`));
      r.removed.forEach((m) => lines.push(`- removed \`${m.command}\`${m.name ? ` ${m.name}` : ''}`));
      lines.push('');
    }
    const [title, ...rest] = head.split(/\n(?=## )/);
    fs.writeFileSync(f, [title.trimEnd() + '\n' + lines.join('\n'), ...rest].join('\n'));
    log.ok(`Changes since the last sync written to ${path.relative(process.cwd(), f)}`);
  }
  clearMovesCache();
  log.ok(`${wanted.length} character(s), ${total} moves → ${path.relative(process.cwd(), movesDir())}`);
  log.info(SOURCE.credit);
}

const dash = (v) => (v === undefined || v === null || v === '' ? '–' : v);

function printMove(m, charName) {
  const ch = channelCommand(m.command);
  console.log(`${charName} · ${m.command}${ch !== m.command ? ` (on screen: ${ch})` : ''}${m.name ? ` · ${m.name}` : ''}`);
  console.log(`  Startup ${dash(m.startup)}   Block ${dash(m.block)}   Hit ${dash(m.hit)}   CH ${dash(m.counterHit || m.hit)}   Recovery ${dash(m.recovery)}${m.recoveryState ? ` (${m.recoveryState})` : ''}`);
  console.log(`  Hit level ${dash(m.hitLevel)}   Damage ${dash(m.damage)}${m.tags ? `   Tags ${Object.entries(m.tags).map(([k, v]) => (v ? `${k}:${v}` : k)).join(' ')}` : ''}`);
  if (m.notes) console.log('  ' + m.notes.split('\n').map((l) => l.replace(/^\*+\s*/, '')).filter(Boolean).join(' · '));
  if (m.video) console.log(`  Video: ${m.video.tekkendocs}\n         ${m.video.wavu}`);
}

function row(m) {
  return `  ${m.command.padEnd(22)} ${(m.name || '').slice(0, 30).padEnd(30)} ${firstStartup(m.startup).padEnd(9)} ${dash(m.block).toString().padEnd(7)} ${dash(m.hit)}`;
}

async function downloadVideo(charId, m) {
  const out = await ensureClip(charId, m.video);
  // contact sheet of the clip (every 0.1 s) to compare the animation with the footage
  const sheet = out.replace(/\.mp4$/i, '_sheet.jpg');
  const dur = mediaInfo(await ffprobe(out)).duration || 3;
  const rows = Math.max(1, Math.min(10, Math.ceil((dur * 10) / 6)));
  await runOk(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', '-i', out, '-vf', `fps=10,scale=320:-2,tile=6x${rows}`, '-frames:v', '1', sheet]);
  return { clip: out, sheet };
}

export async function move(charQ, queryParts = [], opts = {}) {
  const charId = resolveCharacterId(charQ);
  const doc = loadCharacterMoves(charId);
  if (!doc) throw new Error(`No move list for "${charQ}". Run: fe sync-moves ${charId}   (or fe sync-moves for every character)`);
  const name = doc.character.name;
  const query = queryParts.join(' ').trim();
  if (!query) {
    console.log(`${name}: ${doc.moves.length} moves (TekkenDocs, fetched ${doc.fetchedAt.slice(0, 10)})`);
    console.log(`  ${'input'.padEnd(22)} ${'name'.padEnd(30)} ${'startup'.padEnd(9)} ${'block'.padEnd(7)} hit`);
    doc.moves.forEach((m) => console.log(row(m)));
    return;
  }
  // a sequence ("df1,1 > 1+2") is looked up move by move
  const parts = query.split('>').map((s) => s.trim()).filter(Boolean);
  const found = [];
  for (const q of parts) {
    const r = findMoves(charId, q);
    const best = r.exact[0] || (r.byName.length === 1 ? r.byName[0] : null);
    if (opts.json) { console.log(JSON.stringify(best || r, null, 2)); continue; }
    if (best) { printMove(best, name); found.push(best); }
    else console.log(`${name}: no move "${q}".`);
    const more = [...r.longer, ...(best ? [] : r.byName)].filter((m) => m !== best);
    if (more.length) { console.log(best ? '  Strings that continue it:' : '  Did you mean:'); more.slice(0, 12).forEach((m) => console.log(row(m))); }
    if (parts.length > 1) console.log('');
  }
  if (opts.card && found.length) {
    const m = found[0];
    const fd = { id: `fd-${charId}-${m.command.replace(/[^\w]+/g, '')}`, type: 'framedata', start: 0, end: 7, moveRef: { character: charId, input: m.command } };
    const nt = { id: `n-${charId}-${m.command.replace(/[^\w]+/g, '')}`, type: 'notation', start: 0, end: 5, input: found.map((x) => x.command).join(' > '), label: `${name} ${found.map((x) => channelCommand(x.command)).join(' > ')}`, ...(parts.length === 1 && m.name ? { caption: m.name } : {}) };
    console.log(`\nframedata card (numbers filled from the move list at render time; set start/end${m.video ? '; add "clip": true to play the move clip under it' : ''}):`);
    console.log(JSON.stringify(fd));
    console.log('notation card:');
    console.log(JSON.stringify(nt));
    console.log(`Renders as: ${[m.name, firstStartup(m.startup) && `startup ${firstStartup(m.startup)}`, m.block && `block ${m.block}`, m.hit && `hit ${m.hit}`, m.hitLevel && `level ${levels(m.hitLevel)}`].filter(Boolean).join(', ')}`);
  }
  if (opts.video) {
    for (const m of found) {
      if (!m.video) { log.warn(`${m.command}: no video clip in the move list.`); continue; }
      const v = await downloadVideo(charId, m);
      log.ok(`${m.command} clip: ${v.clip}`);
      log.info(`  frame sheet (every 0.1 s): ${v.sheet}`);
    }
  }
  if (!opts.json) console.log(`\n${SOURCE.credit}. Fetched ${doc.fetchedAt.slice(0, 10)}; update with: fe sync-moves ${charId}`);
}
