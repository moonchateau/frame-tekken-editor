/**
 * Hit candidates from the practice-mode HUD.
 *
 * Practice mode updates the HUD numbers (defender HEALTH, combo count, last-hit and total damage) on the exact
 * frame a hit lands. The numbers sit on a see-through band over the moving scene and flash on every hit, so a
 * single region is noisy. The detector looks for a *step* (the next K frames differ from the previous K) in each
 * region and keeps a moment only when most regions agree (lower median of the per-region scores).
 *
 * Per region: step = |mean(next K frames) - mean(previous K)|, also required `persist` frames further out (a hit flash
 * fades, a changed number stays), normalized by the quiet-frame level (25th percentile). Measured on real footage:
 * ~85 % of hits found, usually within 1-3 frames, plus extra candidates (camera moves, health resets after a combo,
 * damage ticks without a new hit). Treat the result as candidates and confirm them on the HUD sheet.
 */

/** HUD regions for an attacker on the left (P1). Fractions of the frame. */
export const DEFAULT_HUD = {
  rois: {
    health: { x: 0.684, y: 0.040, w: 0.048, h: 0.028 }, // defender "HEALTH 135 (14)" digits
    combo: { x: 0.130, y: 0.283, w: 0.040, h: 0.042 }, // "4 Hit Combo" number
    lastDamage: { x: 0.205, y: 0.335, w: 0.032, h: 0.038 }, // "(14)" damage of the last hit
    damage: { x: 0.135, y: 0.330, w: 0.045, h: 0.045 }, // "55 Damage" total
  },
  // bigger crops shown on the HUD readout sheet (readable numbers)
  sheet: {
    combo: { x: 0.125, y: 0.270, w: 0.125, h: 0.110 },
    health: { x: 0.635, y: 0.032, w: 0.125, h: 0.045 },
  },
};

/** Mirror a region for an attacker on the right (P2): the combo counter and the defender's health swap sides. */
export const mirror = (r) => ({ ...r, x: Math.max(0, 1 - r.x - r.w) });

export function hudFor(side = 'p1', hud = DEFAULT_HUD) {
  if (side !== 'p2') return hud;
  const m = (o) => Object.fromEntries(Object.entries(o).map(([k, r]) => [k, mirror(r)]));
  return { rois: m(hud.rois), sheet: m(hud.sheet) };
}

/**
 * Detect hit candidates.
 * series: { name: [Float32Array|Uint8Array per frame] } pixel vectors of each region (same frame count).
 * opts: { fps, from=0, k=3, threshold=3, strong=4.5, minGap=0.12, gate='health', persist=10 (frames), baseline=0.25 }
 * Returns [{ t, frame, score, strength:'strong'|'weak', parts:{name:score} }]
 */
export function detectHits(series, opts = {}) {
  const { fps, from = 0, k = 3, threshold = 3, strong = 4.5, minGap = 0.12, gate = 'health' } = opts;
  const names = Object.keys(series);
  const N = Math.min(...names.map((n) => series[n].length));
  if (!fps || N < 2 * k + 2) return [];
  const z = {};
  for (const name of names) {
    const V = series[name];
    const L = V[0].length;
    const s = new Float64Array(N);
    const lag = opts.persist ?? 10; // also require the change to still be there `lag` frames later (hit flashes fade, numbers stay)
    for (let t = k; t + k <= N; t++) {
      let acc = 0, accL = 0;
      const okL = lag > 0 && t - lag - k >= 0 && t + lag + k <= N;
      for (let i = 0; i < L; i++) {
        let a = 0, b = 0;
        for (let q = 0; q < k; q++) { a += V[t + q][i]; b += V[t - 1 - q][i]; }
        acc += Math.abs(a - b);
        if (okL) {
          let c = 0, d = 0;
          for (let q = 0; q < k; q++) { c += V[t + lag + q][i]; d += V[t - 1 - lag - q][i]; }
          accL += Math.abs(c - d);
        }
      }
      s[t] = okL ? Math.min(acc, accL) / (k * L) : acc / (k * L);
    }
    const vals = Array.from(s.subarray(k, N - k + 1)).filter((x) => x > 0).sort((a, b) => a - b);
    const med = vals[Math.floor(vals.length * (opts.baseline ?? 0.25))] || 1; // quiet-frame noise level
    z[name] = Array.from(s, (x) => x / med);
  }
  // A hit always changes the defender's HEALTH ("gate" region): score = min(gate, median of the other regions).
  // Without a gate region (custom regions), the lower median of all regions is used.
  const median = (arr) => { const v = arr.slice().sort((a, b) => a - b); const m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
  const lowerMedian = (arr) => { const v = arr.slice().sort((a, b) => a - b); return v[Math.ceil(v.length / 2) - 1]; };
  const others = names.filter((n) => n !== gate);
  const comb = Array.from({ length: N }, (_, t) => (z[gate] && others.length
    ? Math.min(z[gate][t], median(others.map((n) => z[n][t])))
    : lowerMedian(names.map((n) => z[n][t]))));
  const peaks = [];
  for (let t = 1; t < N - 1; t++) {
    if (comb[t] < threshold || comb[t] < comb[t - 1] || comb[t] <= comb[t + 1]) continue;
    const cand = {
      t: from + t / fps, frame: t, score: comb[t],
      parts: Object.fromEntries(names.map((n) => [n, Math.round(z[n][t] * 10) / 10])),
    };
    const last = peaks[peaks.length - 1];
    if (last && cand.t - last.t < minGap) { if (cand.score > last.score) peaks[peaks.length - 1] = cand; } else peaks.push(cand);
  }
  return peaks.map((p) => ({ ...p, t: Math.round(p.t * 1000) / 1000, score: Math.round(p.score * 10) / 10, strength: p.score >= strong ? 'strong' : 'weak' }));
}

/** Group candidates into combos: a gap longer than `gap` seconds starts a new group. */
export function groupHits(hits, gap = 1.2) {
  const groups = [];
  for (const h of hits) {
    const g = groups[groups.length - 1];
    if (g && h.t - g[g.length - 1].t <= gap) g.push(h); else groups.push([h]);
  }
  return groups;
}
