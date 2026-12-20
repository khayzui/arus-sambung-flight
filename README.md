# ARUS SAMBUNG — Sky-Bridge of the Storm-Cut Isles: 24 islands, 96 anchor rings, 12 storm fronts, 36 ferry routes, 60 medals

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/khayzui/arus-sambung-flight/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/khayzui/arus-sambung-flight/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

**24 islands · 96 anchor rings · 12 storm fronts · 8 segment types · 36 ferry routes · 60 medals · one storm cut the archipelago in two, and the second storm arrives in 13:00 — SAMBUNG (connect) is the verb: fly through a span's anchor rings in order and the light-bridge segment grows across the sea, the next island lights up, its runway lamps come on, and its ferry routes start sailing and stay sailing. The terrain itself changes because you flew it: dark islands turn gold one by one until the whole chain glows.**

![Chase view mid-flight: the aircraft banking toward anchor ring 3/5 with its beacon pillar, lit instruments showing ALT 343 m, SPD 212 km/h, HDG 024 degrees, the growing light-bridge and its pylons below, volcano islands with lit runways ahead, Pulau Garam just lit 7/24, storm fronts on the horizon](screenshots/1-flight.jpg)
![Campaign map of the whole archipelago: 11 of 24 islands lit gold and chained by glowing bridge segments, 17 of 36 ferry routes sailing, 12 storm fronts marked, next segment card for Pulau Teras Hijau, 20 of 60 medals earned](screenshots/2-map.jpg)
![Late-campaign pressure: a storm front dead ahead with rain curtain and lightning, bridge integrity falling, the second storm 02:45 away, 15 of 24 islands lit, anchor ring framed between the clouds and the island chain](screenshots/3-storm.jpg)
![Win state JEMBATAN UTUH: all 24 islands connected, 96 of 96 rings threaded, 36 of 36 ferry routes alive, score 28150, 47 of 60 medals on the medal shelf](screenshots/4-win.jpg)

## How it plays

- **SAMBUNG (connect) is the flight.** Each of the 23 bridge spans carries 4–5 glowing anchor rings (96 in total). Thread them in order — the next ring wears a beacon pillar to the sky and a distance readout — and the light-bridge deck grows ring by ring. Finish a span and the island at its end lights up permanently: houses glow, runway lamps blink, and every ferry route touching it starts sailing.
- **The world remembers.** Lit islands stay lit, finished segments stay built, ferries keep sailing their 36 routes (23 span crossings + 13 shortcuts), and 60 medals (fast spans, clean spans, storm runs, campaign feats) fill the medal shelf. The campaign map shows the whole chain turning gold.
- **12 storm fronts fight back.** Flying through a front means wind shear, hull damage and a broken clean-span medal; storms also chew finished segments, so bridge integrity falls until you repair it. The HUD warns WIND SHEAR and the minimap paints every front red.
- **Fuel and repair are flight decisions.** Fuel burns with throttle; fly low and slow over a lit island's runway to refuel, patch the hull and repair the nearest damaged segment. Run dry, break the hull, let integrity collapse, or let the 13:00 second-storm clock run out and the bridge breaks.
- **A real cockpit.** Chase view over a recognisable volcanic archipelago with the aircraft in frame, lit analog gauges for altitude, speed and heading, an attitude ball, compass tape, throttle/fuel/hull/integrity bars, wind readout, storm timer, minimap and a next-ring guide arrow. Keyboard (arrows/WASD + Shift/Ctrl), mouse drag steering, M for the campaign map, R to restart. WebAudio engine hum, ring chimes and island fanfares are synthesized in code — no audio files.

## Content

| | Count |
|---|---|
| Islands | 24 — Pulau Arus to Pulau Sambung, 5 volcanic, each with its own coastline, peak and runway |
| Bridge spans | 23 in 8 segment types (Cahaya, Karang, Jangkar, Ombak, Api Kecil, Terumbu, Angin, Fajar) |
| Anchor rings | 96 (4 per span, 5 on every 6th long span) |
| Storm fronts | 12 drifting fronts with rain curtains and lightning |
| Ferry routes | 36 (23 span crossings + 13 shortcuts), each sailing when both ends are lit |
| Medals | 60 (23 fast-span, 23 clean-span, 12 storm-runner, 2 campaign) |

All content is generated from seeded data tables (`game/src/data-archipelago.js`), so the numbers above are the game's real counts — the bundled autotest (39 checks, `node autotest.mjs`) verifies them, flies the full campaign to a win with a staging pilot, and checks fuel, storms, integrity, save/restore and the lose conditions. Screenshots are staged from real flights the game's own rules produced (`?shot=flight|map|storm|win`).

## Run it

```
node serve.ts        # serves game/ on http://localhost:8080
node autotest.mjs    # 39/39 checks
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # writes out/dossier.json
```

Static files only, no build step, no network requests, no libraries — canvas 2D pseudo-3D projection in `game/src/render.js`, flight model in `game/src/world.js`.
