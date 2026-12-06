# edit.json reference

`projects/<slug>/edit.json` is the edit timeline. The JSON Schema is
[schemas/edit.schema.json](../schemas/edit.schema.json) (validated by `fe validate`). A complete working example with
every overlay type: [projects/_demo/edit.json](../projects/_demo/edit.json).

```json
{
  "$schema": "../../schemas/edit.schema.json",
  "version": 1,
  "style": "frame-tekken",
  "locale": "id",
  "defaults": { "animation": "slide", "anchors": { "term": "mid-left", "note": "mid-right" } },
  "notes": "free text for the agent, not rendered",
  "overlays": [ ... ]
}
```

`locale` is optional (default from `config/defaults.json`: `"id"` = Bahasa Indonesia). It selects the glossary card
text (`i18n.id.short`) and built-in labels. **Write every text field in Bahasa Indonesia; keep Tekken terms in
English.**

## Common overlay fields

| Field | Type | Notes |
|---|---|---|
| `id` | string, unique | Stable, readable: `term-heat-burst`, `note-punish-1`, `ch-intro`. |
| `type` | `term` `note` `textbox` `notation` `framedata` `clip` `title` `highlight` `counter` | |
| `start` | seconds or `"m:ss.s"` / `"h:mm:ss.s"` | Time in the **raw footage**. |
| `end` **or** `duration` | same | Default 5 s if both are missing. |
| `anchor` | `top-left` `top-center` `top-right` `mid-left` `center` `mid-right` `bottom-left` `bottom-center` `bottom-right` or `{ "x": 0.05, "y": 0.3 }` | `{x,y}` = top-left corner as frame fractions. Stacking/collision avoidance still applies. |
| `animation` | `none` `fade` `slide` `pop` | Default from the style. |
| `width` | px at 1080p | Max card width (text wraps). |
| `accent` | color | Per-card accent override. |
| `allowHud` | bool | Allow covering the HUD band (rarely needed). |
| `disabled` | bool | Keep in the file but don't render. |
| `review` | bool | `true` = auto-drafted, unreviewed. `fe render` refuses while any remain (unless `--allow-review`). |
| `source` | `auto` `agent` `manual` | Who created it. |
| `quote` | string | Transcript words that justify the overlay (traceability). |
| `meta` | object | Anything else. |

## Rich text (all text fields)

- `**word**` → highlighted/bold word
- `[df+1]` → inline notation icons
- `\n` → line break

## Types

### term
```json
{ "id": "term-heat-burst", "type": "term", "start": 12.3, "end": 18.5, "termId": "heat-burst" }
```
Optional: `title`, `text` (override glossary short text), `category`, `label` (chip text), `input` (notation row;
`null` hides the glossary input), `showRelated`. Without `termId`, `title` + `text` are required (custom term).
Find ids with `fe term <words>`.

### note
```json
{ "id": "note-1", "type": "note", "start": "1:02.0", "duration": 6, "variant": "tip", "title": "Punish!",
  "text": "Berhasil block **hellsweep**? Launch punish pakai [ws2]." }
```
`variant`: `tip` `info` `warning` `fact` `question` `correction` (chips: TIPS, INFO, HATI-HATI, TAHUKAH KAMU,
PERTANYAAN, KOREKSI). `label` overrides the chip text.

### textbox
```json
{ "id": "tb-1", "type": "textbox", "start": 95, "end": 105, "title": "Tiga cara masuk Heat",
  "bullets": ["**Heat Burst** [2+3]", "**Heat Engager** saat kena", "Lalu habiskan: Dash atau Smash"] }
```
Needs at least one of `title`, `text`, `bullets`.

### notation
```json
{ "id": "n-1", "type": "notation", "start": 24.0, "end": 28.5, "input": "df1,2", "label": "Jin df1,2", "caption": "Punisher mid i13" }
```
`iconSize` (px at 1080p) to scale icons. Test strings with `fe notation "<input>"`.

With `"moveRef": { "character": "alisa", "input": "uf3+4" }` the card fills `input`, `caption` (move name) and
`label` ("Alisa uf3+4") from the move list; fields you set yourself win.

### framedata
```json
{ "id": "fd-1", "type": "framedata", "start": 40, "end": 47, "character": "Kazuya", "move": "Electric", "input": "f,n,d,df:2",
  "startup": "i14", "block": "+5", "hit": "+31a", "level": "h", "notes": "Sesuai yang diucapkan di komentar" }
```
Any of `startup` `block` `hit` `ch` `level` may be omitted; `extra: [{ "label": "Damage", "value": 25 }]` adds cells.
`level` is a comma list: `"h,m"`.

**Numbers come from the move list or the video, never from memory.** Prefer `moveRef`:
```json
{ "id": "fd-2", "type": "framedata", "start": 226.6, "end": 233, "moveRef": { "character": "reina", "input": "df1,1" } }
```
At render time this becomes Reina · Muso Tensho · startup i13~14 · block -4 · hit +7 · level m,h (TekkenDocs,
`knowledge/tekken8/moves/`). `character` takes an id, a name or an alias ("dvj"); `input` takes any spelling
(`df1,1`, `df+1,1`) or a move name. `fields` picks the cells (default `["startup","block","hit","ch","level"]`, add
`"damage"` for a Damage cell); `ch` only shows when counter hit differs from hit. Any field you set yourself (for
example `"hit": "+8"` because the video is from an older patch) overrides the move list. `fe validate` fails on a
`moveRef` it can't find and warns when typed-in numbers differ from the move list. `fe move <char> <input> --card`
prints both cards ready to paste.

**Move clip under the card:** add `"clip": true` to a framedata card and the move's clip (TekkenDocs, ~2 s, looped)
plays in a small window attached to the card, with a "Video: tekkendocs.com" credit line. It is downloaded once to
`.cache/moves/`. Options: `"clip": { "speed": 0.5, "position": "above", "width": 380, "credit": false }`;
`position` is tried first (`below` default, `above`, `beside`), then the others; with no room the layout warns.
The card needs `moveRef` (or `character` + `input`), or give `"src"` for your own clip.

### clip
```json
{ "id": "clip-1", "type": "clip", "start": 320, "end": 325, "anchor": "mid-left", "moveRef": { "character": "alisa", "input": "uf3+4" }, "speed": 0.5 }
{ "id": "clip-2", "type": "clip", "start": 400, "end": 405, "src": "clips/my-setup.mp4", "label": "Setup", "credit": false }
```
A move clip on its own (picture in picture): header chip "Klip" + `label` (default "Alisa uf3+4"), `caption` (move
name), the video, a credit line. `speed` 0.1–2 (0.5 = slow motion), `width` px at 1080p (default 440), `src` a video
file relative to the project folder (set `credit` to your own text or `false` for your own clips). The clip starts
with the overlay and loops. Prefer `"clip": true` on a framedata card when the numbers are shown too.

### title
```json
{ "id": "ch-heat", "type": "title", "variant": "chapter", "start": 60, "duration": 3.5, "kicker": "Bagian 2", "text": "Heat System", "subtitle": "Burst, Engager, Dash, Smash" }
{ "id": "lt-1", "type": "title", "variant": "lowerthird", "start": 2, "duration": 4, "text": "Jin vs Kazuya", "subtitle": "Ranked · Tekken King" }
{ "id": "bn-1", "type": "title", "variant": "banner", "start": 300, "duration": 3, "text": "Ronde 3: Final Round" }
```
Chapter titles also generate `output/<name>_edited.chapters.txt` (YouTube chapters).

### highlight
```json
{ "id": "hl-1", "type": "highlight", "start": 14, "duration": 3, "rect": { "x": 0.06, "y": 0.07, "w": 0.2, "h": 0.03 }, "label": "Heat Gauge", "shape": "brackets" }
```
`shape`: `brackets` (default) `box` `ellipse`. Measure `rect` on `fe frame <slug> --at <t> --zones` (10% grid).
Use one whenever the narrator talks about a character's animation/state or a UI element (docs/EDITING-GUIDE.md §3b).
Cards keep clear of an active highlight automatically, and highlights don't count toward `maxConcurrent`.

### counter
```json
{ "id": "kaz-wall", "type": "counter", "rect": { "x": 0.52, "y": 0.18, "w": 0.24, "h": 0.55 },
  "labels": { "hit": "Wall Hit {n}" }, "limit": 3,
  "steps": [
    { "at": 62.50, "kind": "tornado", "label": "Tornado (0 Hit)" },
    { "at": 63.25 }, { "at": 63.65 }, { "at": 64.25 },
    { "at": 64.90, "kind": "total" }
  ],
  "end": 66 }
```
A hit counter: one focus box per step, each shown from its `at` until the next step (the last until `end`, or `hold`
seconds, default 1). No `start` needed. Steps appear instantly (frame-exact); `animation` only applies to the first.
- `kind`: `hit` (default, adds 1), `tornado` (keeps the count, green), `total`, `note` (needs `label`). `count`
  forces adding 1 or not.
- `labels` templates, `{n}` = count: `hit` "Hit {n}", `tornado` "Tornado ({n} Hit)", `total` "Total {n} Hit",
  `over` "{label} (Drop)". A step's own `label` wins.
- `limit`: hits above it use the `over` label and color (amber). `from`: count before the first step.
- Per step: `rect` (follow the character), `color`, `shape`. Colors: `colors: { tornado, over }`, or the style's
  `counter` block.
Times: `fe hits` + its HUD sheet (docs/EDITING-GUIDE.md §3c). Counters, like highlights, don't count toward
`maxConcurrent`, and `fe still --cues` makes one still per step.

## protect (top level, optional)

Screen areas cards must keep clear of **for a time span**: the character being shown, or a practice-mode panel while
the narrator talks about it. Same frame fractions as highlight rects. A card whose side is blocked moves to the
other side of the frame (left ↔ right); if no slot is free, `fe validate` warns.
```json
"protect": [
  { "name": "jin", "x": 0.55, "y": 0.2, "w": 0.3, "h": 0.6, "start": "7:26.0", "end": "7:35.5" },
  { "name": "framedata-p2", "x": 0.63, "y": 0.76, "w": 0.245, "h": 0.14, "start": 120.0, "end": 126.0 }
]
```
`fe still <slug> --at <t> --zones` draws active protect zones in pink.

## Inputs on screen

Write standard notation everywhere: commas inside one string, ` > ` between the moves of a sequence
(`df1,1 > 1+2`). **Plain text keeps the commas** (title, label, caption, bullets, notes: "Reina df1,1 > 1+2").
**Graphical notation hides them**: notation cards and inline `[...]` icons render `df3+4,1,2` as df3+4 1 2 and
space the `>`. A style can draw the commas in icons too with `"notation": { "separator": "comma" }`.

## Project-level layout (project.json)

```json
{
  "title": "Jin vs Kazuya ranked",
  "characters": ["jin", "kazuya"],
  "layout": {
    "facecam": { "x": 0.36, "y": 0.70, "w": 0.28, "h": 0.30 },
    "hudTop": 0.16,
    "avoid": [],
    "maxConcurrent": 2
  }
}
```
`characters` improves transcription accuracy (names are added to the speech-recognition prompt).
`avoid`: areas that must stay clear for the **whole** video (e.g. a sponsor logo). Don't put the practice-mode panels
here: cards may cover them unless the narrator talks about them (then use a timed `protect` zone in edit.json).
