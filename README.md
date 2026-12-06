# frame-editor

An agent-driven video overlay editor for **Tekken 8** commentary videos in **Bahasa Indonesia** (Node.js + ffmpeg).
On-screen text is Indonesian; Tekken terms and mechanics stay in English.

Give an AI coding agent (Antigravity, Claude Code, …) a folder with raw footage (gameplay + facecam + voice), and it
uses this toolkit to transcribe the commentary, find the Tekken mechanics being discussed, plan explanations, and
render a video with styled **text boxes, notes, term cards, notation strips, frame-data cards, chapter titles and
highlights**, without covering the facecam or the game HUD.

- **For agents:** start with [AGENTS.md](AGENTS.md).
- **Tekken 8 knowledge base:** [knowledge/tekken8/](knowledge/tekken8/README.md) (mechanics, notation, frame data,
  roster, slang, HUD, patches) + `glossary.json` (120 terms) + `characters.json` (43 fighters).
- **Language rules + Indonesian Tekken slang:** [knowledge/tekken8/13-bahasa-indonesia.md](knowledge/tekken8/13-bahasa-indonesia.md).
- **Style options:** default brand style `frame-tekken` (#333333 / #FFFFFF / #E20049, Inter + DM Sans).
  All presets: [docs/STYLE-GUIDE.md](docs/STYLE-GUIDE.md), with previews in
  [docs/style-gallery/](docs/style-gallery/index.html).
- **Environment / installed tools:** [docs/ENVIRONMENT.md](docs/ENVIRONMENT.md).

## Quick start

```bash
npm install
node bin/fe.js doctor                 # detect ffmpeg, encoders, python/faster-whisper, GPU, fonts
npm test                              # smoke test (renders a tiny clip end-to-end)

# a new video
node bin/fe.js new my-video           # creates projects/my-video/ ... put the raw video in projects/my-video/footage/
node bin/fe.js status my-video        # shows progress + next command
```

Then let your agent run the `/edit-video` workflow ([.agent/workflows/edit-video.md](.agent/workflows/edit-video.md)),
or follow the pipeline in [AGENTS.md](AGENTS.md).

Try the included demo: `node bin/fe.js still _demo --cues` then `node bin/fe.js render _demo`.

## How it works

```
footage ─► ffprobe ─► audio ─► faster-whisper medium, language=id (word timings, Tekken vocab prompt) ─► transcript
                                                                              │
  glossary.json / characters.json (EN + ID aliases) ─► scan (terms, characters, spoken notation, frame talk)
                                                                              │
                    agent: notes.md + edit.json (overlays) ◄── draft (optional first pass)
                                                                              │
     @napi-rs/canvas cards (styles/*.json, notation icons) ─► layout engine (HUD/facecam-safe stacking)
                                                                              │
                     ffmpeg overlay graph (fade/slide/pop) ─► output/<title>_edited.mp4 (+ chapters, terms)
```

## Commands

| Command | Purpose |
|---|---|
| `doctor` | Detect tools → `config/toolchain.json` |
| `models --fw medium` / `--ggml small` | Pre-download speech models into `.cache/` (multilingual only) |
| `new <slug>` / `list` / `probe <slug>` / `status <slug>` | Project management |
| `transcribe <slug>` / `import-transcript <slug> <file>` | Speech-to-text |
| `sheet <slug> [--every 0.05 --crop x,y,w,h]` / `frame <slug> --at t [--zones]` | Look at the footage (down to single frames) |
| `hits <slug> --from t --to t` | Hit frames from the practice-mode HUD (candidates + HUD readout sheet) for `counter` overlays |
| `move <char> [input|name] [--card|--video]` / `sync-moves [chars]` | Move list (TekkenDocs): names, frame data, properties, clips; ready cards (`moveRef`) / update after a patch |
| `scan <slug>` / `draft <slug>` | Find what to annotate / first-pass edit |
| `validate <slug>` | Schema, timing, glossary, readability, collisions |
| `still <slug> --cues` / `--at t` | Composited QA stills |
| `preview <slug> --from --to` / `render <slug>` | Video output |
| `styles` / `gallery` / `term` / `chars` / `notation` / `fonts` | Lookups and previews |

## Requirements

Node ≥ 20, ffmpeg + ffprobe on PATH. For transcription: Python with `faster-whisper` (or an ffmpeg build with the
whisper filter, or bring your own .srt). Optional notation PNGs in `assets/notation/`.
