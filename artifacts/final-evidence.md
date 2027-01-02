# Midnight • Flow playtest

[Launch free flight](http://127.0.0.1:8773/afterlight.html?mode=explore&phase=4) · [Rules and tuning](../WORLD_PROGRESS.md#phase-4--flow-in-midnight-free-flight) · [Design brief](game-progress.md)

## Why reward movement with movement?

The next opening asks a question. Spend the extra thrust now and risk missing the turn, or brake earlier and use it to accelerate out? A pilot can also ignore the openings and explore. Autonomy and legible evidence of improving skill guided the optional reserve and local best, drawing on [Przybylski, Rigby and Ryan's motivational model](https://selfdeterminationtheory.org/SDT/documents/2010_PrzybylskiRigbyRyan_ROGP.pdf). The immediate clearance readout and different entry difficulties draw on [GameFlow's focus on challenge and feedback](https://ojs.aut.ac.nz/journal-of-creative-technologies/article/download/16/14/). [Harvey Elliott's discussion of racing risks](https://www.gamerstemple.com/previews/xbox/1166/1/burnout-3-takedown-harvey-elliott-on-burnout-3) informed the choice to put the payoff behind a clean exit. Here the architecture sets the challenge and the player chooses when to use the extra speed.

## Iterations and findings

- Straight flight alone earned nothing in 26 seconds. On the first prototype the next bridge hint immediately replaced the previous result. A short second line now shows the exit gap for 1.35 seconds. The guidance anticipates the distance needed to arrest a climb. A large step between groups of bridges gets a setup cue when the nearer target is beyond reach.
- On an early test the same dive at 7.33 seconds cleared the second bridge with Surge but struck it at ordinary speed. Delaying descent to 7.93 s allowed a clean comparison. This is why the reliable reference point for a dive is the trailing edge of the previous deck.
- The first route still favoured the northbound avenue. A banked street turn now pays for an exit at a more manageable speed. In the live browser a clean right turn earned 1.9 s at 208 km/h. There is no credit for pivoting in place or turning high above the towers.
- Keyboard play through Chrome DevTools on seed 658 recorded an underpass at 10.3 m, an overpass at 7.2 m, a short Surge and a dive into first-person for a third pass at 7.8 m. The chain reached three with five seconds in reserve. No collisions, console errors or page exceptions in this run. Opening M froze the timer and reserve, closing it restored progression. R reset the run with the best link retained. The pause settings switch cleared Flow and hid the cue on resume.
- The remaining subjective question is whether the pilot prefers the ten-second link window on unfamiliar side streets. Human review is pending. No device heat, audio listening or touch control conclusions follow from the test.

## Rendered evidence

| Active play | Viewport | Draw calls | Triangles | Geometries / textures |
| --- | --- | ---: | ---: | ---: |
| [First exit](phase4/pass.jpg) | 1280 × 720 | 173 | 170604 | 18 / 8 |
| [Surge](phase4/surge.jpg) | 1280 × 720 | 172 | 171656 | 18 / 8 |
| [Third link in first person](phase4/cockpit.jpg) | 1280 × 720 | 195 | 126216 | 19 / 9 |
| [Banked exit](phase4/corner.jpg) | 1280 × 720 | 156 | 166538 | 19 / 9 |
| [Compact approach](phase4/compact.jpg) | 390 × 844 emulated | 93 | 137774 | 19 / 9 |

The [capture manifest](evidence.json) covers five unpaused Chrome screenshots with adjacent JSON telemetry sampled just before capture. Screenshot pixel checks used 128 × 80 thumbnails of the composited frame and four-bit RGB bins (entropy 4.16–4.57 bits). The manifest checker confirmed all five. These are real-input captures, with no debug state injection or new art. Compact is a layout check with keyboard input.

## Timing

Alternating Chrome Metal runs, seed 658, Medium, 1280 × 720, DPR 2, Auto, radar, distant chase, 30 fps, W for 6.2 s after reset. Each row shows p50 / p95 in ms. CPU measures the tick callback and GPU uses WebGL timer queries.

| Build | Frames | Interval | CPU | GPU |
| --- | ---: | ---: | ---: | ---: |
| Phase 3 | 186 | 33.3 / 33.4 | 1.9 / 3.6 | 6.82 / 9.91 |
| Phase 4 | 186 | 33.3 / 33.4 | 1.6 / 4.9 | 5.58 / 8.96 |
| Phase 4 | 187 | 33.3 / 33.4 | 2.3 / 3.8 | 5.78 / 9.28 |
| Phase 3 | 186 | 33.3 / 33.4 | 2.1 / 3.9 | 6.48 / 8.67 |

All ended at 171 calls, 174920 triangles, 18 geometries, eight textures and 90 builds. End depth varied by 6.21 scene units with real-time input sampling. CPU p95 reached 4.9 ms in one new run. No change in capped frame pacing was observed. This short straight route isolates ordinary flight overhead. It does not benchmark a long boosted session.

## Checks

`node --test tests/*.cjs` passed all 15 files. [The real-grid replay](../tests/test-midnight-grid.cjs) checks 30/60/120 Hz inputs against the 240 Hz controller, both reward routes, disabled equivalence, empty-trigger protection, brake priority, reserve expiry behaviour, scrape loss, direct impact and a close pass followed by severe contact. Surge changed travel by 105.0 indicated metres over ten seconds. Release speed was 130.12 vs 88.50 m/s. The trip meter uses the game's two scene units per indicated metre.

Focused visual review on the skill's 0–3 scale, limited to changed surfaces. Reward readability went from absent to 2 with clearance and charge feedback. Motion feedback went from 2 to 2 with existing vehicle and lens response. HUD fit went from 2 to 2 with a clear centre in both views and compact layout. Performance evidence remained 3 with an alternating baseline. The art, car, obstacles, world, materials and lighting were held fixed. No wider graphics reassessment or asset work.

## Phase 4A update

The original results above describe the earlier grid. See the [connected-world survey](phase4a/final-evidence.md) and [comparison gallery](phase4a/index.html) for the current exploration build.

## Phase 4A.1

[World report and limitations](phase4a1/final-evidence.md) · [Compare views](phase4a1/index.html) · [Route checks](phase4a1/routes.log) · [Browser data](phase4a1/timings.json)

## Phase 4A.2 · Environmental QA and reverse

[Review and limitations](phase4a2/final-evidence.md) · [Before and after](phase4a2/index.html) · [Timings](phase4a2/timings.json)

## Phase 4B · Private rooms

[Browser captures, corrections, load measurements and limitations](phase4b/final-evidence.md) · [Hosting and local setup](../docs/multiplayer.md)

## Signal Run · Phase 5

[Match playtests, performance and limitations](signal/report.md) · [20 captures](signal/evidence.json)

## Phase 6A · Handling and camera
[Flight tests, screenshots and measurements](handling/report.md) · [Current controls](../docs/game.md#flight-controls--phase-6a)

## Phase 6B · Private room modes

[Comparison and verification](modes/report.md) · [Main manifest](modes/evidence.json) · [Follow-up](modes/recheck.json). Two Chrome clients, three competitive matches, Free Flight and targeted reruns. The launch, chart, results and mode changes were checked in actual browser renders. Human balance review remains open.
