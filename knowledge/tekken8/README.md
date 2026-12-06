# Tekken 8 knowledge base (for the editor agent)

Read this before you annotate any footage. It is the context a viewer needs and the context **you** need to
understand what the commentator is talking about.

| File | Read when |
|---|---|
| [13-bahasa-indonesia.md](13-bahasa-indonesia.md) | **Always first.** The footage is in Bahasa Indonesia: how the commentary sounds (code-switching, slang, spoken inputs), what the transcript looks like, and how to write on-screen text (Indonesian, Tekken terms in English). |
| [01-game-overview.md](01-game-overview.md) | Always. What Tekken 8 is, seasons, the roster at a glance. |
| [10-footage-and-hud.md](10-footage-and-hud.md) | Always. What the raw footage looks like (HUD, facecam, scenes) and where overlays may go. |
| [02-notation.md](02-notation.md) | Before writing any input / notation overlay. |
| [03-heat-rage-system.md](03-heat-rage-system.md) | Heat, Rage, recoverable health, chip damage, Power Crush, Tornado. The most-discussed T8 mechanics. |
| [04-offense-defense.md](04-offense-defense.md) | Hit levels, blocking, throws, parries, evasion, counter hits, punishment, mixups. |
| [05-frame-data.md](05-frame-data.md) | Before any `framedata` card or when the commentator says "-12", "i15", "plus on block". |
| [06-movement.md](06-movement.md) | Sidestep, sidewalk, backdash, Korean backdash, wavedash, crouch dash. |
| [07-combos-and-stages.md](07-combos-and-stages.md) | Launchers, juggles, Tornado, walls, floor/balcony breaks, okizeme. |
| [08-characters.md](08-characters.md) | When a character is mentioned. Full roster with styles and stance abbreviations. |
| [09-community-slang.md](09-community-slang.md) | When the commentator uses jargon ("turtle", "lab", "MU", "50/50", "KBD"…). |
| [11-patch-history.md](11-patch-history.md) | When a patch, season, nerf or buff is mentioned. |
| [12-modes-and-ranked.md](12-modes-and-ranked.md) | Ranked, ranks, Replay & Tips, Practice, Super Ghost Battle, Special Style. |

Machine-readable data used by the tools:

- [glossary.json](glossary.json): 120 terms. `i18n.id.short` is the **Indonesian card text that goes on screen**;
  `short`/`long` are English reference text for you; aliases (English + Indonesian, e.g. "darah putih", "nempel
  tembok") for transcript matching; related terms. Look terms up with `node bin/fe.js term <words>`.
- [characters.json](characters.json): 43 roster entries with aliases, styles and stances (`node bin/fe.js chars [name]`).
- [moves/](moves/README.md): the full move list of every character from TekkenDocs (current patch): input, move
  name, startup, block, hit, counter hit, hit level, damage, properties and a video clip per move. Look moves up with
  `node bin/fe.js move <character> <input or name>`; update after a patch with `node bin/fe.js sync-moves`.

## Accuracy rules

1. **The footage and the commentary are the ground truth.** If the commentator says a move is -14, that is what
   the video discusses. Only "correct" them with a `note` (variant `correction`) when you are sure.
2. **Never invent frame data, damage numbers or move names.** Use numbers that are spoken in the video, visible on
   screen (Practice mode frame display), provided in `brief.md`, or taken from the move list (`moves/`, via
   `fe move` and `moveRef`). Never from memory.
3. Facts marked *(verify)* came from secondary sources or are patch-dependent. Don't put them on screen unless
   the video itself confirms them.
4. Game knowledge here reflects patches up to v3.03 (late 2026). Balance changes every season. System-level
   facts (what Heat *is*) are stable; exact properties (how many frames, how much damage) are not.
5. Inputs are written for a character **facing right** (player 1 side), default "Arcade" controls.
