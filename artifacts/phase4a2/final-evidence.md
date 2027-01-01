# Afterlight · Phase 4A.2 environmental QA

[Play free flight](../../afterlight.html?mode=explore) · [Compare 12 views](index.html) · [Timing samples](timings.json) · [Controller tests](tests.log) · [Capture records](evidence.json)

The acceptance targets were a readable second layer of buildings at altitude, a continuous skyline on rotation and at the water limit, legible lower approaches at −167 m, genuine dry intervals, and a reversible stop without a camera flip or a second collision system. The 6.48 km survey, streaming pool, flight scale and district entrances are unchanged. This pass targets connected free flight. The older linear modes retain their scripted climates and controls.

## Flight checks

- Hold **S** to brake. After 0.18 seconds at a horizontal stop, it engages reverse. Release to coast to a stop or press **W** to brake and pull forward. A/D still turn the nose. The craft banks into the change of travel direction. Lift works independently. The 18 m/s horizontal limit is 64.8 km/h. The existing speed readout also includes vertical motion.
- The original 240 Hz integrator steers momentum toward the tail in reverse. Reverse power is capped at 11 m/s² with a progressive falloff. Release drag is 9 m/s² even with cruise assist. The normal swept hull, sliding, camera-arm compression and recovery still apply. Reverse cannot spend Flow. The rear jets idle and the lift nozzles vector forward. The chase meter shows R and the cockpit shows REVERSE.
- In live Chrome, W then S produced 17.93 m/s in chase. Switching to cockpit while holding S continued backward from depth 9504 to 9420 without a heading change. W returned to 13.05 m/s forward after 1.8 seconds. Reset, map and pause/resume worked. Backing into the Twin Gate support in simulation registered one impact in eight seconds of held input and W pulled clear.
- All 16 Node suites passed. The connected survey includes 20 unobstructed traversals in both directions, a perimeter turn and return, a bridge strike from below, terrain contact and ascent, and a tuned 486 km/h traversal. Reverse and return were compared at 24, 30, 60, 120 and 144 Hz. Adjacent relief tiles share vertex elevations and normals.

## What changed on screen

- **Atmosphere.** The old sky sampled an oblique plane that compressed into streaks when seen edge-on. The new connected sky blends three projections weighted by ray direction. Local mist banks remain, with less optical depth in the near and middle distance. The floor, ceiling and rim haze multiplier now tops out at 1.14 instead of 3.3. Whiteout finishes its sky blend by the connected 1,800-unit horizon instead of the linear route’s 8,550. Shadow and industrial beam ranges now respect travel in any direction.
- **Weather.** One seeded, pausable front at the vehicle drives rain, glass, wet surface rings, snow flurries and the corresponding audio gains. Spray at a waterfall remains independent. Whiteout keeps light residual frost, Amber stays dry, and the salvage yard gets weaker showers. For 600 one-second samples at the Midnight start, 331 were dry and 167 were above half rain intensity. The same seed and flight clock replay the same front. In browser tests, seed 658 had Midnight rain at 78–79 s and dry glass at 121 s. Whiteout had snow at entry and none at 45 s. Audio levels were checked through the control path and automated tests, without a listening comparison.
- **Lower levels.** A dedicated world-space service surface replaces the generic roof shader on the deck. It includes staggered repairs, worn markings, drains and puddles. Larger city cores have solid stepped bases and lit shutter bays. The same records supply the collision and navigation systems. Empty bank triangles no longer overlap the apron. Cross-cell normals use neighbouring height samples.
- **Distance and boundaries.** Large solid pipe and drum batches retain their silhouettes to the horizon. Fine detail retains the preset cutoffs. Three extra rows of water continue past the north and east boundaries without extending the playable area. At water level the radar now excludes the submerged bed while preserving protruding obstructions. [Observed](water-old.jpg) · [Corrected](water-new.jpg).
- **Technique references.** The [GPU Gems terrain chapter](https://developer.nvidia.com/gpugems/gpugems3/part-i-geometry/chapter-1-generating-complex-procedural-terrains-using-gpu) informed the three projection weights. [The Book of Shaders](https://thebookofshaders.com/13/) informed the varying spatial scales. [GLSL fwidth](https://docs.gl/el3/fwidth) informed the filtering of distant deck markings.

## Matched measurements

Chrome headless, Metal, 1280 × 720 drawing buffer, device scale 2, Medium, 30 FPS cap, seed 658. One run per route and revision. CPU is the JS tick duration, GPU is the WebGL elapsed query. They overlap. Frame intervals use advancing animation timestamps. These are local observations. A single cached or uncached load should not be used to infer a startup or laptop thermal trend.

| Held W | CPU p95 ms, before → after | GPU p95 ms, before → after | Frame p95 ms, before → after |
| --- | --- | --- | --- |
| Midnight chase, 9 s | 3.8 → 3.8 | 6.25 → 6.06 | 33.4 → 33.4 |
| Whiteout cockpit, 11 s | 8.5 → 8.2 | 6.00 → 5.62 | 33.4 → 49.9 |
| Amber → Midnight → Holographic → Salvage, chase, 37 s | 4.3 → 4.3 | 6.78 → 7.38 | 33.4 → 33.4 |
| Reclaimed chase, 11 s | 3.9 → 4.4 | 10.32 → 9.21 | 49.9 → 33.4 |

The longer matched run delivered 1,110 advancing frames on each build. Peak tick decreased from 25.5 to 20.3 ms, while peak single-cell build increased from 8.6 to 10.6 ms. Weather differs intentionally. Whiteout delivered 329 versus 330 frames, with some uneven intervals. The additional eastbound live cockpit run went from Whiteout through Holographic to Reclaimed in about 61 s, covering 6.31 indicated km with zero collisions. CPU/GPU p95 were 6.5/8.9 ms. One interval exceeded 50.2 ms including screenshot capture. The peak cell build was 16.5 ms. A higher render rate or thermal improvement is unproven.

Low and High spot checks drove each of three districts for 2.3 s per tier in addition to Medium across all six. High Reclaimed used 238 draws including 54 reflection draws. High Salvage used 291 including 33 reflection draws. The largest sampled tier end frame had 390,712 triangles. No additional render pass or texture was added. The mirrored presets remain costlier. Small fittings still change level of detail in groups and buildings far outside the flyable perimeter remain sparse.

## Evidence and review

The baseline was the local Phase 4A.1 survey at 28ff391. The comparisons use matching positions and headings, with test-only spawn overrides in temporary build copies for the six nonstandard views. The rotation and altitude follow the supplied references. The precise original screenshot coordinates were unknown. Screenshots are live frames, so particles and light phases can differ. The HTTP checks used the actual project files, real key events and the existing debug clock. The custom Chrome harness reads runtime stats and sampled pixels. The manifest validator confirmed 26 nonblank captures with no recorded page or console errors. I reviewed the rendered scenes, including all six districts, both cameras, the lower city, maximum altitude, clear and wet weather, the chart and water limits. The gallery has 12 selectable pairs and supplementary checks. The new captures span 3.23–6.05 bits of quantized colour entropy, with at most 28.3% in a single bin.

| Visual check, 0–3 | Before → after | Evidence |
| --- | --- | --- |
| Direction | 2 → 2 | District colours and silhouettes remain recognizable |
| Vehicle | 2 → 2 | Lift jets indicate reverse while keeping the hull readable |
| Obstacles | 1 → 2 | Crane and far supports separate in the yard |
| Rewards | unchanged | Existing Flow cues only, outside this pass |
| Environment | 1 → 2 | Interchange, bases and reservoir edge |
| Materials | 1 → 2 | Wet slab variation and shutters at −167 m |
| Lighting | 1 → 2 | Upper gardens show layered spires and darker midtones |
| Motion | 1 → 2 | Front transitions and reverse without a camera flip |
| HUD | 2 → 2 | Reverse state and canal radar verified |
| Performance evidence | 2 → 3 | Matched timing queries and three presets |

Repeat with `node --test tests/*.cjs` and `python3 .agents/skills/threejs-game-director/scripts/check_evidence.py . --manifest artifacts/phase4a2/evidence.json`. Serve this directory with `python3 -m http.server 8765 --bind 127.0.0.1`. Open `afterlight.html?mode=explore&debug&seed=658&quality=medium&site=amber` and hold W for the long northbound run. Use `site=west` and C for the eastbound cockpit run. This is a desktop browser pass. No multiplayer synchronization, long thermal soak or mobile certification was attempted.
