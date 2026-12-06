---
description: Edit a Tekken 8 commentary video end-to-end (transcribe → plan → overlays → QA → render)
---

Ask the user for the project slug (the folder name under `projects/`) if it was not given.

1. Run `node bin/fe.js status <slug>` and read the output. If the footage is missing, stop and tell the user where to put it (`projects/<slug>/footage/`). If the project folder does not exist, run `node bin/fe.js new <slug>` first.
2. Read `AGENTS.md`, `knowledge/tekken8/README.md`, `knowledge/tekken8/13-bahasa-indonesia.md`, `docs/EDITING-GUIDE.md`, and `projects/<slug>/brief.md`. The video is in Bahasa Indonesia: all on-screen text you write must be Bahasa Indonesia with Tekken terms in English.
3. Run `node bin/fe.js transcribe <slug>` (Indonesian speech, `medium` model, roughly 0.8x realtime: a 20-minute video takes about 25 minutes), then read `projects/<slug>/transcript/transcript.txt` completely.
4. Run `node bin/fe.js sheet <slug> --every 20` and view the contact sheets in `projects/<slug>/work/sheets/`.
5. Run `node bin/fe.js frame <slug> --at 30 --zones` and view the image. If the blue facecam box or red HUD band does not match the footage, edit `layout` in `projects/<slug>/project.json` and repeat.
6. Run `node bin/fe.js scan <slug>` and read `projects/<slug>/work/scan.md`. Read the relevant files in `knowledge/tekken8/` for every mechanic and character that appears.
7. Write `projects/<slug>/notes.md`: summary, outline with chapter times, the list of terms to explain at first mention, and open questions.
8. Run `node bin/fe.js draft <slug>` to get a first pass, then curate `projects/<slug>/edit.json` by hand following docs/EDITING-GUIDE.md and docs/EDIT-SCHEMA.md: add chapter titles, notes, notation and framedata cards (look moves up with `node bin/fe.js move <character> <input or name> --card` and use `moveRef`, never frame data from memory), a labelled `highlight` every time the narrator talks about a character's animation/state or a UI element, `protect` zones where a card would cover a character or a panel being discussed; for every counted demo a `counter` overlay timed with `node bin/fe.js hits <slug> --from <t> --to <t>` (view the HUD sheets in `projects/<slug>/work/hits/` and confirm each hit there; splat contact frames with `fe sheet <slug> --from <t> --to <t> --every 0.05 --crop ...`); delete weak or duplicate cards; fix timing using word times from `transcript/transcript.json`; remove every `"review": true`. Write all text in Bahasa Indonesia (Tekken terms in English); keep `"style": "frame-tekken"`.
9. Run `node bin/fe.js validate <slug>`. Fix all errors and resolve the warnings. Repeat until clean.
10. Run `node bin/fe.js still <slug> --cues` and view every `projects/<slug>/work/stills/cues_grid_*.jpg`. Check that no card covers a character (at its start and end) or a panel the narrator is talking about, and that inputs follow rule 11 (text: commas inside a string, ` > ` between moves; icons: no commas). Fix any overlap, readability or timing problem in edit.json and repeat steps 9–10.
11. Optionally run `node bin/fe.js preview <slug> --from <m:ss> --to <m:ss>` for a busy section.
12. **Stop and ask the user before rendering.** Report what is in the edit (overlay counts by type, chapters) and the open questions from notes.md, then wait for an explicit go-ahead. This applies to every render, including re-renders after small fixes.
13. After the user approves, run `node bin/fe.js render <slug>`. Report to the user (in Bahasa Indonesia unless they write in English): output file path, number of overlays by type, chapters file, and the open questions from notes.md.
