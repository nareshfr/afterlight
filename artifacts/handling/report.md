# Phase 6A · Pursuit flight

[Room setup](../../docs/multiplayer.md) · [Rules and bindings](../../docs/game.md#flight-controls--phase-6a) · [Final captures](final/evidence.json)

## Flight and camera

The previous top speed left little room to read a turn. The camera moved with heading even as the vehicle's velocity was still catching up. The new tune spools thrust faster at launch, tapers earlier and tightens direction changes. Grip brings the velocity around after the nose. Bank rises to 32° at speed and settles more quickly. The chase boom trails yaw and lateral slip, with a small view shift toward the inside of the turn. The cockpit stays aligned with the nose by default. The existing field-of-view ramp and propulsion now respond over the lower speed range.

Design references included [traction and steering](https://kidscancode.org/godot_recipes/4.x/2d/car_steering/index.html), [Cinemachine heading and recentering](https://docs.unity3d.com/Packages/com.unity.cinemachine@2.8/manual/CinemachineBodyOrbitalTransposer.html) and [spring arm collision](https://docs.godotengine.org/en/stable/tutorials/3d/spring_arm.html). The game still uses its own 240 Hz simulation and local camera. A fast return from a rear check felt too abrupt in the first pass. The final version caps the initial angular return speed at 4.8 rad/s, then eases toward centre. Orbit uses the existing swept-world proxies for a padded ray test after zoom and rotation. Tight spaces can compress the boom and temporarily hide the hull. Very thin decorative surfaces and extreme corner views still need inspection.

Use H in solo exploration for motor, braking, boost ceiling, yaw, grip, lift, bank and lens settings. F2 in rooms offers local camera and marker tuning. Default chase distance is 31 scene units with a 14–55 range before dynamic pullback and obstruction. Room physics use fixed server defaults. Deploy the server and clients together with protocol v2. Local mouse look never enters the authoritative input stream.

## Measured handling

Straight from rest, 50 ms commands, same opening lane, level, default assistance, no burst. Distances use two world units per indicated metre.

| Measurement | Phase 5 | Phase 6A |
|---|---:|---:|
| 1 s | 32 km/h | 43 km/h |
| 3 s | 147 km/h | 150 km/h |
| 6 s | 290 km/h | 236 km/h |
| 12 s | 395 km/h | 263 km/h |
| S after 12 s | 3.35 s / 186 m | 2.10 s / 78 m |
| Space after 12 s | Climb | 1.30 s / 49 m |
| Heading change in first second of full right turn after 12 s | 44° | 51° |

Level cruise settled near 264 km/h. The rooftop run reached 278 km/h including vertical velocity. A 1.5 s earned burst reached 347 km/h in simulation. The 180° turn measured about 76 m radius above the roofs. The connected-world replay took 34.64–34.67 s along the central route at 30/60/120 Hz, 40.2–41.2 s via three side routes, with no impacts. At cruise a 110 m approach lasts 1.50 s, slightly less than the 1.65 s lock. Following or cutting ahead still matters. With initial acquisition around 6 s and delivery at 34 s, the 50 s charge has room for evasion. Kept timing, protection, stations and scoring unchanged.

## Verification

Two local headless Chrome processes, separate profiles, scripted hardware input events via CDP, 1100 × 660, WebGL Metal, 30 fps cap. Lyra's socket had ordered 42–74 ms delays each way. No pose or match-state injection. In practice they [boosted through an underpass](final/boost.jpg) about 13 m apart, [banked](final/bank.jpg), reset, [climbed together](final/formation.jpg), [hovered](final/hover.jpg), [reversed](final/reverse.jpg), turned and descended. A [164° chase check](final/orbit.jpg) eased to [under half a degree](final/return.jpg). Tested [cockpit look](final/canopy.jpg), [chart](final/map.jpg) and [pause controls](final/controls.jpg). The north-up chart kept east to the right as the pilots turned east.

In Signal Run, Orion acquired. Lyra started a [keyboard lock](final/lock.jpg), released F to cancel, then held right mouse while dragging the view and [stole the signal](final/steal.jpg). They crossed into [Holographic](final/approach.jpg), Lyra [scored](final/score.jpg) and both [stopped](final/brake.jpg). No correction or browser error across 2,250 acknowledged predictions. Maximum position difference below 0.00001 scene units. This measures prediction at the acknowledged tick, not the delay in seeing another pilot.

| Observer | Frames | Frame median / p95 | JS median / p95 | GPU median / p95 |
|---|---:|---:|---:|---:|
| [Phase 5 Medium](../signal/report.md) | 5,778 | 33.3 / 33.4 ms | 1.2 / 2.1 ms | 3.79 / 8.63 ms |
| [Orion Medium](final/Orion-stats.json) | 1,862 | 33.3 / 33.4 ms | 1.2 / 2.0 ms | 3.60 / 7.34 ms |
| [Lyra Low](final/Lyra-stats.json) | 1,822 | 33.3 / 33.4 ms | 1.7 / 5.1 ms | 3.22 / 7.74 ms |

Three intervals over 50.2 ms on each client including menus and captures. Routes and durations differ. These measurements support similar frame pacing at the cap, with no claim of increased hardware throughput. A separate solo browser verified overlapping W/↑ release, ↓ reverse, ← while braking, both zoom limits, C and the stored heading-up preference. npm test passed 37 checks including camera wall clearance, controlled reverse, hover with conflicting inputs, a real boosted bridge pass, route and collision replays, protocol rejection and Signal Run. Director manifest confirmed 17 final captures.

Human review remains open. Swap carrier and pursuer, try a low escape and a tight reversal, check rear-view return comfort on a trackpad, and compare brake precision at 30 and 60 fps. This pass tested the opening contest through delivery, not another full round or four humans on a live WAN. No changes to competitive incentives, geography, or legacy typing and relay controls.
