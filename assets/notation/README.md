# Notation icons

Drop your notation PNGs here. They are picked up automatically by every style and by inline `[notation]` in card text.

## Required names (case-insensitive)

| File | Meaning |
|---|---|
| `1.png` `2.png` `3.png` `4.png` | Buttons: left punch, right punch, left kick, right kick |
| `f.png` `b.png` `u.png` `d.png` | Forward, back, up, down |
| `df.png` `db.png` `uf.png` `ub.png` | Diagonals |

## Optional

| File | Used for |
|---|---|
| `n.png` (or `neutral.png`, `star.png`) | Neutral (☆) in `f,n,d,df` |
| `plus.png` | The `+` between a direction and a button (`df+1`) |
| `df_held.png` … or a `held/` folder (`held/df.png`) | Held directions (capital letters: `F`, `DF`). Without them the normal icon gets a colored underline. |

Accepted aliases: `lp/rp/lk/rk` for `1/2/3/4`, `d-f` / `d_f` for `df`, etc.

## Tips

- Square, transparent PNGs work best (e.g. 128x128 or 256x256). Non-square icons keep their aspect ratio.
- Directions assume the character **faces right** (player 1 side), like all community notation.
- Combined presses (`1+2`) draw both icons with a small `+`. Without PNGs, the classic 2x2 dot diagram shows all
  pressed buttons in one icon.
- After adding files: `node bin/fe.js notation "f,n,d,df:2"` to preview, and `node bin/fe.js doctor` to register them.
