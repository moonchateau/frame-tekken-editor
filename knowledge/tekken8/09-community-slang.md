# Community slang and commentary vocabulary

Words a Tekken commentator uses casually. Most are in `glossary.json` (search with `fe term <word>`); this page
gives meaning and **whether it deserves an on-screen explanation** for a general audience.

| Term | Meaning | Card? |
|---|---|---|
| 50/50 | A guess with equal reward on both sides (e.g. mid or low) | Yes, first mention |
| Abare | Pressing buttons to interrupt the opponent's pressure (Japanese) | Yes |
| Bait | Doing something to provoke a predictable response (e.g. baiting a Rage Art) | Maybe |
| Block punish / punish | Guaranteed hit after a blocked unsafe move | Yes |
| Broken / busted / OP | Overpowered in the current patch | No |
| Buffer | Entering an input early so it comes out on the first possible frame | Maybe |
| Chip | Chip damage | Yes (Heat) |
| Cornered / walled | Back against the wall | No |
| CH | Counter hit | Yes |
| Delay / delayed string | Varying the timing of a string's next hit | Maybe |
| DJ | Devil Jin | No (lower-third if needed) |
| Electric / EWGF | Electric Wind God Fist (Mishima just-frame uppercut) | Yes |
| Footsies / neutral | The spacing game before anyone commits | Maybe |
| Frame trap | Gap-free follow-up that counter-hits button presses | Yes |
| Get-off-me move / panic button | Escape tool under pressure (Rage Art, Heat Burst, power crush) | Maybe |
| GOD / God of Destruction | Highest rank | Yes once |
| Hellsweep | Mishima crouch-dash low sweep | Yes |
| Hopkick | Jumping launcher, usually uf+4 | Yes |
| i10 / i15 | Startup speed in frames | Yes once |
| Jab check | Using a jab to interrupt or test | No |
| KBD | Korean backdash | Yes |
| KND | Knockdown | No |
| Lab / labbing | Practicing a situation in Practice mode | Maybe |
| Launch punishable | -15 or worse on block | Yes |
| Mash / mashing | Pressing buttons rapidly | No |
| MU / matchup | Character-vs-character knowledge | Maybe |
| NC / NCc | Natural combo / natural combo on counter hit | Yes |
| Oki / okizeme | Wake-up pressure | Yes |
| Plus / minus | Frame advantage / disadvantage | Yes once |
| Poke | Fast, low-commitment attack | No |
| Read | Predicting the opponent's action | No |
| Sabaki | Attack with built-in parry | Yes |
| Spacing | Controlling distance | Maybe |
| Step / SS / SSL / SSR | Sidestep (left/right) | Yes once |
| String | Preset attack sequence | Maybe |
| Take your turn / steal the turn | Attack when you have advantage / interrupt | Maybe |
| Tech | Tech roll or throw break, depending on context | Yes (clarify which) |
| Tier list / top tier | Community strength ranking | No |
| Turtle / turtling | Very defensive play | Maybe |
| Whiff / whiff punish | Missed attack / punishing it | Yes |
| WS / FC / WR / BT | While standing / full crouch / while running / back turned | Yes once (notation chip) |

## Typical commentator phrasing → what to show

| They say… | Overlay idea |
|---|---|
| "That's launch punishable!" | `term` launch-punish, or `note` tip with the punisher if shown |
| "He's in Heat now" | `term` heat (first time), then nothing on repeats |
| "Down-forward one two" | `notation` `df1,2` with the move name if known |
| "That electric is plus" | `framedata` with only `block: "+"` value if a number is spoken; otherwise a `note` |
| "Watch the KBD here" | `term` korean-backdash + optional `highlight` on the character |
| "He broke the throw" | `term` throw-break (first time) |
| "Bad habit: always rolls back" | `note` (variant `tip` or `info`) |
| "Wrong, that was actually a 1+2 break" | `note` variant `correction` only if certain |
