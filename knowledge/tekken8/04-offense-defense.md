# Offense and defense fundamentals

## Hit levels

| Level | Code | Blocked by | Notes |
|---|---|---|---|
| High | `h` | Standing guard | **Whiffs over a crouching opponent** (can be ducked and punished). Jabs are high. |
| Mid | `m` | Standing guard only | **Hits crouchers.** Backbone of offense. |
| Low | `l` | Crouching guard | Hits standing opponents. Big lows are usually very unsafe when blocked. |
| Special mid | `sm` | Standing **or** crouching guard | Many elbows/knees. |
| Throw | `t` | Cannot be blocked | Break with the right button, or duck (most throws are high). |
| Unblockable | `!` / `ub` | Cannot be blocked | Slow; avoid or interrupt. |

Strings are written with their levels in order, e.g. `1,2` = `h,h`; `df1,2` = `m,h`.

## Blocking

There is no block button. Standing still or holding **back** guards highs and mids; holding **down-back** (crouch)
guards lows and ducks highs and most throws, but loses to mids. "Fuzzy guard" means standing up just in time to
block a mid after crouching for a low.

## Throws

| Throw | Break | Notes |
|---|---|---|
| Generic 1+3 (left arm) | `1` | |
| Generic 2+4 (right arm) | `2` | |
| 1+2 throws / many command throws | `1+2` | Check the move: some command throws differ. |
| Side throws | `1` from the left side, `2` from the right | |
| Back throws | Cannot be broken | |
| Chain throws (King, Armor King, Nina…) | Each link has its own break | |

Rule of thumb on stream: "watch which arm reaches first": left = 1, right = 2, both = 1+2. Most throws are high, so
ducking avoids them (and the throw whiffs, which is punishable).

## Counter hits

An attack that lands while the opponent is in the startup or recovery of their own attack is a **Counter Hit** (shown on
screen). It deals more damage and gives more advantage, and many moves gain special effects on CH: launch, crumple,
stun, or a guaranteed follow-up (`NCc`: natural combo on counter hit).

## Punishment

If a blocked move leaves its user at **-10 or worse**, the defender can hit back with an attack fast enough to be
guaranteed:

| Disadvantage | Typical punish |
|---|---|
| -10 | i10 jab string (e.g. 1,2) |
| -12 / -13 | Character's i12/i13 punisher (often higher damage) |
| -14 | i14 punishers (some characters) |
| -15 or worse | **Launch punish**: i15 launcher (often uf+4 hopkick) into a full combo |
| Blocked low (crouching) | **While-standing punishers**: ws4 (fast), ws1+2/ws2 launchers |

"Whiff punish" = hitting an opponent whose attack **missed**, during its recovery.

## Mixups and pressure

- **Mixup:** forcing a guess between options that need different answers (mid vs low, strike vs throw, delay vs no
  delay). A "50/50" has equal reward on both sides and cannot be reacted to. The Mishima crouch-dash mixup
  (electric/mid vs hellsweep/low) is the textbook example.
- **Frame trap:** after a plus or slightly minus move, the next attack comes so soon that an opponent who presses a
  button gets counter-hit.
- **Delayable string:** the attacker can delay the next hit to catch opponents who try to interrupt.
- **Natural combo (NC):** every hit is guaranteed once the first one lands.
- **Turn:** Tekken is often described as turn-based: plus frames = your turn, minus = theirs.
  "Stealing a turn" = interrupting, power crushing, or evading.

## Evasion and crushing

| Property | Meaning |
|---|---|
| **Sidestep / sidewalk** | Moving laterally makes linear attacks whiff. Homing and well-tracking moves stop it. |
| **Low crush (jump)** | Airborne moves (hopkicks, some jumps) go over lows. |
| **High crush (crouch)** | Ducking or crouching moves go under highs (e.g. ws/crouch moves, Xiaoyu AOP, Azucena Libertador). |
| **Power crush** | Armor through highs and mids (see [03](03-heat-rage-system.md)). |
| **Backdash / KBD** | Retreat out of range so the opponent whiffs. |

## Parries and reversals

- **Low parry:** timed `df` as a low hits. Deflects most lows and gives a free hit.
- **Character parries/reversals:** some characters (Asuka, Leroy, Jun, King, others) have moves that catch strikes.
  Each has its own hit-level and timing rules.
- **Sabaki:** an attack with built-in parry frames.

## Okizeme and wake-up

After a knockdown the defender can: stay down, roll back, roll sideways, stand up, tech roll (if the knockdown allows
it), or do a wake-up attack. The attacker's pressure on these options is **okizeme** ("oki").
