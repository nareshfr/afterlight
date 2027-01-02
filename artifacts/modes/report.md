# Phase 6B · Reasons to chase

[Play locally](../../docs/multiplayer.md) · [Rules and tuning](../../docs/game.md#5-private-room-modes--phase-6b) · [Room creation](lobby.jpg) · [Host setup](setup.jpg)

## Design

Signal Run is the delivery control. Signal Rush gives a closing pilot an immediate reason to engage while reserving most of the reward for actually moving the signal. The same stretch can only pay once. A steal can deny delivery, but the pilot who transported the signal keeps that progress. Dead Air removes the destination. Stay low, slip behind buildings and keep moving. A new broadcast periodically brings the pilots together. Free Flight keeps the room available without starting a competition.

The reference points were [Oddball's time in possession](https://support.halowaypoint.com/hc/en-us/articles/6882880281364-Halo-Infinite-Weapon-Equipment-and-Vehicle-Inventory), [Heatseeker's frequent changes in direction](https://www.rocketleague.com/news/heatseeker-mode-launches-april-16?lang=en) and [research on player autonomy and competence](https://selfdeterminationtheory.org/SDT/documents/2006_RyanRigbyPrzybylski_MandE.pdf). Their influence here is an explicit reason to reverse roles, independent route selection and visible evidence of what earned points.

The server selects objectives, checks swept volume entry and line of sight, advances clocks and determines the winner. A room revision invalidates old votes and pending settings. One shared controller handles launch, recovery, transfers, overtime and rematch. The mode-specific ledger handles points. Protocol 3 requires a refreshed client and a restarted Node server. No migrations or additional dependencies.

## Two-browser comparison

Two independent headless Google Chrome profiles on this Mac ran the actual clients and WebSocket server. Keyboard and mouse automation drove real movement, with no injected scores or positions. Orion used medium chase. Lyra used low first person with an ordered artificial delay of 42–74 ms each way. Both ran at 1100 × 660 CSS pixels and 2× device scale. The test server used a fixed draw seed of 1 to compare opening routes. The ordinary server draws a fresh seed and rotates openers on rematch.

| 90 s game | Orion vs Lyra | Pickups | Intercepts | Deliveries | Time without a carrier |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Run](run-lock.jpg) | 1–2 | 3 | 3 | 3 | ~32.6 s |
| [Rush](rush-lock.jpg) | 38–56 | 3 | 3 | 3 | ~31.8 s |
| [Dead Air](dead-carry.jpg) | 5–49 | 3 | 2 | 0 | ~34.7 s |

Time without a carrier includes the opening race and every active scramble. Opening took about 13 s. The next acquisitions took 5.7–11.6 s after a delivery or relocation. Each objective was available immediately. These measurements come from [sampled client observations](flights.json). Each row records seconds left, last event, target, the two scores and status strings, then each pilot's east, depth, altitude in half metres, speed in m/s and impact count. The same room switched from Run to Rush to Dead Air to [Free Flight](free.jpg), reconnected one client and returned to Run practice with zero scores.

**Rush had the clearest reversal.** Orion fell behind 1–28, led 35–30 with 24.8 s left, then lost the final possession to Lyra. Lyra's three pursuits, two converted steals, two deliveries and transport paid 6 + 8 + 20 + 22. Orion earned 4 + 4 + 10 + 20. In a separate rules test a steal beside the receiver yielded just two delivery points. Looping back, dropping the signal and repeatedly trading it could not repay approach distance.

**Dead Air needs the closest human scrutiny.** Lyra converted two steals into long unchallenged runs. The scripts favored different speeds and did not anticipate turns like human pilots. Two 25 s forced relocations gave Orion another opening each time. Test equal skill pairs, especially whether breaking sight, the 140 m ceiling and the 4 s stale fix give enough chances to re-engage. Compare 90 s with 3 min before tuning the timer. Do not infer rematch preference from this sample.

## Performance and corrections

| Client | Rendered frames | Frame interval p50 / p95 | JS tick p50 / p95 | GPU p50 / p95 | Corrections |
| --- | ---: | ---: | ---: | ---: | ---: |
| Medium | 8,813 | 33.3 / 33.4 ms | 1.5 / 2.5 ms | 4.37 / 6.17 ms | 0 |
| Low, simulated delay | 8,745 | 33.3 / 33.4 ms | 2.0 / 5.7 ms | 4.24 / 5.87 ms | 6 |

Measured by wrapping the render tick with performance timestamps and WebGL timer queries, including practice and results, at the 30 fps cap. About 10.1 MB received and 0.66 MB sent per client by application text counters. The delayed client's final ping was 133 ms, maximum prediction difference 2.92 m. Both main clients reported zero page or console errors. This is a local observation, with no WAN or four-human load claim.

[Initial results](dead-results.jpg) revealed a rounded time of 50.0 alongside 49 whole points. Fractional seconds now truncate at tenths. The initial return to practice resumed pre-buzzer speed, causing a collision. Results now park contestants in place. A follow-up [map check](dead-map.jpg) exposed a local variable masking the contact painter. Renaming it restored live contacts and last-fix bearings. Dead Air now excludes volumes crossing its scoring radius. Rush's conversion feedback lasts 1.4 s and the results separate four point sources.

A separate two-browser check used a test-only 32 s clock to exercise [braking to hover](idle.jpg), [loss after inactivity](relocated.jpg), [passive opposition](passive-results.jpg), a [rematch](rematch.jpg) and dropped socket. The short override is absent from the public selector. Switching away from that custom duration required reselecting a valid duration in the harness. The standard 90 s run switched modes without intervention.

## Coverage

The Node suite checks all 77 station spheres against the collision broad phase and terrain, including a clear horizontal approach in both directions. Seven openings support direct approaches from each of four lanes. A seeded selection experiment with 200 rounds of six legs, two pilots 75 m apart at each receiver and seed 97132, visited all six districts. Across 1,200 legs, median center distance was 1,219 m and median distance from receiver to next pickup was 563 m. This samples geography, not pathfinding through individual structures.

Run `npm test` from the project directory. Remaining work for human testing includes three and four pilot tactics, coordinated farming, split attention while flying, off-axis accessibility in the outer districts and real network loss. No live deployment or human match is represented here.

## Final recheck

[Converted steal](bonus.jpg) · [Points by category](breakdown.jpg) · [Same location, parked](parked.jpg) · [Main captures](evidence.json) · [Follow-up captures](recheck.json)

The follow-up verified the four point sources in a 27–1 Rush result, a clean mode switch with both pilots stationary, a passive carrier drop, a rematch and a reconnect. The first eight follow-up states are from two short test rooms. The expanded map now renders the carrier fix and dashed scoring radius with no browser exceptions. A separate four-socket smoke test of the ordinary server returned Gate underpass to all four pilots. Both evidence manifests passed, covering 19 screenshots. All 53 automated tests passed. The 90 s comparison preceded the presentation and parking fixes. The final exclusion of out-of-bounds Dead Air pickups was tested with the server suite, including every catalog location as a starting position.
