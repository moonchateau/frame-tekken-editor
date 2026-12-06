# projects/

One folder per video. Create one with `node bin/fe.js new <slug>`, or just make a folder and put the footage in it:

```
projects/<slug>/
  footage/            ← raw, unedited video (gameplay + facecam). Never modified by the tools.
  brief.md            ← optional instructions from the creator (title, audience, terms to explain, style)
  project.json        ← title, characters, layout overrides, probed media info
  transcript/         ← transcript.txt (readable), transcript.json (word timings), transcript.srt
  notes.md            ← the agent's summary, outline, term plan, open questions
  edit.json           ← the edit timeline (overlays)
  work/               ← scan.md, contact sheets, stills/QA grids, rendered cards, ffmpeg graph (disposable)
  output/             ← <title>_edited.mp4, .chapters.txt, .terms.md
```

Folders starting with `_` are examples/fixtures and are hidden from `fe list`:

- `_demo/`: synthetic 43-second clip (test pattern + text-to-speech commentary) with a fully worked
  brief/notes/edit.json showing every overlay type. Try: `node bin/fe.js still _demo --cues` or `node bin/fe.js render _demo`.

Large footage is git-ignored (only `_demo` footage is tracked).
