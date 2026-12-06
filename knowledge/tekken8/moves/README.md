# Move list (Tekken 8)

Every character's moves, from **[TekkenDocs](https://tekkendocs.com)**. Credit: frame data by tekkendocs.com and
rbnorway.org (originally from [wavu.wiki](https://wavu.wiki)). TekkenDocs allows use of the data it serves and asks
for credit to tekkendocs.com and rbnorway.org: keep that credit in descriptions or credits of videos that show the
numbers.

## Files

| File | Content |
|---|---|
| `<character>.json` | One character: `character` (id, name, wavu name, aliases), `source`, `fetchedAt`, `stances`, `moves` (one move per line) |
| `index.json` | All characters: id, display name, aliases, move count, fetch date |
| `CHANGES.md` | Written by `fe sync-moves` when a sync changes data (patches, corrections): which moves changed and how |

A move:

| Field | Example | Meaning |
|---|---|---|
| `command` | `df+1,1` | Input as TekkenDocs writes it (`+` after a direction). On screen the channel style drops it: `df1,1` |
| `name` | `Muso Tensho` | Move name (empty for some moves) |
| `hitLevel` | `m, h` | Hit level of each hit |
| `damage` | `10, 14` | Damage of each hit |
| `startup` | `i13~14, i20` | Startup of each hit (the card shows the first) |
| `block` / `hit` / `counterHit` | `-4` / `+7` / `+7` | Frame advantage. `a` airborne, `(+X)` after tech, `KND` knockdown |
| `recovery`, `recoveryState` | `r28`, `FC` | Recovery frames, state the move recovers in |
| `notes` | `* Combo from 1st hit` | TekkenDocs notes |
| `tags` | `{ "he": "", "pc": "7~16" }` | Properties, some with frames: `he` Heat Engager, `hb` Heat Burst, `hs` Heat Smash, `pc` Power Crush, `trn` Tornado, `hom` homing, `spk` spike, `bbr` balcony break, `fbr` floor break, `js` jump status, `cs` crouch status, `ps` parry state, `is` invincible, `chp` chip damage, `stp` sidestep (SS/SSL/SWR...), `elb`/`kne`/`hed`/`wpn` elbow/knee/head/weapon. A few odd keys are TekkenDocs parsing leftovers. |
| `video` | `{ file, tekkendocs, wavu }` | The move's clip on the TekkenDocs CDN and on wavu.wiki |

## Commands

```bash
node bin/fe.js move reina                    # every move of a character (input, name, startup, block, hit)
node bin/fe.js move reina df1,1              # one move: all fields, properties, notes, clip URLs
node bin/fe.js move kazuya "wind god"        # search by name
node bin/fe.js move reina "df1,1 > 1+2"      # a sequence, move by move
node bin/fe.js move reina df1,1 --card       # ready framedata + notation cards (moveRef) to paste into edit.json
node bin/fe.js move reina df1,1 --video      # download the clip (.cache/moves/) + a frame sheet to compare with the footage
node bin/fe.js sync-moves                    # update every character after a patch (writes CHANGES.md)
node bin/fe.js sync-moves reina kazuya       # update some characters
```

Inputs match in any spelling: `df1,1` = `df+1,1` = `DF+1, 1`; characters by id, name or alias (`dvj`, `Jack-8`).

## In edit.json

```json
{ "id": "fd-1", "type": "framedata", "start": 226.6, "end": 233, "moveRef": { "character": "reina", "input": "df1,1" } }
{ "id": "n-1", "type": "notation", "start": 226.6, "end": 231, "moveRef": { "character": "alisa", "input": "uf3+4" } }
```

Add `"clip": true` to the framedata card to play the move's clip in a small window under it (with the credit line
"Video: tekkendocs.com"), or use a `clip` overlay on its own.

The cards are filled at render time; fields set on the overlay win (for numbers the video shows differently). See
docs/EDIT-SCHEMA.md → framedata. The data reflects the patch on its fetch date: when the video is older than a
balance patch, its numbers can differ. `fe validate` warns about every difference.
