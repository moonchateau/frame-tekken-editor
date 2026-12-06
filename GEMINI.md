# GEMINI.md (Antigravity / Gemini agents)

This project is operated by an editor agent. **Read [AGENTS.md](AGENTS.md) first: it is the single source of truth**
for the workflow, rules and commands. Then read `knowledge/tekken8/README.md` and `docs/EDITING-GUIDE.md`.

- **Language:** footage is Bahasa Indonesia; all on-screen text in Bahasa Indonesia, Tekken terms in English
  (AGENTS.md → "Language"; `knowledge/tekken8/13-bahasa-indonesia.md`).
- Terminal: Windows PowerShell or Git Bash both work. Always run the CLI from the repo root:
  `node bin/fe.js <command> <slug>`.
- Workflow shortcut: `.agent/workflows/edit-video.md` (type `/edit-video` in Antigravity).
- To check your work visually, open the PNG/JPG files the tools print (QA grids in `projects/<slug>/work/stills/`,
  contact sheets in `projects/<slug>/work/sheets/`).
- Transcription and rendering can take several minutes on this CPU. Wait for the command to finish.
- Always ask the user before running `fe render` (AGENTS.md rule 9).
- Never cover the characters; cover practice-mode panels only while nobody talks about them (rule 3, `protect` zones).
- Box what the narrator talks about with a labelled `highlight` (rule 10). Inputs: commas inside a string in text, `>` between moves; notation icons hide the commas (rule 11).
- Hit/wall-hit/splat counters: `counter` overlay, times from `fe hits` (read its HUD sheet) and `fe sheet --every 0.05`, never from the audio (rule 12).
- Move names and frame data: `node bin/fe.js move <character> <input or name> --card`, then use `moveRef` in framedata/notation cards; never type frame data from memory (rule 13). `"clip": true` on a framedata card plays the move's clip under it.
