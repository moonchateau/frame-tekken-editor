# Style options

Seven presets ship in [styles/](../styles). **`frame-tekken` is the channel's main brand style and the default.** Previews (1920x1080, rendered by the real renderer) are in
[docs/style-gallery/](style-gallery/index.html): open `index.html`, or regenerate with
`node bin/fe.js gallery` (add `--bg path/to/frame.png` to preview on your real footage).

| Preset | Look | Best for | Animation |
|---|---|---|---|
| **`frame-tekken`** (default, brand) | Solid #333333 cards, white text, #E20049 tint accent bar/chips/notation, Inter headings (primary font) + DM Sans body (Canva Sans look-alike); white chapter cards, tint banners | Everything: the channel's standard look | slide |
| **`heat-ember`** | Smoked-glass dark cards, angled corners, ember-orange → crimson accent bar, uppercase Oswald headings | Mechanics explainers, guides, ranked commentary | slide |
| **`neon-arcade`** | Near-black panels with glowing cyan/magenta outlines, scanlines, Orbitron techno font | Highlight reels, combo showcases, shorts | pop |
| **`esports-broadcast`** | Light panels with slanted edges, navy title strips, Barlow Condensed + Inter, top accent stripe | Tournament VOD reviews, match analysis | slide |
| **`minimal-clean`** | Low-key translucent dark cards, thin white accent, Inter, sentence case | Long coaching videos, many overlays | fade |
| **`manga-ink`** | White comic panels, thick black ink outline, hard offset shadow, halftone, Bangers font | Funny moments, beginner explainers, character spotlights | pop |
| **`devil-violet`** | Violet-black gradient, gold accents, purple glow, Teko headings | Mishima content, story/lore, cinematic segments | fade |

| **frame-tekken** (cards) | **frame-tekken** (titles) |
|---|---|
| ![](style-gallery/frame-tekken-cards.png) | ![](style-gallery/frame-tekken-titles.png) |
| **heat-ember** | **neon-arcade** |
| ![](style-gallery/heat-ember-cards.png) | ![](style-gallery/neon-arcade-cards.png) |
| **esports-broadcast** | **minimal-clean** |
| ![](style-gallery/esports-broadcast-cards.png) | ![](style-gallery/minimal-clean-cards.png) |
| **manga-ink** | **devil-violet** |
| ![](style-gallery/manga-ink-cards.png) | ![](style-gallery/devil-violet-cards.png) |

## frame-tekken brand spec

| Role | Value | Where it is used |
|---|---|---|
| Primary color | `#333333` | Card background (95% opacity), dark arrows on notation icons, text on white chapter cards |
| Secondary color | `#FFFFFF` | All text on cards, notation icon discs, chapter-card background |
| Tint color | `#E20049` | Accent bar, every chip (categories, note variants, FRAME DATA), held-input/button dots, highlight brackets, banner background |
| Tint light (derived) | `#FF6B9A` | `**bold**` words and notation separators on #333333. Pure #E20049 text on #333333 is too low-contrast (≈2.8:1) to read on video |
| Primary font | **Inter** (800 headings/titles, 700 labels) | `assets/fonts/Inter.ttf` (variable, OFL) |
| Secondary font | **DM Sans** (500 body, 700 bold) | `assets/fonts/DMSans.ttf` (variable, OFL). Free look-alike of **Canva Sans**, which is not licensed for download. If you get Canva Sans as a TTF, drop it into `assets/fonts/` and put `"Canva Sans"` first in `fonts.body.family` / `fonts.bodyBold.family` |

Hit-level chips use tint shades (high `#E20049`, mid `#A30035`, low `#5C5C5C`) to stay in-palette.

## Choosing

- Use `frame-tekken` unless the creator asks for something else. Set `"style"` in `projects/<slug>/edit.json`; the
  creator's `brief.md` wins if it names a style.
- One style per video. Per-card tweaks: `"accent": "#hex"` or `"styleOverride": { ... }` (same shape as a style file).

## Making a new style

1. Copy a preset, e.g. `styles/frame-tekken.json` → `styles/my-style.json` (files starting with `_` are not listed).
2. Change `label`, `description`, `bestFor`, then any of:
   - `fonts.*.family`: fallback lists. Fonts in `assets/fonts/` are registered automatically; Windows system fonts
     (Bahnschrift, Segoe UI, Impact, Consolas…) work too. `fe fonts` lists everything available.
   - `card.shape`: `rounded` `sharp` `angled` `slant` `comic` `pill`; `card.background` (color or
     `{ "gradient": [...], "angle": deg }`), `border`, `shadow`, `glow`, `hardShadow`, `accentBar`, `pattern`
     (`scanlines` | `halftone`).
   - `colors`, `categories` (term category chip colors), `notes` (note variant colors; labels come from the locale in `src/lib/i18n.js`), `levelColors`,
     `notation` (fallback icon colors), `sizes` (px at 1080p), `widths`, `animation`.
   - `title.chapter|lowerthird|banner.style`: per-variant overrides.
3. `node bin/fe.js gallery --style my-style` and look at `docs/style-gallery/my-style-*.png`.

All values inherit from [styles/_base.json](../styles/_base.json), so a new style only needs the keys it changes.

## Notation icons

Commas between inputs are not drawn in icons (channel rule: `df3+4,1,2` shows as df3+4 1 2; `>` separates moves).
Plain text keeps its commas. To draw commas in icons too, set `"notation": { "separator": "comma" }`.

Until PNGs are added, notation is drawn with vector fallbacks styled by the `notation` block (arrows in circles;
buttons as the classic 2x2 dot diagram). Drop PNGs in [assets/notation/](../assets/notation/README.md) to use your own
icon set in every style.
