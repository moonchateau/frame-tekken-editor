import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { P, config } from '../lib/paths.js';
import { ensureDir, writeText, deepMerge, log } from '../lib/util.js';
import { planOverlays, drawZones } from '../render/compose.js';
import { listStyles } from '../render/styles.js';
import { fontString } from '../render/fonts.js';

/** Fake Tekken-like gameplay frame (abstract, no game assets) for style previews. */
function drawFakeFrame(c, W, H, L) {
  const s = H / 1080;
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#2b3a55'); g.addColorStop(0.55, '#53627a'); g.addColorStop(0.56, '#3a3326'); g.addColorStop(1, '#1d1912');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.strokeStyle = 'rgba(255,255,255,0.08)'; c.lineWidth = 2 * s;
  for (let i = -10; i <= 10; i++) { c.beginPath(); c.moveTo(W / 2 + i * 60 * s, H * 0.56); c.lineTo(W / 2 + i * 260 * s, H); c.stroke(); }
  // fighters (silhouettes)
  const fighter = (x, col) => {
    c.fillStyle = col;
    c.beginPath(); c.ellipse(x, H * 0.36, 34 * s, 40 * s, 0, 0, Math.PI * 2); c.fill();
    c.fillRect(x - 55 * s, H * 0.40, 110 * s, 200 * s);
    c.fillRect(x - 50 * s, H * 0.58, 40 * s, 190 * s); c.fillRect(x + 10 * s, H * 0.58, 40 * s, 190 * s);
  };
  fighter(W * 0.40, 'rgba(20,20,26,0.85)');
  fighter(W * 0.60, 'rgba(60,20,20,0.85)');
  // HUD
  const barW = W * 0.36, barH = 26 * s, y = 46 * s;
  const bar = (x, flip, pct) => {
    c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(x, y, barW, barH);
    c.fillStyle = '#ffd54a';
    const w = barW * pct; c.fillRect(flip ? x + barW - w : x, y, w, barH);
    c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(x, y + barH + 8 * s, barW * 0.55, 12 * s);
    c.fillStyle = '#ff7a2a'; c.fillRect(flip ? x + barW - barW * 0.55 : x, y + barH + 8 * s, barW * 0.55 * 0.8, 12 * s);
    c.font = fontString({ family: ['Bahnschrift', 'Segoe UI'], weight: 700 }, 24 * s);
    c.fillStyle = '#fff'; c.textBaseline = 'bottom';
    c.fillText(flip ? 'PLAYER 2' : 'PLAYER 1', flip ? x + barW - 120 * s : x, y - 4 * s);
  };
  bar(W * 0.06, false, 0.72); bar(W * 0.58, true, 0.45);
  c.font = fontString({ family: ['Bahnschrift', 'Segoe UI'], weight: 700 }, 54 * s);
  c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'top'; c.fillText('42', W / 2, 30 * s); c.textAlign = 'left';
  // facecam
  const f = L.facecam;
  c.fillStyle = '#121418'; c.fillRect(f.x * W, f.y * H, f.w * W, f.h * H);
  c.strokeStyle = 'rgba(255,255,255,0.3)'; c.lineWidth = 3 * s; c.strokeRect(f.x * W, f.y * H, f.w * W, f.h * H);
  c.fillStyle = 'rgba(255,255,255,0.35)'; c.beginPath(); c.arc((f.x + f.w / 2) * W, (f.y + f.h * 0.48) * H, 60 * s, 0, Math.PI * 2); c.fill();
  c.font = fontString({ family: ['Bahnschrift', 'Segoe UI'], weight: 700 }, 22 * s);
  c.fillText('FACECAM', (f.x + 0.01) * W, (f.y + 0.02) * H + 22 * s);
}

export const SAMPLE_CARDS = [
  { id: 'term', type: 'term', start: 0, end: 10, termId: 'heat-burst', anchor: 'top-left' },
  { id: 'note', type: 'note', start: 0, end: 10, variant: 'tip', title: 'Punish!', text: 'Berhasil block **hellsweep**? Itu launch punishable, balas pakai [ws2] atau launcher [ws] terbaikmu.', anchor: 'mid-right' },
  { id: 'notation', type: 'notation', start: 0, end: 10, label: 'Electric Wind God Fist', input: 'f,n,d,df:2', caption: 'Just frame: tekan 2 bersamaan dengan df', anchor: 'bottom-left' },
  { id: 'framedata', type: 'framedata', start: 0, end: 10, character: 'Jin', move: 'Jab string', input: '1,2', startup: 'i10', block: '+1', hit: '+8', level: 'h,h', anchor: 'top-right' },
  { id: 'hl', type: 'highlight', start: 0, end: 10, rect: { x: 0.058, y: 0.064, w: 0.21, h: 0.04 }, label: 'Heat Gauge' },
];

export const SAMPLE_TITLES = [
  { id: 'chapter', type: 'title', variant: 'chapter', start: 0, end: 10, kicker: 'Bagian 2', text: 'Heat System', subtitle: 'Penjelasan Heat Burst, Engager, Dash dan Smash' },
  { id: 'lower', type: 'title', variant: 'lowerthird', start: 0, end: 10, text: 'Jin vs Kazuya', subtitle: 'Ranked · Tekken King', anchor: 'bottom-left' },
  { id: 'textbox', type: 'textbox', start: 0, end: 10, title: 'Tiga cara masuk Heat', bullets: ['**Heat Burst** [2+3]: punya armor, bisa di tengah combo', 'Move **Heat Engager** saat kena, lalu dash [f]', 'Habiskan dengan **Heat Smash** [H.2+3]'], anchor: 'mid-right' },
  { id: 'banner', type: 'title', variant: 'banner', start: 0, end: 10, text: 'Ronde 3: Final Round', anchor: 'top-center' },
];

async function renderSheet(styleName, overlays, outFile, { W, H, zones = false, bg = null }) {
  const layout = deepMerge(config().layout);
  const ctx = { slug: 'gallery', dir: P.gallery, layout, edit: { version: 1, style: styleName, overlays }, paths: {} };
  const plan = await planOverlays(ctx, { W, H });
  if (plan.errors.length) throw new Error(plan.errors.map((e) => `${e.id}: ${e.msg}`).join('\n'));
  const canvas = createCanvas(W, H);
  const c = canvas.getContext('2d');
  if (bg) c.drawImage(bg, 0, 0, W, H); else drawFakeFrame(c, W, H, layout);
  for (const it of plan.items) c.drawImage(it.card.canvas, it.x - it.card.pad, it.y - it.card.pad);
  if (zones) drawZones(c, layout, W, H, plan.items);
  fs.writeFileSync(outFile, canvas.toBuffer('image/png'));
  return plan;
}

export async function run(opts = {}) {
  const W = 1920, H = 1080;
  ensureDir(P.gallery);
  const bg = opts.bg ? await loadImage(path.resolve(opts.bg)) : null;
  const def = config().defaultStyle;
  const styles = listStyles().filter((s) => !opts.style || s.name === opts.style)
    .sort((a, b) => (b.name === def) - (a.name === def) || a.name.localeCompare(b.name));
  const rows = [];
  for (const st of styles) {
    const a = path.join(P.gallery, `${st.name}-cards.png`);
    const b = path.join(P.gallery, `${st.name}-titles.png`);
    await renderSheet(st.name, SAMPLE_CARDS, a, { W, H, bg });
    await renderSheet(st.name, SAMPLE_TITLES, b, { W, H, bg });
    rows.push(st);
    log.ok(`${st.name}: ${path.relative(P.root, a)}, ${path.relative(P.root, b)}`);
  }
  if (!opts.style) {
    await renderSheet(config().defaultStyle, SAMPLE_CARDS, path.join(P.gallery, 'layout-zones.png'), { W, H, zones: true, bg });
    log.ok('layout zones: docs/style-gallery/layout-zones.png');
  }
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>frame-editor style gallery</title>
<style>body{font-family:Segoe UI,system-ui,sans-serif;background:#111;color:#eee;margin:24px}h2{margin:32px 0 4px}p{color:#aaa;margin:0 0 10px}
.row{display:grid;grid-template-columns:1fr 1fr;gap:12px}img{width:100%;border-radius:6px;border:1px solid #333}code{background:#222;padding:2px 6px;border-radius:4px}@media(max-width:700px){.row{grid-template-columns:1fr}body{margin:14px}}</style></head><body>
<h1>frame-editor style gallery</h1><p>Set the style in <code>projects/&lt;slug&gt;/edit.json</code> → <code>"style": "&lt;name&gt;"</code>. Regenerate with <code>node bin/fe.js gallery [--bg frame.png]</code>. Sample card text is in Bahasa Indonesia (the on-screen locale); Tekken terms stay in English.</p>
${rows.map((s) => `<h2>${s.label} <code>${s.name}</code>${s.name === def ? ' (default)' : ''}</h2><p>${s.description}<br><b>Best for:</b> ${s.bestFor}</p><div class="row"><img src="${s.name}-cards.png" alt="${s.name} cards"><img src="${s.name}-titles.png" alt="${s.name} titles"></div>`).join('\n')}
<h2>Layout zones</h2><p>Red = Tekken HUD band, blue = facecam. Cards are auto-stacked to avoid both.</p><img src="layout-zones.png" alt="zones">
</body></html>\n`;
  if (!opts.style) writeText(path.join(P.gallery, 'index.html'), html);
}
