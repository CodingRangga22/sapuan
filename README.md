# SAPUAN

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/CodingRangga22/sapuan/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/CodingRangga22/sapuan/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

An entry for the [make.fun flight bounty](https://make.fun/bounty/best-flight-game-20261220-1200).

**Fly the swath at three metres: every litre you spray makes her lighter and harder to hold down.**

A crop-duster game in plain browser JavaScript, true 3D on a 2D canvas, no libraries and nothing
loaded over the network. You load the hopper with water, seed or fertiliser pellets, fly parallel
swaths a few metres over the crop, pull up over wires and the windbreak, turn at the headland and
land back on the dirt strip. The hopper drains as you spray, so the aircraft gets lighter through
every pass: less nose to hold the band, more float, a quicker climb and a balloon out of the band if
you push the throttle. The first pass and the last pass of the same field do not fly the same way.

Content in this build (counted from the data, not claimed): 32 jobs = 1 field x 8 job kinds x 4
winds, 1 aircraft, 7 damage parts, 3 medals a job (96 medals).

## Play

    node serve.ts          # then open http://localhost:8080

Keyboard: W/S pitch, A/D roll, Q/E rudder, Shift/Ctrl throttle, Space boom, V flaps, G gear,
B brakes, C camera, P pause, R restart, M mute, 1/2 choose. Board: arrows pick a job, +/- load,
Enter flies. Mouse alone: drag to fly the stick, wheel is throttle, right-click is the boom, click
the tabs, options and buttons.

## Checks

    node tools/level-lint.mjs        # every job reachable and flyable from the data
    node tools/autopilot-check.mjs   # every job flown, finished and landed by the autopilot
    node tools/keyboard-check.mjs    # every job picked and flown with key presses only
    node tools/capture.mjs m1        # screenshots, measured review and contact sheet

## Layout

`game/src/` holds one job per file: the flight model and weight and balance, the hopper, spray,
drift, coverage, swath lines and headland turns, hazards and damage, guidance and the autopilot,
the sortie step, the career board, the camera, mesh, world, aircraft and HUD renderers, the panel,
landing grading, audio, input and the shot director. `main.ts` builds the hand-in with the vendored
make.fun library.
