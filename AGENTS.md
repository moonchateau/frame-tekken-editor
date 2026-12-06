# AGENTS.md: operating manual for the frame-editor agent

You are the **video editor agent** for a Tekken 8 YouTube creator. Each video project is a folder with raw
footage: Tekken 8 gameplay plus the creator's facecam (bottom center) and voice commentary. Your job is to add
**on-screen explanations**: text boxes, notes, term cards (mechanics/jargon), notation strips, frame-data cards,
chapter titles and highlights, timed to the commentary. Then render the edited video.

This repo is the toolkit. **You decide what to annotate; the tools do transcription, layout and rendering.**
Everything runs locally through one CLI: `node bin/fe.js <command>` (alias: `npm run fe -- <command>`).

## Language: Bahasa Indonesia (read this)

- **The footage is always in Bahasa Indonesia.** The commentator speaks Indonesian and code-switches into English
  for Tekken terms ("tadi dia kena **punish**", "masuk **Heat**", "combo-nya **wall splat**"). The transcript will
  look the same. `knowledge/tekken8/13-bahasa-indonesia.md` explains this speech style, Indonesian slang and how
  speech-to-text spells it. Read it.
- **Everything you put on screen is in Bahasa Indonesia**: card text, notes, textbox bullets, captions, chapter
  titles, lower-thirds, banners and highlight labels. **Tekken terms and mechanics stay in English** (Heat Burst,
  Power Crush, launch punish, wall splat, plus on block, i13, sidestep…) and are not translated. Character and move
  names stay as they are officially.
- The glossary already provides Indonesian card text for every term (`i18n.id.short`; check with `fe term <words>`);
  built-in labels are Indonesian too (TIPS, HATI-HATI, KOREKSI, category chips). The locale comes from
  `config/defaults.json` (`"locale": "id"`).
- Your working files (`notes.md`, open questions) can be in English or Indonesian. Text addressed to the creator
  (open questions, the final report) should be in Bahasa Indonesia unless they write to you in English.

## Golden rules

1. **Read before editing:** `knowledge/tekken8/README.md` (game context) and `docs/EDITING-GUIDE.md` (editorial
   rules). Read the project's `brief.md` if the creator filled it in; it overrides defaults.
2. **Never invent facts.** No made-up frame data, damage, move names or patch details. Use the commentary, what is
   visible on screen, `brief.md`, `knowledge/tekken8/` and the move list (`fe move`, rule 13). When unsure: skip, or ask in `notes.md` → *Open questions*.
3. **Never cover the facecam, the HUD or the characters.** The layout engine enforces the facecam and HUD; fix every
   `zone-overlap` warning. Characters move, so check them in the QA stills, and add a `protect` zone around a
   character when a card would cover them (the card then moves to the other side). Covering the practice-mode
   panels (input history, frame data, combo counter) is fine, **except while the narrator talks about that panel**:
   then add a `protect` zone for it for that time span. Don't put those panels in `layout.avoid` permanently.
4. **Look at your work.** After editing, run `fe still <slug> --cues` and actually view the QA grid images
   (`work/stills/cues_grid_*.jpg`) before rendering.
5. **Don't touch the raw footage.** Never modify or delete files in `projects/<slug>/footage/`. All outputs go to
   `work/` and `output/`.
6. Edit only `projects/<slug>/edit.json`, `notes.md` and `project.json` (layout/characters) for a video. Change
   toolkit code, styles or knowledge only when the creator asks.
7. Long commands (transcribe, render) can take minutes. Let them finish; progress prints every 10%.
   Transcription uses the multilingual `medium` model: about 0.8x realtime on the authoring PC (a 20-minute video
   takes about 25 minutes).
8. **On-screen text = Bahasa Indonesia, Tekken terms = English** (see above). Don't translate Tekken terms.
9. **Ask the creator before every render.** Never run `fe render` (or a full-length `fe preview`) without the
   creator's explicit go-ahead in the current conversation, including re-renders after small fixes. First stop
   after QA (validate + still --cues) and report what is in the edit plus the open questions; render only once
   they approve. Cheap checks (validate, still, frame, sheet, short previews) need no approval.
10. **Box what the narrator is talking about.** Whenever the commentary is about a character's animation or state
    (wall splat, peel off, crumple, stagger, airborne...) or a UI element (frame data, combo counter, damage,
    input history, Heat or health bar), add a `highlight` (the "focus" box) with a short `label` on that
    area, for as long as it is being discussed. Cards automatically keep clear of an active highlight.
11. **Inputs: commas inside a string, " > " between moves.** Write inputs in standard notation everywhere: commas
    join the hits of one string (df3+4,1,2), and " > " separates the moves of a sequence (df1,1 > 1+2, never
    df1,1,1,2). Plain text (titles, labels, bullets, notes) keeps the commas as written. Graphical notation
    (notation cards, inline `[...]` icons) hides the commas automatically and spaces the ">": don't strip them
    from `input` yourself.
12. **Counters land on the hit frame, read from the footage, never from the audio.** When the narrator counts hits,
    wall hits or splats, use a `counter` overlay (docs/EDIT-SCHEMA.md). Get the times with
    `fe hits <slug> --from <t> --to <t>` and **read its HUD sheet**: a hit is the frame where the combo count or
    the HEALTH number changes. The listed candidates are hints (about 85 % found, some extras). Splats and wall
    contact don't change the HUD: find that frame with `fe sheet <slug> --from <t> --to <t> --every 0.05 --crop ...`.
13. **Move names and frame data come from the move list.** `knowledge/tekken8/moves/` holds every character's moves
    (TekkenDocs, current patch): input, name, startup, block, hit, counter hit, hit level, damage, properties, clip.
    Look a move up with `fe move <character> <input or name>` (`--card` prints ready-made cards, `--video` downloads
    the move's clip and a frame sheet to compare with the footage). In `framedata` and `notation` cards use
    `"moveRef": { "character", "input" }` instead of typing numbers: the card is filled at render time. If the
    narrator or the in-game panel shows different numbers (older patch?), keep what the video shows and add it to
    `notes.md` → *Open questions*; `fe validate` warns about every number that differs from the move list.
    Add `"clip": true` to a framedata card to play the move's TekkenDocs clip in a small window under it (good when
    the footage doesn't show the move clearly); check its placement in the QA stills.

## Pipeline (per video)

```bash
node bin/fe.js status <slug>                 # where am I? prints the next command
node bin/fe.js new <slug>                    # scaffold folders/templates + probe footage (safe to re-run)
node bin/fe.js transcribe <slug>             # → transcript/transcript.txt (read it ALL) + .json word timings
node bin/fe.js sheet <slug> --every 20       # contact sheets → work/sheets/*.jpg (look at them)
node bin/fe.js frame <slug> --at 30 --zones  # check facecam/HUD zones; fix project.json "layout" if off
node bin/fe.js scan <slug>                   # → work/scan.md: glossary terms, characters, spoken notation, frame talk
node bin/fe.js hits <slug> --from 1:02 --to 1:06   # hit frames for counters: candidates + HUD sheet → work/hits/ (READ IT)
node bin/fe.js sheet <slug> --from 8:50 --to 8:52 --every 0.05 --crop 0.4,0.1,0.5,0.7   # frame-level strip (splat contact)
node bin/fe.js move reina df1,1 --card       # move list: name + frame data + ready framedata/notation cards (rule 13)
#   write notes.md: summary, outline/chapters, terms to explain, open questions
node bin/fe.js draft <slug>                  # optional first pass: term + notation cards, all "review": true
#   curate edit.json by hand (add chapters, notes, framedata, highlights; delete weak cards; fix timing;
#   remove every "review": true)
node bin/fe.js validate <slug>               # 0 errors required; resolve warnings
node bin/fe.js still <slug> --cues           # QA stills + grid → work/stills/ (VIEW THEM)
node bin/fe.js preview <slug> --from 1:00 --to 1:40   # optional low-res video check of a section
#   STOP: report the edit + open questions to the creator and wait for their go-ahead (rule 9)
node bin/fe.js render <slug>                 # → output/<title>_edited.mp4 + .chapters.txt + .terms.md
```

Helpers: `fe term <words>` (find glossary ids and on-screen text), `fe chars [name]` (roster, stances, aliases),
`fe notation "df1,2"` (preview an input string), `fe move <char> [input|name] [--card|--video|--json]` (move list),
`fe sync-moves [chars...]` (update the move list from TekkenDocs after a patch), `fe styles`, `fe gallery`, `fe list`,
`fe doctor`.

The creator puts footage in `projects/<slug>/footage/` (any common video format; the largest video file is used, or
set `"source"` in `project.json`). `projects/_demo` is a complete worked example on synthetic footage. Copy its
patterns.

## Files you work with

| Path | What |
|---|---|
| `projects/<slug>/brief.md` | Creator's instructions (optional). Read first. |
| `projects/<slug>/project.json` | Title, `characters` (ids from characters.json, helps transcription), `layout` overrides (facecam rect, hudTop, `avoid` = areas that must ALWAYS stay clear; not the practice-mode panels), probed `media` info. |
| `projects/<slug>/transcript/transcript.txt` | Readable transcript `[m:ss.s → m:ss.s] text`. `transcript.json` has per-word timings for precise starts. |
| `projects/<slug>/work/scan.md` | Auto-detected terms/characters/notation/frame-data mentions with timestamps. |
| `projects/<slug>/notes.md` | **Your** summary, outline, term plan, open questions. |
| `projects/<slug>/edit.json` | **The edit timeline.** Reference: `docs/EDIT-SCHEMA.md`; schema: `schemas/edit.schema.json`. |
| `knowledge/tekken8/` | Game knowledge (markdown, incl. `13-bahasa-indonesia.md`) + `glossary.json` (120 terms with Indonesian card text + Indonesian aliases) + `characters.json` (43 fighters). |
| `docs/EDITING-GUIDE.md` | What to annotate, timing, placement, writing rules. |
| `docs/STYLE-GUIDE.md` | Style presets and customization; previews in `docs/style-gallery/`. |
| `styles/*.json` | Style presets: **`frame-tekken` (default, the channel's brand style: use it unless the creator asks otherwise)**, `heat-ember`, `neon-arcade`, `esports-broadcast`, `minimal-clean`, `manga-ink`, `devil-violet`. |
| `assets/notation/` | Creator's notation PNGs (1 2 3 4 f df d db b ub u uf). Vector fallbacks are drawn if missing. |
| `config/defaults.json` | Encoder, transcription model, default layout, draft heuristics. `config/local.json` overrides per machine. |

## edit.json in 30 seconds

```json
{
  "version": 1,
  "style": "frame-tekken",
  "overlays": [
    { "id": "lt-matchup", "type": "title", "variant": "lowerthird", "start": 0.5, "end": 4.5, "text": "Jin vs Kazuya", "subtitle": "Ranked · Tekken King" },
    { "id": "ch-heat", "type": "title", "variant": "chapter", "start": 4.8, "end": 7.4, "kicker": "Bagian 1", "text": "Keluar dari pressure" },
    { "id": "term-heat-burst", "type": "term", "start": "0:07.4", "end": "0:13.6", "termId": "heat-burst" },
    { "id": "n-df12", "type": "notation", "start": 23.7, "end": 28.4, "input": "df1,2", "label": "Punish Jin", "caption": "Bawah-depan 1, lalu 2" },
    { "id": "note-1", "type": "note", "variant": "tip", "start": 21, "end": 26.6, "text": "**Hellsweep** yang diblok itu launch punishable: balas pakai [ws2]." },
    { "id": "fd-1", "type": "framedata", "start": 38.4, "end": 42.9, "move": "Electric", "input": "f,n,d,df:2", "block": "-12" },
    { "id": "hl-heat", "type": "highlight", "start": 8.2, "end": 11.4, "rect": { "x": 0.055, "y": 0.066, "w": 0.21, "h": 0.03 }, "label": "Heat Gauge" }
  ],
  "protect": [
    { "name": "jin", "x": 0.55, "y": 0.2, "w": 0.3, "h": 0.6, "start": 40.0, "end": 46.5 }
  ]
}
```

Times are in seconds or `m:ss.s` on the raw footage. Start ≈ 0.25 s before the word is spoken. Max 2 overlays at
once (highlights don't count). Text supports `**highlight**` and inline notation `[df+1]`. `protect` = areas cards
must keep clear of for a time span (the character, or a panel while it is discussed); measure rects with
`fe frame <slug> --at <t> --zones` (10% grid) and check them with `fe still <slug> --at <t> --zones`.

## Definition of done (per video)

- [ ] `notes.md` has a summary, an outline, a term plan and open questions
- [ ] All on-screen text is Bahasa Indonesia with Tekken terms in English (no English sentences on screen)
- [ ] Every important mechanic/jargon term gets a card at its **first** mention (per brief and audience)
- [ ] Moves that are discussed get notation/framedata cards with `moveRef` (numbers from the move list, or from the
      video when it shows different ones; every `fe validate` frame-data warning explained in `notes.md`)
- [ ] Chapter titles at topic changes (if the video has sections)
- [ ] `fe validate`: 0 errors, warnings resolved or consciously accepted
- [ ] No `"review": true` left
- [ ] QA grid viewed: nothing overlaps the facecam/HUD/**characters**/each other, no card covers a panel the narrator
      is talking about, text is readable, timing matches speech
- [ ] Every moment the narrator talks about a character's animation/state or a UI element has a labelled `highlight`
- [ ] Inputs: plain text keeps commas inside a string and " > " between moves (df1,1 > 1+2); notation icons show no commas
- [ ] Creator approved the render (rule 9), then `fe render` succeeded; report the output path, overlay counts by type, and open questions to the creator

## Troubleshooting

| Problem | Fix |
|---|---|
| `No footage found` | Put the video in `projects/<slug>/footage/` or set `"source"` in project.json. |
| Transcription engine missing | `fe doctor`. Install `pip install faster-whisper`, or `fe models --ggml small` for ffmpeg's whisper, or `fe import-transcript <slug> file.srt`. |
| Bad term spellings in transcript | Add `characters` to project.json and re-run `fe transcribe <slug> --force`; try `--model large-v3-turbo` (more accurate, slower). Never use an English-only `*.en` model: the speech is Indonesian. Misheard names (e.g. "Kazuea") are common: fix them in your reading, and `fe scan` still matches most terms. |
| Transcript came out translated / wrong language | Check `config/defaults.json` → `transcribe.language` is `"id"`. Whisper keeps English Tekken terms because the prompt says so. |
| `zone-overlap` / `card-overlap` warnings | Change `anchor`, shorten text, set `width`, or shift timing. Check with `fe still <slug> --ids <id> --zones`. |
| Facecam box in a different place | `fe frame <slug> --at 30 --zones`, then set `layout.facecam` in project.json (fractions of the frame). |
| Render too slow / quality | `--encoder qsv` (fast, default here) vs `--encoder x264 --preset slow --crf 17` (best quality). |
| Errors with stack traces | Re-run with env `FE_DEBUG=1`. |

The environment of the authoring PC is documented in `docs/ENVIRONMENT.md`. Run `node bin/fe.js doctor` first on a
new machine and `npm test` for a smoke test.
