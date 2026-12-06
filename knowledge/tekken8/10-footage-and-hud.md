# What the raw footage looks like

Every project's raw footage is **Tekken 8 gameplay** (usually 1920x1080 or 2560x1440, 60 fps) with the creator's
**facecam at the bottom center** and their **voice commentary** on the audio track.

## Screen map (16:9)

```
y=0.00 ┌──────────────────────────────────────────────────────────────┐
       │ P1 name/rank   P1 HEALTH ██████████  [TIMER]  ██████████ P2  │
       │ round markers  HEAT GAUGE ▬▬▬▬          ▬▬▬▬ HEAT GAUGE      │  HUD band (hudTop ≈ 0.16)
y≈0.16 ├──────────────────────────────────────────────────────────────┤
       │  top-left                top-center                top-right  │
       │                                                              │
       │  mid-left     [ the two fighters, center ]         mid-right  │  combo counter / damage
       │  (combo count                                    (combo count │  pop up mid-left/right
       │   P1 side)                                         P2 side)   │
       │  bottom-left                                    bottom-right  │
       │                     ┌──────────────────┐                     │
       │                     │     FACECAM      │                     │  facecam ≈ x 0.36–0.64,
y=1.00 └─────────────────────┴──────────────────┴─────────────────────┘          y 0.70–1.00
```

- **Health bars**: top left (P1) and top right (P2), with character name and player name. A **lighter section**
  of the bar is **recoverable health**. The bar glows red when the character is in **Rage**.
- **Heat gauge**: thin bar under each health bar. Full = Heat available; draining = Heat active; empty/greyed = used.
- **Timer**: top center (60 s rounds). **Round win markers** sit near the health bars.
- **Combo counter / damage** text appears on the attacker's side during combos ("4 HITS", damage numbers).
- **Practice mode HUD numbers change on the exact frame a hit lands**: "N Hit Combo", "NN Damage (last hit)" and the
  defender's "HEALTH 135 (14)". That makes them the reference for hit timing (`fe hits`). Notes: the combo counter
  appears from the 2nd hit; a damage tick can change HEALTH without a new hit (e.g. wall impact); HEALTH refills after
  the combo ends; wall splats and Tornado spins themselves don't change these numbers.
- On-screen callouts: "COUNTER", "HEAT", "RAGE", "TORNADO"-style effects, "K.O.", "PERFECT", "GREAT", "TIME".
- The **facecam** box is at the bottom center. Its exact size differs per creator: confirm it on a frame
  (`fe frame <slug> --at 30 --zones`) and adjust `layout.facecam` in `project.json`.

### Default layout values (config/defaults.json → overridable in project.json "layout")

```json
"facecam": { "x": 0.36, "y": 0.70, "w": 0.28, "h": 0.30 },
"hudTop": 0.16
```

Cards are never placed over the HUD band or the facecam; the layout engine stacks them to stay clear. If a card can't
fit, `fe validate` reports a `zone-overlap` warning.

## Scenes you will see in the footage

| Scene | How to recognize it | Editing notes |
|---|---|---|
| Menus / character select | Roster grid, no health bars | Good place for a `title` chapter or a lower-third with the matchup. |
| Loading / VS screen | Character portraits, stage name | Lower-third ("Jin vs Kazuya, Ranked"). |
| Round start | "ROUND 1 / FIGHT" | Avoid cards during the first 1–2 s of a round. |
| Neutral gameplay | Both fighters moving, no combo | Best time for term cards. |
| Combo / cinematic | Juggles, Heat Smash or Rage Art cinematic camera | Don't cover the action; keep cards to the side, short. |
| K.O. / replay | "K.O.", slow-motion replay | Good place for a note summarizing the lesson. |
| Practice mode | Training menu, **input history** on the left, **frame data** display, dummy settings | Notation and framedata cards fit well; keep clear of the input history column on the left. Add it to `layout.avoid` if it's always visible. |
| Replay & Tips | Replay UI with pause markers and suggestion panels on the side | Avoid the suggestion panel; add it to `layout.avoid` if needed. |
| Online ranked | Rank badges and player names before the match | Lower-third with rank. |

## Practical tips for the agent

1. Run `fe sheet <slug> --every 20` and look at the contact sheets before editing: you'll see which scenes exist
   and whether the facecam/HUD match the defaults.
2. If Practice mode's input display is on the left, add an avoid zone, e.g.
   `"avoid": [{ "name": "input-history", "x": 0, "y": 0.18, "w": 0.16, "h": 0.6 }]`, and anchor cards on the right.
3. Highlight HUD elements with a `highlight` overlay using fractions measured on a `--zones` frame (10% grid).
4. When the commentator says "here" or "watch this", the relevant moment is usually **0.5–2 s after** the words.
   Check stills around that time before placing a card.
