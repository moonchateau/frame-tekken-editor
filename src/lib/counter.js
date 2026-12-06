/**
 * `counter` overlay: a hit counter that steps through labelled focus boxes, one per counted moment.
 *
 *   { "id": "kaz-wall", "type": "counter", "rect": {x,y,w,h},
 *     "labels": { "hit": "Wall Hit {n}" }, "limit": 3,
 *     "steps": [ { "at": 63.25 }, { "at": 63.4, "kind": "tornado" }, { "at": 63.65 }, { "at": 64.25 } ],
 *     "end": 65.0 }
 *
 * Each step shows from its `at` until the next step (the last one until `end`, or `hold` seconds).
 * At plan time a counter expands into plain highlight steps (frame-exact, no animation by default),
 * so layout, stills and render treat them like any highlight.
 */
import { parseTime, overlaySpan } from './time.js';

export const COUNTER_KINDS = ['hit', 'tornado', 'total', 'note'];

export const DEFAULT_LABELS = {
  hit: 'Hit {n}',
  tornado: 'Tornado ({n} Hit)',
  total: 'Total {n} Hit',
  note: '{n}',
  over: '{label} (Drop)',
};
export const DEFAULT_COLORS = { tornado: '#16A34A', over: '#F59E0B' };

const fill = (tpl, vars) => String(tpl).replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? String(vars[k]) : m));

/** Start/end of a counter (same as overlaySpan). */
export const counterSpan = (ov) => overlaySpan(ov);

/**
 * Expand a counter into highlight steps.
 * colors: style-level defaults ({ tornado, over }) merged under ov.colors.
 * Returns [{ id, type:'highlight', start, end, rect, label, color?, shape?, animation, n, kind }]
 */
export function expandCounter(ov, colors = {}) {
  const labels = { ...DEFAULT_LABELS, ...(ov.labels || {}) };
  const col = { ...DEFAULT_COLORS, ...colors, ...(ov.colors || {}) };
  const { end } = counterSpan(ov);
  const steps = (ov.steps || []).map((s, i) => ({ ...s, _at: parseTime(s.at, `steps[${i}].at of ${ov.id}`), _i: i }));
  steps.sort((a, b) => a._at - b._at || a._i - b._i);
  let n = ov.from ?? 0;
  const out = [];
  steps.forEach((s, k) => {
    const kind = s.kind || 'hit';
    const counts = s.count ?? kind === 'hit';
    if (counts) n++;
    const over = counts && ov.limit !== undefined && n > ov.limit;
    let label = fill(s.label ?? labels[kind] ?? '{n}', { n });
    if (over) label = fill(labels.over, { label, n, limit: ov.limit });
    const color = s.color || (over ? col.over : kind === 'tornado' ? col.tornado : null) || ov.color || undefined;
    const next = steps[k + 1];
    const stepEnd = next ? next._at : end;
    out.push({
      id: `${ov.id}#${k + 1}`, type: 'highlight', start: s._at, end: stepEnd,
      rect: s.rect || ov.rect, label, ...(color ? { color } : {}), ...(s.shape || ov.shape ? { shape: s.shape || ov.shape } : {}),
      animation: k === 0 && ov.animation ? ov.animation : 'none', n, kind, parent: ov.id,
    });
  });
  return out;
}

/** Problems a counter can have that the JSON schema can't express. Returns [{ msg, warn? }]. */
export function counterProblems(ov) {
  const probs = [];
  const steps = ov.steps || [];
  if (!steps.length) return [{ msg: 'counter has no steps' }];
  if (!ov.rect && steps.some((s) => !s.rect)) probs.push({ msg: 'counter needs a "rect" (or a rect on every step)' });
  let prev = -Infinity;
  steps.forEach((s, i) => {
    let at;
    try { at = parseTime(s.at); } catch (e) { probs.push({ msg: `steps[${i}]: ${e.message}` }); return; }
    if (at < prev) probs.push({ msg: `steps[${i}] at ${at} is before the previous step: keep steps in time order`, warn: true });
    else if (at - prev < 1 / 60 - 1e-6) probs.push({ msg: `steps[${i}] is less than one frame after the previous step`, warn: true });
    prev = at;
    if (s.kind === 'note' && !s.label) probs.push({ msg: `steps[${i}] is a "note" step without a label` });
  });
  try {
    const { end } = counterSpan(ov);
    if (end <= prev) probs.push({ msg: `end (${end}) must be after the last step (${prev})` });
  } catch (e) { probs.push({ msg: e.message }); }
  return probs;
}
