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
| `type` | `term` `note` `textbox` `notation` `framedata` `title` `highlight` | |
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

### framedata
```json
{ "id": "fd-1", "type": "framedata", "start": 40, "end": 47, "character": "Kazuya", "move": "Electric", "input": "f,n,d,df:2",
  "startup": "i14", "block": "+5", "hit": "+31a", "level": "h", "notes": "Sesuai yang diucapkan di komentar" }
```
Any of `startup` `block` `hit` `ch` `level` may be omitted; `extra: [{ "label": "Damage", "value": 25 }]` adds cells.
`level` is a comma list: `"h,m"`. **Only use numbers from the video.**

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
