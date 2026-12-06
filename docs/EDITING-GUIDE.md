# Editing guide: what to annotate, when, and how

The goal of every edit: **a viewer who doesn't know Tekken jargon can follow the commentary**, while an
experienced viewer isn't annoyed by clutter. Overlays explain; they never compete with the gameplay.

> **Language:** the footage is Bahasa Indonesia. **All on-screen text is Bahasa Indonesia; Tekken terms and mechanics
> stay in English.** Full rules, slang and examples: `knowledge/tekken8/13-bahasa-indonesia.md`.

## 1. Overlay types and when to use them

| Type | Use it for | Default anchor | Typical length |
|---|---|---|---|
| `term` | First mention of a mechanic / jargon (Heat Burst, KBD, launch punish). Text comes from `glossary.json`. | mid-left | 4–8 s |
| `notation` | An input that is spoken or demonstrated ("bawah depan satu dua", "df one two"). Optional `label` (move name) and `caption`. | mid-right | 3–6 s |
| `framedata` | When frame numbers are discussed ("minus dua belas", "startup-nya i15", "aman kalau diblok") or a key move is shown. Use `moveRef` (numbers from the move list, `fe move`); set fields yourself only when the video shows other numbers. | mid-right | 5–8 s |
| `clip` | The move's clip (TekkenDocs) in a small window: usually `"clip": true` on a framedata card, or alone when a move is named but not shown clearly. Not on every card: 1–3 per video where seeing the move helps. | under its card / mid-right | as its card |
| `note` | Tips, clarifications, corrections, fun facts, questions to the viewer. Variants: `tip`, `info`, `warning`, `fact`, `question`, `correction`. | mid-right | 4–8 s |
| `textbox` | Lists and summaries ("Tiga cara masuk Heat"), multi-point explanations, patch change lists. `title` + `text` and/or `bullets`. | top-left | 5–12 s |
| `title` | `chapter` = big section title at topic changes; `lowerthird` = matchup / player / rank; `banner` = short top label ("Ronde 3"). | center / bottom-left / top-center | 2.5–4 s |
| `counter` | The narrator counts hits / wall hits / splats in a demo. One focus box per counted moment, label "Wall Hit 1, 2…", Tornado green, over-limit hits marked Drop. Times from `fe hits`. See 3c. | (rect) | the demo |
| `highlight` | The "focus" box: **every time** the narrator talks about a character's animation/state or a UI element (combo counter, frame data, damage, Heat gauge). `rect` in frame fractions + short `label`. See 3b. | (rect) | 1.5–4 s |

## 2. Timing rules

1. **Start 0.2–0.4 s before the word is spoken** (`lead`), so the card is readable when the viewer hears it.
   Word timings are in `transcript/transcript.json`.
2. **Minimum on-screen time = reading time.** `fe validate` warns if a card is shorter than
   ≈ 1 s + words ÷ 4. Never shorter than 2.5 s.
3. Keep cards up while the topic is being discussed, max ~12 s for normal cards.
4. **At most 2 overlays at once** (`layout.maxConcurrent`). Prefer 1.
5. **First mention only** for term cards. Repeat only if the term returns after a long gap (≥10 min) or the
   creator asks.
6. Don't start cards in the first ~1.5 s of a round ("FIGHT" splash) or during K.O. slow-motion unless the card is
   about that moment.
7. During combos and cinematics (Heat Smash, Rage Art) keep cards short and to the side.
8. Chapter titles go at real topic changes (check the outline in `notes.md`), 2.5–4 s, preferably while the
   footage is calm (menus, round start, replay).

## 3. Placement rules

- **Never cover the facecam** (bottom center) or the **HUD band** (health/Heat/timer at the top). The layout engine
  enforces this and stacks cards; `fe validate` reports collisions.
- **Never cover the characters**, not even for a moment. The engine can't see them, so:
  - put cards on the side **opposite the action**: if the fight happens on the right, anchor left;
  - when a character sits where a card would go (e.g. pinned at the wall on the right), add a `protect` zone around
    them for that time span; the card moves to the other side, or `fe validate` warns;
  - check every card in the QA stills, at its start and its end (characters move).
- **Practice-mode panels** (input history, frame data, combo counter, damage): covering them is fine, **unless the
  narrator is talking about that panel** at that moment. Then add a `protect` zone over the panel for that time span
  (and usually a `highlight` on it, see below). Don't add the panels to `layout.avoid`: that blocks them for the
  whole video and leaves too little room for cards.
- Term cards on the left, notation/framedata/notes on the right is a good default rhythm (defaults do this).

## 3b. Highlights (the "focus" box)

A `highlight` draws a box around an area with a label chip. **Standing rule: add one whenever the narrator talks about**
- a **character's animation or state**: wall splat, peel off, slide down, crumple, stagger, airborne, Heat activation;
- a **UI element**: frame data panel, combo counter, damage number, input history, Heat gauge, health bar.

How:
- Box the area for as long as it is discussed (typically 1.5–4 s). `label`: 1–3 words, Indonesian with English
  Tekken terms ("Peel off", "Combo counter", "Frame data Jin").
- A highlight is fixed in place. If the character moves a lot, split it into several short highlights that follow them.
- Measure `rect` on `fe frame <slug> --at <t> --zones` (10% grid); check it with `fe still <slug> --at <t>`.
- Cards keep clear of an active highlight automatically; highlights don't count toward the 2-overlays limit.
- Don't box something the narrator isn't talking about.

## 3c. Counters (frame-exact)

When a demo is about **how many** hits / wall hits / splats happen, use one `counter` overlay instead of many
highlights. Every step must appear **on the frame the hit lands**, not when the narrator says the number.

1. `node bin/fe.js hits <slug> --from <t> --to <t>` over the demo (3-15 s). It prints hit candidates and writes HUD
   sheets to `work/hits/hud_*.jpg`: the combo counter and the defender's HEALTH every 0.05 s, time on each tile,
   candidates outlined. **Read the sheet**: a hit is the first tile where the combo count or HEALTH changes.
   The list finds about 85 % of hits and adds some extras (camera moves, health refilled after a combo, damage ticks
   without a new hit), so confirm every step on the sheet. `--counter <id>` prints a skeleton with the times.
2. Splats, wall contact and Tornado spins don't change the HUD. Find them on a frame strip:
   `node bin/fe.js sheet <slug> --from <t> --to <t+1.5> --every 0.05 --crop 0.4,0.1,0.5,0.7` (labels in hundredths).
3. Decide what the narrator counts (e.g. wall hits only: Tornado keeps the count) and write the counter:
   `kind: "tornado"` keeps the count and turns green, `limit: 3` marks hit 4 as Drop, `kind: "total"` ends with the
   total. Put a `rect` on a step when the character moves out of the box.
4. Check every step with `fe still <slug> --cues` (one still per step).

The attacker is on the left by default; for a right-side attacker add `--side p2`. On footage with a different HUD,
check the regions with `fe hits <slug> --show-rois --at <t>` and set `"hits": { "hud": {...} }` in project.json.

## 4. Writing rules

- **Bahasa Indonesia on screen, Tekken terms in English.** Semi-casual, "kamu" (not "Anda"). Hyphenate Indonesian
  affixes on English terms: di-punish, nge-launch, combo-nya (but "diblok": blok is Indonesian).
- **Short.** Term cards use the glossary's Indonesian text `i18n.id.short` automatically (≤ ~130 characters). Notes
  ≤ ~25 words. Bullets ≤ ~8 words each. Indonesian runs ~15% longer than English: keep it tight.
- **Plain language first, jargon second.** "Menyerap serangan high dan mid" beats "punya PC frames".
- **Use the commentator's words** for names of moves/characters; spell them as in `characters.json`/`glossary.json`.
- Use `**bold**` for the key word and `[notation]` for inputs inside text: `"Habis block low, punish pakai [ws4]."`
- **Inputs: commas inside one string, " > " between moves of a sequence.** In plain text (titles, labels, bullets,
  notes) write `df3+4,1,2` and the combo route `df1,1 > 1+2` (not df1,1,1,2). Notation cards and inline `[...]`
  icons hide the commas automatically, so keep standard notation in `input` too.
- **Move names and frame data come from the move list** (`fe move <character> <input or name>`, AGENTS.md rule 13):
  use `moveRef` on framedata and notation cards. Not sure which move the footage shows? `fe move ... --video` gets the
  move's clip and a frame sheet; compare the animation.
- **Never invent facts**: no made-up frame data, damage, move names, patch details. If you are unsure, skip the card
  or turn it into a `question` note for the creator (and list it in `notes.md` → Open questions).
- Corrections (`note` variant `correction`) only when certain and the creator would agree. Be polite and brief.
- No emojis unless the brief asks for them. Sentence case in body text; the style decides heading casing.
- Chapter titles: short Indonesian phrases ("Cara Punish Hellsweep", "Kenapa Heat Itu Penting"), kicker "Bagian 1".

## 5. What a good pass looks like (per 10 minutes of commentary)

- 1–3 chapter titles (if the video has sections)
- 6–15 term cards (first mentions of important mechanics)
- 2–8 notation / framedata cards (when inputs or numbers are discussed)
- 2–6 notes (tips, clarifications)
- A highlight every time a character's state or a UI element is discussed (often 5–15)
- Never more than ~6 overlays in any minute

## 6. Workflow per project (summary)

1. `fe status <slug>`. Read `brief.md` if filled.
2. `fe transcribe <slug>` (Indonesian, `medium` model, ≈0.8x realtime), then read `transcript/transcript.txt` fully.
   Expect code-switching and phonetic spellings of English terms (see `13-bahasa-indonesia.md` §4).
3. `fe sheet <slug> --every 20` and look at the sheets (scenes, facecam position). `fe frame <slug> --at 30 --zones`
   to confirm layout; fix `project.json.layout` if needed.
4. `fe scan <slug>`, then read `work/scan.md`.
5. Write `notes.md`: summary, outline/chapters, terms to explain, open questions.
6. `fe draft <slug>` for a first pass (optional), then **curate edit.json by hand**: delete weak cards, fix timing,
   add chapters, notes, notation, framedata, highlights; remove every `review: true`.
7. `fe validate <slug>` until 0 errors (warnings should be understood/resolved).
8. `fe still <slug> --cues` and **look at the QA grid images**. Fix anything ugly, overlapping or mistimed.
9. `fe preview <slug> --from <t> --to <t>` for a few tricky sections (animation/timing check).
10. `fe render <slug>`. Report the output path, overlay count, and open questions to the creator (in Bahasa
    Indonesia unless they write to you in English).
