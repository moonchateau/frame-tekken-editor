# Tekken notation (how inputs are written and drawn)

Community notation (Wavu Wiki, TekkenDocs, tournament guides). The renderer understands all of this. Test any
string with `node bin/fe.js notation "df1,2"` (writes a PNG preview).

## Buttons

| Notation | Meaning | Default PS / Xbox |
|---|---|---|
| `1` | Left punch (LP) | Square / X |
| `2` | Right punch (RP) | Triangle / Y |
| `3` | Left kick (LK) | Cross / A |
| `4` | Right kick (RK) | Circle / B |
| `1+2` | Press 1 and 2 together | |
| `1+2+3+4` | All four buttons together | |

The classic button diagram is a 2x2 grid (1 2 on top, 3 4 below) with the pressed buttons filled. The renderer
draws exactly this as a fallback icon until your PNGs are in `assets/notation/`.

## Directions (character facing right)

```
ub  u  uf          7 8 9
 b  n  f    ~      4 5 6   (numpad equivalent, rarely used in Tekken)
db  d  df          1 2 3
```

| Notation | Meaning |
|---|---|
| `f` `b` `u` `d` | Tap forward / back / up / down |
| `df` `db` `uf` `ub` | Diagonals (also written `d/f`, `d/b`, `u/f`, `u/b`) |
| `F` `B` `U` `D` `DF`… | **Capital = hold** the direction |
| `n` | Neutral (return the stick to center), drawn as a star ☆ |

## Separators and modifiers

| Notation | Meaning | Example |
|---|---|---|
| `,` | Then (next input in sequence) | `1,2` = jab, then 2 |
| `+` | Together / at the same time | `df+1`, `1+2` |
| `~` | Immediately after (fast, almost together) | `f~b` |
| `:` | **Just frame**: on the exact frame | `f,n,d,df:2` (electric) |
| `*` | Hold the button | `1*` |
| `>` | Followed by: next move of a sequence (channel rule) / cancel into | `df1,1 > 1+2`, `b1 > SS` |
| `x2` / `x3` | Repeat | `1 x3` |
| `( )` | Optional / alternative part | |

## State and position prefixes (rendered as small chips)

| Prefix | Meaning |
|---|---|
| `WS` | While Standing: during the rise from a crouch. `ws4`, `ws2`. |
| `FC` | Full Crouch: while fully crouched. `FC df1`. |
| `WR` | While Running (after `f,f,f`). |
| `SS` / `SSL` / `SSR` | Sidestep (left / right). |
| `SW` / `SWL` / `SWR` | Sidewalk (hold the sidestep). |
| `BT` | Back Turned (facing away). |
| `CD` | Crouch Dash: `f,n,d,df`. |
| `CH` | Counter Hit (property applies only on counter hit). |
| `H.` | During Heat (e.g. `H.2+3` = Heat Smash). |
| `R.` | During Rage. |
| `T!` | Tornado property (combo notation). |
| `W!` | Wall splat / wall bound (combo notation). |
| Stance abbreviations | `HMS` (Lee Hitman), `LFF`/`RFF` (Hwoarang flamingos), `LIB` (Azucena Libertador), `ZEN` (Jin Zanshin), `AOP` (Xiaoyu Art of Phoenix)… see [08-characters.md](08-characters.md). |

## Motion shortcuts

| Notation | Expands to |
|---|---|
| `qcf` | `d, df, f` (quarter circle forward) |
| `qcb` | `d, db, b` |
| `hcf` | `b, db, d, df, f` (half circle forward) |
| `hcb` | `f, df, d, db, b` |

## Universal inputs worth knowing

| Input | What it does |
|---|---|
| `2+3` | Heat Burst (outside Heat); Heat Smash (`H.2+3`, during Heat) |
| `df+1+2` | Rage Art (when in Rage) |
| `1+3` / `2+4` | Generic throws (break with `1` / `2`) |
| `b,b` | Backdash |
| `b,b,db,b` (repeat) | Korean backdash |
| `f,f` | Forward dash; `f,f,f` run |
| `f,n,d,df` | Crouch dash (Mishimas: wavedash when repeated) |
| `u` / `d` (tap) | Sidestep into / out of the screen |
| `df` (timed vs a low) | Low parry |

## Combo notation example

`df+2, 1, b+2,1 T!, dash b+1,2,1 W!` reads: launch with df+2, juggle with 1, Tornado with b+2,1, dash, then
b+1,2,1 into a wall splat. Commas inside a string (b+1,2,1) belong to the same string.

## Writing notation on screen

- **Channel rule: commas inside one string, ` > ` between moves of a sequence.** Kazuya's string is `df3+4,1,2`;
  Reina's combo route is `df1,1 > 1+2`, never `df1,1,1,2` (the narrator may say it that way: split it where a new
  move starts). Plain text (titles, labels, bullets, notes) keeps the commas. Graphical notation (notation cards,
  inline `[...]` icons) hides the commas automatically and spaces the `>`, so write standard notation in `input` too.
- `df1,2` and `df+1,2` are both fine in `input` (they render the same).
- Prefer the shortest correct notation. Add a `label` (move name) and a `caption` (what it does) instead of longer
  notation.
- For held directions use capitals (`f,F+2`). The renderer marks held directions (filled icon / underline).
- Inline notation inside any card text: wrap it in brackets: `"Punish with [ws4] or [df1,2]"`.
- Bold/highlight words inside card text with `**double asterisks**`.
