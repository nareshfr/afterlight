# Phase 4B · Shared flight

A room of friends starts in sight of one another in Midnight. Fly the urban spine, break away through the salvage yard and find one another on the map. The challenge here is staying in formation and navigating the same city. Solo flight, typing, ambient flight and checkpoint games keep their existing entry points. No competitive rules, player contact or public directory.

[Start and deploy](../../docs/multiplayer.md) · [Lobby](lobby.jpg) · [Chase](formation.jpg) · [Canopy](cockpit.jpg) · [409 km/h crossing](crossing.jpg) · [Salvage map](map.jpg) · [Four pilots](four.jpg) · [Altitude on chart](roster.jpg)

## What ran

- Four separate Chrome processes with fresh profiles, WebGL 2 via Metal, 1100 × 660 CSS pixels at device scale 2, auto render scale, 30 FPS cap. The test drove real form buttons and keyboard inputs using Chrome DevTools Protocol, with a requestAnimationFrame wrapper and GPU timer queries. This let us inspect shared frames in several windows. The solo scaffold harness cannot coordinate live room members.
- Orion used Medium, Lyra used Low with 42–74 ms of ordered delay each way via a WebSocket test wrapper. Both reversed, engaged forward thrust, crossed multiple 480-unit origin seams and flew north from Midnight through Holographic into Salvage at approximately 410 km/h. C switched from chase to cockpit and back. They split horizontally in Salvage, with different streaming windows. Aster and Nova joined after the first pair reset, using High and Low. The map tracked Aster climbing about 37 m. The two initial pilots steered apart and Orion left. All remaining clients saw the pilot count drop.
- At the Holographic sample the delayed client reported 110 ms round trip. Both clients were within 0.000006 scene units of their own matched authoritative positions before disconnect. No spontaneous corrections during the drive. This measures agreement after acknowledgement, not end-to-end visual delay. At that sample Orion saw Lyra about 29 scene units (15 m) behind Lyra's local reading. Remote delay is visible in tight pursuit.
- Closed Lyra's socket in motion. One resume, no duplicate. A separate test intercepted a single authoritative frame in Aster's browser and displaced its own acknowledgement by four scene units. Two corrections restored agreement. Suppressing all incoming messages subsequently triggered a timeout and successful seat recovery. Local pause stopped input sequences and resume restarted them. No uncaught exceptions or console errors in the final captures.
- Visual inspection caught unsupported texture and sprite classes in the bundled renderer, a poor initial sightline in cockpit view and overlapping radar markers. Switched to depth-tested textured planes, increased longitudinal spacing and separated compact radar arrows. An early delay harness allowed timer callbacks out of order, triggering disconnect. Replaced it with FIFO delay to match the ordered transport. Seven [declared views](evidence.json) passed pixel and report checks. All visual assets reuse the game.
- 19 non-network tests passed on the final code. The six room tests passed earlier, including isolation, capacity, origin, input and payload rejection, disconnect, takeover and expiry. The final combined npm test rerun was blocked by the environment's approval service. The final browser and load runs exercised actual sockets separately.

## Measurements

Single 9.4-second northbound W runs after warmup in fresh windows. Prior solo used the local archived 7cb4d90 page. Current pages used localhost. The room spawn is offset 3 indicated metres. The two-client rows include startup formation, reverse and the longer drive across three districts. The CPU column measures the animation callback, excluding socket callbacks. No sustained thermal or WAN test.

| Run | Frames | Frame interval p95 | CPU p95 | GPU p95 |
|---|---:|---:|---:|---:|
| Prior solo | 283 | 33.4 ms | 4.4 ms | 8.25 ms |
| Current solo | 284 | 33.4 ms | 4.6 ms | 8.66 ms |
| Private, one pilot | 284 | 33.4 ms | 4.6 ms | 6.65 ms |
| Pair, Medium | 1,154 | 33.4 ms | 2.8 ms | 6.74 ms |
| Pair, Low with delay | 1,085 | 33.4 ms | 2.6 ms | 5.54 ms |

Both solo runs ended at 108 draws and 88,850 triangles. At spawn, one visible remote added 10 draws and about 60k triangles. Four ships in view reached 133 draws and 288,510 triangles. Three pooled remote models per page bound churn. Revisit mesh detail on slower devices before raising capacity.

[Dedicated server sample](load.json) from node tools/measure-room.cjs over 30 seconds with four loopback clients recorded 19.62 snapshots/s, 51.86 ms p95 spacing, 8.54% of one core, 93.86 MiB finishing RSS, 41.8 kB/s incoming and 1.76 kB/s outgoing JSON per sampled client. These figures exclude HTTP, protocol framing, TLS and retransmission.

## Remaining checks

Try a real pair over separate networks before treating this as competitive flight. Host costs, regional round trip, background throttling, long-session memory, asymmetric loss, spatial motor mix on headphones and multi-room saturation still need testing. Multiplayer browser traversal covered the central northbound route, not every outer corridor. Nameplates can crowd at a shared sightline. A server restart ends in-memory rooms. Pausing is cooperative. Continuous server ticks and match dispute rules are future work. User review pending.
