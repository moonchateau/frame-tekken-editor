# Frame data

Tekken runs at **60 frames per second**: 1 frame = 1/60 s ≈ 16.7 ms.

## Fields (as shown in Practice mode, the command list, and community sites)

| Field | Meaning | Example |
|---|---|---|
| **Startup** | Frames until the move can hit. Written `i10`, `i13`… (i = impact). | Jab = i10 |
| **On block** | Frame advantage after the move is blocked. | `-12` (punishable), `+3` (attacker's turn) |
| **On hit** | Advantage after a normal hit. | `+8`, `+31a` (opponent airborne), `KND` (knockdown) |
| **On counter hit** | Advantage after a counter hit. | `+33a (+23)` launch, `CS` crumple stun |
| **Hit level** | `h` / `m` / `l` / `sm` / `t`, per hit in a string. | `m,h` |
| **Damage** | Base damage per hit (before scaling). | `10,12` |
| **Recovery** | Frames until the user can act after the move whiffs. | |
| **Properties** | Power crush, homing, tornado, heat engager, crouch/jump frames, chip, wall splat. | |

## Reading the numbers

| On block | What it means for the editor |
|---|---|
| +5 or more | Very plus: the attacker keeps the turn; some moves "force crouch". |
| +1 to +4 | Plus: pressure continues. |
| 0 | Even. |
| -1 to -9 | Safe but minus: the defender gets the turn. |
| -10 to -14 | **Punishable** with a jab or a better i12–i14 punisher. |
| -15 or worse | **Launch punishable** for most characters. |

Common suffixes: `a` = airborne (`+31a`), `c` = crouching, `KND` = knockdown, `CS` = crumple stun, `s` = stun,
`(+X)` = advantage if the opponent techs/recovers. Ranges like `-12~-11` happen with multi-hit or variable recovery.

## On-screen color convention (framedata cards)

The renderer colors values automatically: positive = green, 0 = neutral, -1..-9 = amber, -10 or worse = red,
`a`/KND/launch = green. Hit levels get colored chips (H yellow, M red, L blue, SM purple, T teal).

## Rules for the editor agent

1. Use only frame data that is **spoken in the video, visible in the footage (Practice mode frame display),
   or given in brief.md**. Never fill a framedata card from memory.
2. If the commentator gives a single number ("that's minus twelve") put only that field (`block: "-12"`).
   Unknown fields are left out, not guessed.
3. Write numbers the community way: `"-12"`, `"+8"`, `"i15"`, `"+31a"`, `"KND"`.
