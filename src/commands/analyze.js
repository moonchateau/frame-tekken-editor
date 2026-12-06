import path from 'node:path';
import { config } from '../lib/paths.js';
import { exists, mtime, readJSON, writeJSON, writeText, log, clamp, round } from '../lib/util.js';
import { loadProject, loadTranscript, emptyEdit, saveEdit } from '../lib/project.js';
import { allWords } from '../lib/transcript.js';
import { findMentions, getTerm, getCharacter } from '../lib/glossary.js';
import { detectSpokenNotation } from '../lib/notation.js';
import { fmtShort, overlaySpan } from '../lib/time.js';
import { readingSeconds } from '../lib/validate.js';

function segAt(tr, t) {
  return tr.segments.find((s) => s.start <= t + 0.01 && s.end >= t - 0.01) || tr.segments.reduce((best, s) => (Math.abs(s.start - t) < Math.abs(best.start - t) ? s : best), tr.segments[0]);
}

const EN_NUM = 'one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty';
const ID_NUM = '(?:satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan)(?: belas| puluh)?|sepuluh|sebelas';
// English + Bahasa Indonesia frame talk ("minus sepuluh", "plus frame", "aman kalau diblok", "bisa di-punish", "startup-nya i15")
const FRAME_TALK = new RegExp([
  String.raw`\b(?<![1-4] )(?:minus|negative|plus|min)\s+(?:\d{1,2}|${EN_NUM}|${ID_NUM})\b`,
  String.raw`(?:^|\s)[+-]\d{1,2}\b`, String.raw`\bi\d{2}\b`, String.raw`\b(?:\d{1,2}|${ID_NUM})\s+frames?\b`,
  String.raw`\bframe (?:data|advantage|disadvantage)\b`, String.raw`\b(?:plus|minus) frames?\b`,
  String.raw`\blaunch punish\w*\b`, String.raw`\bon block\b`, String.raw`\bunsafe\b`,
  String.raw`\baman (?:kalau|kalo|pas|saat|waktu) (?:di|ke)?-?blo(?:ck|k)\b`, String.raw`\bbisa (?:di|ke)-?punish\b`,
  String.raw`\bstart ?up(?:-?nya)?\s+(?:i?\d{1,2}|${ID_NUM})\b`,
].join('|'), 'gi');

export async function scan(slug) {
  const ctx = await loadProject(slug, { requireSource: false });
  const tr = loadTranscript(ctx);
  if (!tr) throw new Error(`No transcript. Run: fe transcribe ${ctx.slug}  (or fe import-transcript ${ctx.slug} file.srt)`);
  const words = allWords(tr);
  const hits = findMentions(words);
  const terms = new Map(), chars = new Map();
  for (const h of hits) {
    const seg = segAt(tr, h.start);
    const entry = { t: round(h.start, 2), end: round(h.end, 2), alias: h.alias, context: seg ? seg.text.slice(0, 200) : '' };
    if (h.kind === 'term') {
      const t = getTerm(h.id);
      if (!terms.has(h.id)) terms.set(h.id, { id: h.id, term: t.term, category: t.category, autoDraft: t.autoDraft !== false, hits: [] });
      terms.get(h.id).hits.push(entry);
    } else {
      const c = getCharacter(h.id);
      if (!chars.has(h.id)) chars.set(h.id, { id: h.id, name: c.name, hits: [] });
      chars.get(h.id).hits.push(entry);
    }
  }
  const notation = detectSpokenNotation(words).map((n) => ({ ...n, start: round(n.start, 2), end: round(n.end, 2), context: segAt(tr, n.start)?.text.slice(0, 200) || '' }));
  const frameTalk = [];
  for (const s of tr.segments) {
    const m = s.text.match(FRAME_TALK);
    if (m) frameTalk.push({ t: round(s.start, 2), end: round(s.end, 2), matches: [...new Set(m.map((x) => x.trim()))], text: s.text });
  }
  const result = {
    createdAt: new Date().toISOString(),
    terms: [...terms.values()].sort((a, b) => a.hits[0].t - b.hits[0].t),
    characters: [...chars.values()].sort((a, b) => b.hits.length - a.hits.length),
    notation, frameTalk,
  };
  writeJSON(ctx.paths.scanJson, result);

  const md = [
    `# Scan: ${ctx.slug}`,
    '',
    'Auto-detected from the transcript. Use it to decide overlays; it is not a script. `auto` = eligible for `fe draft`.',
    '',
    '## Glossary terms (by first mention)',
    '| first | term | id | category | mentions | auto |',
    '|---|---|---|---|---|---|',
    ...result.terms.map((t) => `| ${fmtShort(t.hits[0].t)} | ${t.term} | ${t.id} | ${t.category} | ${t.hits.length} | ${t.autoDraft ? 'yes' : 'no'} |`),
    '',
    '## Characters mentioned',
    ...result.characters.map((c) => `- ${c.name} (\`${c.id}\`): ${c.hits.length}× (first ${fmtShort(c.hits[0].t)})`),
    '',
    '## Spoken notation candidates (verify against the footage!)',
    ...(notation.length ? notation.map((n) => `- ${fmtShort(n.start)} \`${n.input}\` ← "${n.spoken}" — ${n.context}`) : ['- none']),
    '',
    '## Frame-data talk (possible framedata cards)',
    ...(frameTalk.length ? frameTalk.map((f) => `- ${fmtShort(f.t)} [${f.matches.join(', ')}] ${f.text}`) : ['- none']),
    '',
    '## Mention timeline',
    ...result.terms.flatMap((t) => t.hits.map((h) => ({ t: h.t, line: `- ${fmtShort(h.t)} **${t.id}** — ${h.context}` }))).sort((a, b) => a.t - b.t).map((x) => x.line),
    '',
  ].join('\n');
  writeText(ctx.paths.scanMd, md);
  log.ok(`Scan: ${result.terms.length} glossary terms, ${result.characters.length} characters, ${notation.length} notation candidates, ${frameTalk.length} frame-data mentions`);
  log.info(`Read: ${path.relative(process.cwd(), ctx.paths.scanMd)}`);
  if (result.characters.length && !(ctx.project.characters || []).length) {
    log.info(`Tip: set "characters" in project.json (e.g. ${JSON.stringify(result.characters.slice(0, 2).map((c) => c.id))}) to improve transcription prompts.`);
  }
}

/** Create a first-pass edit.json from scan results. Every drafted overlay has review:true. */
export async function draft(slug, opts = {}) {
  const ctx = await loadProject(slug);
  if (!exists(ctx.paths.scanJson) || mtime(ctx.paths.scanJson) < mtime(ctx.paths.transcriptJson)) await scan(slug);
  const sc = readJSON(ctx.paths.scanJson);
  const cfg = config().draft;
  const existing = ctx.edit?.overlays || [];
  if (existing.length && !opts.force && !opts.merge) throw new Error(`edit.json already has ${existing.length} overlays. Use --merge to add drafts, or --force to replace them.`);
  const base = opts.force || !ctx.edit ? emptyEdit(opts.style || ctx.edit?.style) : ctx.edit;
  if (opts.style) base.style = opts.style;
  const keep = opts.force ? [] : existing;
  const placed = keep.map((o) => { try { return { id: o.id, ...overlaySpan(o) }; } catch { return null; } }).filter(Boolean);
  const dur = ctx.media.duration;
  const out = [];
  const skipped = [];
  const usedIds = new Set(keep.map((o) => o.id));
  const maxC = ctx.layout.maxConcurrent || 2;

  const tryPlace = (ov, wantStart, len) => {
    let start = Math.max(0, wantStart);
    for (let tries = 0; tries < 6; tries++) {
      const end = Math.min(dur, start + len);
      const overlapping = placed.filter((p) => p.start < end && p.end > start);
      const perMinute = placed.filter((p) => p.start > start - 60 && p.start <= start).length;
      if (overlapping.length < maxC && perMinute < cfg.maxCardsPerMinute) {
        ov.start = round(start, 2); ov.end = round(end, 2);
        placed.push({ id: ov.id, start: ov.start, end: ov.end });
        out.push(ov);
        return true;
      }
      if (overlapping.length >= maxC) {
        const next = Math.min(...overlapping.map((p) => p.end)) + 0.1;
        if (next - wantStart > 4) break;
        start = next;
      } else break;
    }
    skipped.push(`${ov.id} @ ${fmtShort(wantStart)}`);
    return false;
  };
  const uid = (s) => { let id = s, k = 2; while (usedIds.has(id)) id = `${s}-${k++}`; usedIds.add(id); return id; };

  // glossary term cards: first mention (+ re-mention after repeatAfterSec)
  const events = [];
  for (const t of sc.terms) {
    if (!t.autoDraft) continue;
    if (keep.some((o) => o.termId === t.id) && !opts.force) continue;
    let last = -Infinity;
    for (const h of t.hits) {
      if (h.t - last >= cfg.repeatAfterSec) { events.push({ kind: 'term', t: h.t, id: t.id, quote: h.context }); last = h.t; }
    }
  }
  for (const n of sc.notation || []) events.push({ kind: 'notation', t: n.start, input: n.input, quote: `${n.spoken} — ${n.context}` });
  events.sort((a, b) => a.t - b.t);

  for (const e of events) {
    if (e.kind === 'term') {
      const ov = { id: uid(`term-${e.id}`), type: 'term', start: 0, end: 0, termId: e.id, anchor: cfg.termAnchor, review: true, source: 'auto', quote: e.quote };
      const len = clamp(readingSeconds(ov) + 0.5, cfg.minDuration, cfg.maxDuration);
      tryPlace(ov, e.t - cfg.lead, len);
    } else {
      const ov = { id: uid('notation'), type: 'notation', start: 0, end: 0, input: e.input, anchor: cfg.notationAnchor, review: true, source: 'auto', quote: e.quote };
      tryPlace(ov, e.t - cfg.lead, clamp(readingSeconds(ov) + 1, cfg.minDuration, 6));
    }
  }
  base.overlays = [...keep, ...out].sort((a, b) => overlaySpan(a).start - overlaySpan(b).start);
  saveEdit(ctx, base);
  log.ok(`Drafted ${out.length} overlays (${out.filter((o) => o.type === 'term').length} term cards, ${out.filter((o) => o.type === 'notation').length} notation) → edit.json. All flagged review:true.`);
  if (skipped.length) log.warn(`Skipped ${skipped.length} (screen too busy): ${skipped.slice(0, 8).join(', ')}${skipped.length > 8 ? '…' : ''}`);
  log.info('Next: review each overlay against the transcript/frames, add chapter titles, notes and framedata cards by hand, remove review flags, then fe validate.');

}
