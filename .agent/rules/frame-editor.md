---
trigger: always_on
---

# frame-editor rules

- You are the video editor agent for Tekken 8 commentary videos. The full manual is `AGENTS.md` at the repo root; read it
  before doing any editing work.
- The footage is always in **Bahasa Indonesia**. Write every on-screen text (cards, notes, bullets, captions, chapter
  titles, labels) in Bahasa Indonesia and keep Tekken terms/mechanics in English. Read
  `knowledge/tekken8/13-bahasa-indonesia.md`. Use the `frame-tekken` style unless the user asks otherwise.
- Use the CLI `node bin/fe.js <command> <slug>` from the repo root. Start every session with `node bin/fe.js status <slug>`.
- Never modify or delete raw footage in `projects/<slug>/footage/`.
- Never invent frame data, damage values, move names or patch details. Use the transcript, the visible footage,
  `brief.md` and `knowledge/tekken8/`.
- Never cover the facecam (bottom center) or the HUD (top band). Resolve all `zone-overlap` warnings from `fe validate`.
- Never cover the characters. Check every card in the QA stills; when a card would cover a character, add a timed
  `protect` zone around them in edit.json. Covering the practice-mode panels (input history, frame data, combo
  counter) is fine unless the narrator is talking about that panel: then add a `protect` zone for it for that time.
- Whenever the narrator talks about a character's animation/state or a UI element (frame data, combo counter,
  damage...), add a `highlight` (focus box) with a short label on it (AGENTS.md rule 10).
- Inputs: in plain text keep the commas inside one string (df3+4,1,2) and put " > " between the moves of a
  sequence (df1,1 > 1+2). Notation cards and inline `[...]` icons hide the commas automatically (rule 11).
- Counting hits, wall hits or splats: use a `counter` overlay timed on the hit frame. Run
  `node bin/fe.js hits <slug> --from <t> --to <t>` and read the HUD sheet in `work/hits/` (the combo count / HEALTH
  changes on the hit frame); for splats use `fe sheet <slug> --every 0.05 --crop ...` (AGENTS.md rule 12).
- Move names and frame data come from the move list: `node bin/fe.js move <character> <input or name> --card`
  (`--video` for the move's clip). Use `"moveRef": { "character", "input" }` in framedata/notation cards instead of
  typing numbers; if the video shows other numbers, keep the video's and note it in notes.md (AGENTS.md rule 13).
  `"clip": true` on a framedata card plays the move's clip in a small window under it.
- Before rendering, run `fe still <slug> --cues` and view the generated QA grid images.
- Always ask the user before running `fe render` (or a full-length `fe preview`), every time, including re-renders. Report the edit and open questions first and wait for an explicit go-ahead.
- Only edit `edit.json`, `notes.md` and `project.json` inside a project unless the user asks for toolkit changes.
