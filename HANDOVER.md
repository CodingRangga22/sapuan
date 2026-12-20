# HANDOVER - SAPUAN (make.fun flight bounty best-flight-game-20261220-1200)

## Sessions that built this entry (all started after the opening)
- 95079389-f220-40f3-a7d2-5a51ead2dfda - setup: kit, skills, git init, LICENSE, serve.ts, vendor
- 7b43b920-fe82-4e7a-bd45-7e666f8a56f1 - wrote the first twelve game/src modules
- 121c2f0b-861f-4aa7-a966-a63fe85c8d1e - finished M1: sim, renderer, HUD, tools, shots, push

## State at the end of M1
- Playable: board -> load planner -> take-off -> swath lines with live weight, spray, drift and
  coverage -> wires (under/over), windbreak, tower -> headland turns -> landing graded -> reload
  or debrief with medals and pay. Keyboard alone and mouse alone both work.
- Content: 1 field (LONG ACRE), 8 job kinds, 4 winds = 32 jobs; 1 aircraft (TERN 400).
- Checks: level-lint 0 problems; autopilot-check 32/32; keyboard-check 32/32.
- Screenshots: tools/capture.mjs writes screenshots/1-4 and contact-sheet-m1.png (gitignored).
- Bundle, sizes and hashes: SUBMIT-flight.md (local, gitignored, rewritten after each push).

## Next (M2)
- 11 more fields on the valley map (FIELDS data), 3 light states, 4 aircraft, 24 refits.
- Title and counter strip read the counts from the data; update index.html <title> by hand.
- Start M2 in a fresh session; add its id above.
