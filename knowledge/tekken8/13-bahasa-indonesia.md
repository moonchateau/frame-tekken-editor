# 13. Bahasa Indonesia: how the commentary sounds and how to write the cards

The creator's videos are **always in Bahasa Indonesia**. Read this chapter before you read a transcript and before
you write any on-screen text.

**The rule in one line:** everything on screen is Bahasa Indonesia, except Tekken terms and mechanics, which stay
in English.

## 1. How Indonesian Tekken commentary sounds

Indonesian players and casters **code-switch**: the sentence is Indonesian, the game vocabulary is English.

> "Nah, di sini Jin **kena punish** karena **hellsweep**-nya **diblok**. Harusnya dia **sidestep** dulu, terus
> **whiff punish** pakai **launcher**. Abis itu masuk **Heat**, **combo**-nya **wall splat**, sakit banget tuh."

Patterns you will see:

| Pattern | Examples | Meaning |
|---|---|---|
| Indonesian affixes glued to English verbs | **di**punish / di-punish, **nge**launch, **ke**punish, **ke**-read, punish**in**, sidestep**in** | di- = passive ("got punished"), nge-/ng- = active, ke- = accidental/passive, -in = do it to someone |
| -nya on English nouns | combo**nya**, heat**nya**, Kazuya**nya**, darah putih**nya** | "the / his / its" |
| Particles (ignore when matching) | sih, dong, kok, nih, tuh, deh, kan, lho, wkwk | tone only |
| Fillers / connectors | jadi, nah, terus, abis itu / habis itu, lalu, kalau / kalo, misalnya | "so", "then", "if", "for example" |
| Pronouns | dia (he/she), kita (we, inclusive), kamu / lu / lo (you), gue / gua / aku / saya (I) | |

`fe scan` already handles affixes: "dipunish" → `punish`, "Kazuyanya" → `kazuya`, "combo-nya nempel tembok" →
`wall-splat`. If a term is not detected, search the transcript yourself.

## 2. Indonesian words → Tekken terms

These Indonesian words are in `glossary.json` as aliases, so `fe scan` finds them:

| Indonesian (as spoken) | Tekken term (glossary id) |
|---|---|
| darah | health (not a term; "darah" = health bar) |
| darah putih, darah abu-abu | Recoverable Health (`recoverable-health`) |
| darah merah | Rage (`rage`) |
| blok, ngeblok, diblok, keblok | Block (`block`) |
| jongkok, nunduk, menunduk | Duck / Crouch (`duck`) |
| lompat, loncat | Jump (`jump`) |
| lempar, lemparan, banting, bantingan, dibanting | Throw (`throw`) |
| langkah samping, nyamping | Sidestep (`sidestep`) |
| dash maju / dash mundur | Dash (`dash`) / Backdash (`backdash`) |
| nempel tembok, kena tembok | Wall Splat (`wall-splat`) |
| tembok pecah / jebol, pecah tembok | Wall Break (`wall-break`) |
| lantai pecah / jebol | Floor Break (`floor-break`) |
| dekat tembok, mepet tembok, di pojok, kepojok | Wall Pressure (`wall-pressure`) |
| bawa / dorong ke tembok | Wall Carry (`wall-carry`) |
| kena counter | Counter Hit (`counter-hit`) |
| serangan atas / tengah / bawah | High / Mid / Low (`high` / `mid` / `low`) |
| jugel | Juggle (`juggle`) |
| spam tombol, asal pencet, pencet-pencet | Mashing (`mash`) |
| keuntungan frame, untung frame | Frame Advantage (`frame-advantage`) |
| ronde, waktu habis | Round (`round`), Time Out (`time-out`) |
| mode latihan | Practice Mode (`practice-mode`) |
| notasi | Tekken Notation (`notation`) |
| gak / nggak / tidak bisa diblok | Unblockable (`unblockable`) |
| garansi, garanti, digaransi, dijamin kena | Guarantee (`guarantee`): on screen write "guarantee", not "garansi" |

General Indonesian gamer slang. These are usually **not** worth a card, but you need them to follow the talk:

| Slang | Meaning |
|---|---|
| sepuh, suhu, master | very experienced / high-level player (respectful) |
| kentang, noob, bocil | weak or low-skill player (teasing) |
| jago, gacor, sat set | skilled, playing great, fast and efficient |
| ke-read, kebaca, baca | the opponent predicted it ("read") |
| nebak, tebak-tebakan | guessing (usually about a mixup / 50/50) |
| curi giliran | steal the turn (`turn`) |
| main aman | play safe, often turtling (`turtle`) |
| abuse, spam | repeatedly using one strong move |
| OP, kuat banget, rusak | overpowered (`tier-list`) |
| hoki | lucky |
| naik rank / turun rank, derank | promotion / demotion (`ranked`) |
| ngelag, lag, nge-DC | lag, disconnect (`rage-quit`) |
| sakit, sakit banget | (of damage) "that hurts", big damage |
| GG, GG WP | good game |

## 3. Spoken inputs and numbers

Commentators read inputs in English, in Indonesian, or mixed:

| Spoken | Notation |
|---|---|
| "df satu dua", "d f one two", "bawah depan satu, dua", "down forward 1 2" | `df1,2` |
| "depan bawah empat" | `df4` |
| "atas depan empat", "uf four" | `uf4` |
| "dua tambah tiga", "dua plus tiga", "dua tiga barengan" | `2+3` |
| "ws dua", "while standing two" | `ws2` |
| "tahan depan" | `F` (held) |

Vocabulary: **depan** = forward (f), **belakang** = back (b), **bawah** = down (d), **atas** = up (u);
**satu / dua / tiga / empat** = 1 / 2 / 3 / 4; **tekan** = press; **tahan** = hold; **barengan / bersamaan /
tambah** = at the same time (+); **lalu / terus / abis itu** = then (,).

Frame talk: "minus sepuluh" (-10), "minus dua belas" (-12), "plus empat" (+4), "plus frame", "aman kalau diblok"
(safe on block), "bisa di-punish" (punishable), "startup-nya i15". Indonesian numbers: satu 1, dua 2, tiga 3,
empat 4, lima 5, enam 6, tujuh 7, delapan 8, sembilan 9, sepuluh 10, sebelas 11, dua belas 12, … lima belas 15,
dua puluh 20. `fe scan` detects these. Always check the actual number in the transcript (and the screen) before you
make a `framedata` card.

## 4. What speech-to-text does with this

Transcription runs Whisper `medium` with `language=id` and a prompt that says the speech is Indonesian with
English Tekken terms. Expect:

- English terms mostly spelled in English (Heat Burst, Power Crush, punish), sometimes phonetic: "hit sweep" →
  Hellsweep, "pawer crash" → Power Crush, "korean bekdes" → Korean Backdash, "Kazuea / Kazuya" → Kazuya,
  "elektrik" → Electric. Read leniently. Put the project's characters in `project.json` → `characters` to improve
  names.
- English words with Indonesian spelling: "atak" (attack), "kombo" (combo), "blok" (block), "tekel"... Treat them
  as the English term.
- Numbers as digits or words ("2 plus 3", "dua tambah tiga").
- If a sentence was **translated** into Indonesian when the speaker actually said it in English, that is normal
  Whisper behavior with `language=id`. Meaning is preserved; timing is still correct.

## 5. Writing on-screen text (cards, notes, titles)

1. **Bahasa Indonesia, semi-casual**, the way a friendly Indonesian Tekken YouTuber writes: use **"kamu"** (not
   "Anda", not "lu"). Short, clear sentences. No English sentences on screen.
2. **Tekken terms stay in English**, capitalized as in the glossary: Heat Burst, Power Crush, Counter Hit, launch
   punish, wall splat, plus on block, sidestep, i13. Bold the key term with `**…**`.
3. **Affixes on English terms use a hyphen**: di-punish, di-step, nge-launch, combo-nya, Heat-nya. Exception:
   **blok** is a normal Indonesian word, so write **diblok**, not "di-block".
4. Character names, move names and stance names stay official (Electric Wind God Fist, Hellsweep, Hitman stance).
5. Don't translate rank names or game modes (God of Destruction, Ranked, Practice mode, Arcade Quest).
6. Numbers: frame data as `+4`, `-12`, `i15`. Don't spell numbers out on cards.
7. Use the glossary's Indonesian card text (`fe term <words>` shows it as `card (id)`). Override `text` only to fit
   the video's context, and keep the same register.
8. **Chapter titles**: short Indonesian phrases, Tekken terms in English: "Cara Punish Hellsweep", "Kenapa Heat
   Itu Penting", "Bagian 2: Wall Combo". Kicker: "Bagian 1", "Bagian 2"… Banner: "Ronde 3: Final Round" (Final
   Round is the game's own callout).
9. Lower-thirds: names stay as they are ("Jin vs Kazuya"); subtitles in Indonesian where they are words
   ("Ranked · Tekken King", "Sesi latihan", "Turnamen lokal").

### Built-in labels (rendered automatically)

| Overlay | Label |
|---|---|
| note `tip` / `info` / `warning` / `fact` / `question` / `correction` | TIPS / INFO / HATI-HATI / TAHUKAH KAMU / PERTANYAAN / KOREKSI |
| term category chips | HEAT SYSTEM, RAGE, MENYERANG, BERTAHAN, PERGERAKAN, FRAME DATA, NOTASI, COMBO, STAGE, THROW, SISTEM GAME, ISTILAH KOMUNITAS, MODE GAME, RANKED |
| framedata grid | Startup / Block / Hit / CH / Level (Tekken terms, kept in English) |
| related terms footer | "Terkait: …" |
| chapters file | first chapter "Intro"; `.terms.md` title "Istilah yang dijelaskan di video ini" |

### English → Indonesian examples

| Don't (English on screen) | Do (Bahasa Indonesia + English terms) |
|---|---|
| A blocked **hellsweep** is launch punishable: use [ws2]. | **Hellsweep** yang diblok itu launch punishable: balas pakai [ws2]. |
| Step it! This move is linear. | Sidestep aja! Move ini linear. |
| He keeps his turn because the move is plus on block. | Dia tetap pegang giliran karena move-nya **plus on block**. |
| Don't press buttons here: you'll get counter hit. | Jangan pencet tombol di sini, kamu bisa kena **Counter Hit**. |
| Heat Burst absorbs attacks. | **Heat Burst** menyerap serangan lawan. |
| Wait for the whiff, then punish. | Tunggu serangannya meleset, lalu **whiff punish**. |
| Three ways to enter Heat | Tiga cara masuk Heat |
| Did you know? | (use `variant: "fact"`: the chip says TAHUKAH KAMU) |
