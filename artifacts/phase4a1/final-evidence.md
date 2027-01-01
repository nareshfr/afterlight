# Afterlight · Phase 4A.1 world survey

[Launch](../../afterlight.html?mode=explore) · [Compare the original and expanded views](index.html) · [Full chart](map.jpg) · [Original chart](before-map.jpg) · [Controller runs](routes.log) · [Measurement data](timings.json)

## How far to fly

The experimental diameter is **6.48 indicated km**, up from 4.80. Two scene units still equal one indicated metre. The radius of 6,480 scene units leaves the origin at depth 12,000. A straight crossing at the observed 410 km/h takes about 57 seconds at speed. From rest the outer test starts take about a minute to reach the opposite soft boundary. The radius adds 35% to travel distance and about 82% to plan area. This is a traversal choice. Whether this much space works with two or four human pilots is still open.

The urban divide stays at north 0. The four mouths begin 1.40 km out, with 1.22 km between their sides at entry. Each flares outward at 0.34 per side. The inner crossing stays at 1.70 km and a new one runs at 2.76 km on each axis. Oblique routes through the outer city connect the ends of the crossings. The reserve widths on the main routes were checked against the vehicle at normal starting height. The outer skyline recedes into the existing atmospheric edge.

| Start | What to try |
| --- | --- |
| [Midnight](../../afterlight.html?mode=explore&site=midnight) | Compare the central run from Twin Gate with the western basin and eastern cut. The upper flyover and lower crossing still meet at the same plazas. |
| [Holographic](../../afterlight.html?mode=explore&site=holographic) | Approach MIRA, then use the commercial crescents to turn out toward the new outer galleries and lower service roofs. |
| [Salvage](../../afterlight.html?mode=explore&site=salvage) | Fly through Breaker dock to Dry berth. The original salvage height sampler, heavy equipment, scrap kit and metal shader sit alongside the conveyors. The carrier is moored in a fixed cradle for consistent collision. |
| [Reclaimed](../../afterlight.html?mode=explore&site=reclaimed) | Cross the inner aqueduct, then turn east into the canal. Four original flood sections join the terraced gardens, Twin falls and the outer regulator. |
| [Whiteout](../../afterlight.html?mode=explore&site=whiteout) | Head west for Ice relay, the suspension viaduct, station, barrage and intake. The high saddle and lower cut lead to different city approaches. |
| [Amber](../../afterlight.html?mode=explore&site=amber) | Look through the broken vault, then double back past the processional heads toward the Archive. Seven adapted calls to the original ruin generator share one dune surface. |

For long runs, hold W from [the south](../../afterlight.html?mode=explore&site=south) or [the west](../../afterlight.html?mode=explore&site=west). C changes perspective. M opens the chart. These are free-flight starting coordinates with existing controls. The legacy route, district browser previews and separate game modes remain available.

## Implementation

- [Atlas](../../afterlight-atlas.js) owns world coordinates. [Metropolis](../../afterlight-metropolis.js) keeps the old centre, with additional streets and stepped outer bands. [Estuaries](../../afterlight-estuaries.js) and [highlands](../../afterlight-perimeter.js) adapt linear assets to radial placements. Travel direction, frame rate and the order of visiting banks do not select geometry.
- [Relief](../../afterlight-relief.js) joins the snow and sand surfaces to the common foundation with a world-aligned lattice. Render meshes and swept contact prisms read the same triangle vertices. Terrain sampling and collision spacing stay fixed at all quality levels. The [chart](../../afterlight-nav.js) indexes the new structural footprints incrementally and completes the survey on first overview if needed.
- [Streaming](../../afterlight-grid.js) retains the predictive 9 × 9 slot window and floating render origin. A bank can be described during idle time or synchronously on approach. Slot stamps pick up newly described content in resident cells. The full plan for seed 658 has 581 populated cells, 23,592 block placements and 9,343 chart footprints. Only the local window owns active render batches.
- [Scene preparation](../../afterlight.js) grows per-kind instance buffers on demand, releases superseded buffers and resolves detailed collision frames only when a cell enters the contact neighbourhood. Pooled freight and terrain stay bounded by resident slots. Small foliage and debris use quality-dependent distances.
- The previous startup calculated the same 256² erosion texture on each visit. [The bake tool](../../tools/bake-relief.cjs) preserves its exact four channels using the original generator, adding about 352 KiB of offline JavaScript. Run `node tools/bake-relief.cjs` after changing the erosion function. The suite checks byte equality. [Artwork](../../afterlight-installations.js) now starts decoding when placed. Off-route portraits no longer gate flight or force a new scene draw per load. A newly requested image can resolve after the first frame.
- The scheduling decisions follow [web.dev on splitting long tasks](https://web.dev/articles/optimize-long-tasks), [MDN on parallel shader compilation](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices) and [Three.js renderer preparation](https://threejs.org/docs/pages/WebGLRenderer). Where parallel compilation is supported, prepare a representative instanced mesh for newly encountered terrain, water, foliage, carvings or freight during idle time. Other devices keep normal first-use compilation. No extra rendering camera or continuous background generation.

## Verification

`node --test tests/*.cjs` passed 16 test files. [World tests](../../tests/test-signal-world.cjs) compare generation orders, alternate seeds and neighbouring relief edges. Both axes and eight cross routes passed in both directions without a hit. A separate upper-setting run reached 486 km/h. A reversal and return after unloading, bridge underside impact and terrain descent and recovery passed. The straight urban line took 25.10 / 25.08 / 25.08 seconds at 30 / 60 / 120 Hz. The western, eastern and diagonal alternatives took 28.77 / 29.30 / 29.17 seconds. Those timings leave a meaningful difference between the exposed centre and paths with more cover.

## Browser profile

Local Chrome on macOS, headless Metal, file URLs, 1280 × 720 drawing buffer, Medium, 30 FPS cap for free flight, seed 658. No network transfer or user music included in the timings. The baseline is the archived 4A tree at `66b6811`. Measurements use the same keyboard input and start sites. The paired images use the same poses, with live weather and elapsed time varying slightly.

### Launch and preview

Times in ms from navigation. “Render” is the mark just before the main scene render call. “Tick” is entry to the first animation callback, a responsiveness proxy rather than a GPU-present fence. First and repeat are consecutive visits. The comparison loaded 4A first, then 4A.1 in the same browser. Shader and OS caches can favour the second build.

| Visit | Render 4A | Render 4A.1 | Tick 4A | Tick 4A.1 |
| --- | ---:| ---:| ---:| ---:|
| Free flight | 213 | 104 | 313 | 181 |
| Free flight repeat | 167 | 90 | 239 | 156 |
| Amber | 98 | 61 | 174 | 124 |
| Whiteout | 98 | 51 | 180 | 136 |
| Holographic | 128 | 77 | 210 | 162 |
| Reclaimed | 114 | 74 | 203 | 157 |
| Salvage | 148 | 121 | 256 | 221 |
| Midnight | 96 | 64 | 157 | 138 |
| Six preview median | | | 191.4 | 147.4 |

### Local HTTP delivery

A separate alternating test ran 4A.1, 4A, 4A, 4A.1 in four fresh headless Chrome profiles using Python loopback servers. First Midnight free-flight tick took 254.2, 327.2, 317.9 and 252.5 ms respectively. Mean first callback fell from 322.6 to 253.4 ms. Initial measured resource transfer grew from 6.12 to 6.50 MB, largely the offline erosion data. A separate cold run with other Chrome tests active took 1,398 ms even though the last script arrived by 84 ms. A further concurrent attempt had no first-tick sample. Disk cache, browser scheduling and driver compilation can all affect this result. The comparison is local, with no claim about remote connections. The gallery controls and normal launch link were also exercised without the benchmark callback.

### Matched flight runs

Frame p50 / p95, CPU callback p95 and GPU timer query p95 in ms, using advancing frames. Peak cell time includes the slot build, excluding later lazy proxy resolution, GPU upload and shader work. Max CPU includes slow streaming frames. Buffer figures are Chrome backing storage sampled after forced GC, in MiB, excluding dedicated GPU memory. Draw calls and triangles at an individual instant vary with the flight endpoint. See the JSON records for counts and slow frames.

| Route | Version | Frames | Frame | CPU p95 | GPU p95 | Max CPU | Peak cell | Buffers | Impacts |
| --- | --- | ---:| ---:| ---:| ---:| ---:| ---:| ---:| ---:|
| Midnight 7s | 4A | 212 | 33.3 / 33.4 | 4.4 | 6.36 | 12.4 | 1.3 | 44.8 | 0 |
| Midnight 7s | 4A.1 | 211 | 33.3 / 33.4 | 4.5 | 6.37 | 8.0 | 1.3 | 22.1 | 0 |
| Amber 37s | 4A | 1110 | 33.3 / 33.4 | 4.5 | 7.25 | 24.1 | 1.0 | 45.1 | 0 |
| Amber 37s | 4A.1 | 1111 | 33.3 / 33.4 | 4.9 | 7.23 | 26.3 | 9.8 | 38.7 | 0 |
| Whiteout 11s | 4A | 330 | 33.3 / 49.9 | 9.7 | 5.82 | 13.3 | 0.8 | 46.6 | 0 |
| Whiteout 11s | 4A.1 | 330 | 33.3 / 49.9 | 9.8 | 6.46 | 15.7 | 1.3 | 23.8 | 0 |
| Reclaimed 11s | 4A | 330 | 33.3 / 33.5 | 4.3 | 8.79 | 6.1 | 6.0 | 45.7 | 0 |
| Reclaimed 11s | 4A.1 | 330 | 33.3 / 49.9 | 4.2 | 10.6 | 6.0 | 7.0 | 25.5 | 0 |
| South 61s | 4A.1 | 1830 | 33.3 / 33.4 | 4.6 | 7.2 | 24.4 | 9.7 | 39.5 | 0 |
| West 61s | 4A.1 | 1830 | 33.3 / 33.4 | 8.5 | 8.58 | 19.6 | 8.1 | 39.7 | 0 |

### Matched stationary captures

| District | 4A draws | 4A.1 draws | 4A triangles | 4A.1 triangles |
| --- | ---:| ---:| ---:| ---:|
| [Midnight](midnight.jpg) · [prior](before-midnight.jpg) | 96 | 93 | 104,636 | 102,976 |
| [Amber](amber.jpg) · [prior](before-amber.jpg) | 105 | 91 | 109,162 | 102,964 |
| [Whiteout](whiteout.jpg) · [prior](before-whiteout.jpg) | 131 | 146 | 74,096 | 89,324 |
| [Reclaimed](reclaimed.jpg) · [prior](before-reclaimed.jpg) | 145 | 167 | 277,700 | 314,076 |
| [Salvage](salvage.jpg) · [prior](before-salvage.jpg) | 126 | 177 | 125,024 | 156,252 |
| [Holographic](holographic.jpg) · [prior](before-holographic.jpg) | 121 | 128 | 54,036 | 56,078 |


### Motion and loading observations

The two 61-second uninterrupted W runs crossed Amber → Midnight → Holographic → Salvage in chase and Whiteout → the shared Holographic divide → Reclaimed in first person. Each built 315 cells counting replacements, retained 81 live slots and recorded 1,830 advancing samples, zero contacts and no frame interval above 50.2 ms. The 37-second matched line reaches Salvage through both cities. A separate set of shorter HTTP smoke checks switched camera, opened and closed the chart, accelerated in all six districts on Low and High, and logged zero page or console errors.

The first integrated pass twice recorded a 126.7 ms CPU callback near the northern approach, once at depth 13,820 with the last cell build below 1 ms. After adding early material preparation the same line peaked at 26.3 ms. This is consistent with a first-use stall. It does not isolate a specific driver operation. The largest cell build still went from 1.0 to 9.8 ms on this route. The larger salvage kit and denser foliage have a measurable cost.

Shorter cross routes showed uneven pacing. Reclaimed reached 49.9 ms frame p95, up from 33.5 ms. Its GPU p95 increased from 8.79 to 10.60 ms. A previous iteration on the same line had 33.4 ms frame p95. Whiteout recorded 49.9 ms in both builds. Neither is a guarantee of locked 30 FPS. CPU and GPU samples overlap. The repeated 33.3 and 49.9 ms intervals reflect the presentation schedule as well as rendering work.

[Approach to the carrier](berth.jpg) · [Spillway](spillway.jpg) · [Station](station.jpg) · [Ruins](ruins.jpg) · [South start](south.jpg) · [West start](west.jpg)

### Visual review and limitations

Internal scale 0–3. Art direction 2.5, vehicle 2.5, architectural obstacles 2.5, world 2.5, materials 2, lighting 2.5, motion 2, chart and HUD 2.5, performance evidence 2. Rewards and interactables were outside this phase. The original spans and civic silhouettes still read from the approach. The new long views improve scale, though snow at speed can mask the low cut.

- The linear installations were selected and repositioned. The full endless route is still separate. The radial highlands use a continuous collidable grid and separate ridge forms in place of the original camera-relative mountain surface. Small leaves, fittings and loose scrap are decorative. Carved profiles, the freighter and slopes have approximate contact envelopes. The chart shows structural slices, not every terrain ripple.
- Preparing the map immediately can finish outstanding CPU descriptors synchronously. The game still loads embedded scripts upfront. Decoded assets and reusable buffers settle at a high-water mark as new kits are visited. Peak resident GPU memory and long-duration laptop temperature were not measured.
- No networking, match rules or gameplay rewards changed. These results cover local flight and deterministic geography, with multiplayer route balance and user approval still open.
