# Afterlight · Phase 4A world survey

[Fly the connected world](../../afterlight.html?mode=explore&seed=658) · [Comparison gallery](index.html) · [Expanded map](map.jpg) · [Previous map](before-map.jpg) · [Zoom](zoom.jpg)

Use W/S for power and braking, A/D to turn, Space/Ctrl for height, C for chase or canopy, M for the map, N for radar, R to reset and H to tune. From the title screen, use F2 and select Connected world · Free flight. The gallery links to six starting positions in the same world. The original linear flights retain their separate layouts.

## Survey and navigation

The previous Midnight generator made four tower parcels per 480-unit cell, with a half-cell street lattice and a northbound change of district. Phase 4A keeps the streaming machinery but replaces the layout in free flight. The circle is 4,800 indicated metres across. One indicated metre spans two scene units. X is east. North is negative scene Z minus 12,000. The centre is (0, 0) in survey space. The flight ceiling stays at 310 indicated metres. The last 180 horizontal metres introduce haze and a soft limit on outward travel.

| Region | How to reach it | Route choice |
| --- | --- | --- |
| [Midnight](../../afterlight.html?mode=explore&site=midnight) | Start facing Twin Gate | Stack the train decks, cross the low western pump basin or bank through the eastern terraces |
| [Holographic](../../afterlight.html?mode=explore&site=holographic) | Continue north across the broad divide | Cross the projection court or use the crescent of blades around MIRA. Pelagia marks the western flank |
| [Salvage Wastes](../../afterlight.html?mode=explore&site=salvage) | Continue north past MIRA | Traverse the sorting yard east–west, fly under the suspended hull or go over the conveyors |
| [Reclaimed](../../afterlight.html?mode=explore&site=reclaimed) | Fly east along the divide | Follow the spillways north–south between overgrown supports or turn out over the canal |
| [Whiteout](../../afterlight.html?mode=explore&site=whiteout) | Fly west along the divide | Use the saddle north–south or follow the cut under the research gallery |
| [Amber](../../afterlight.html?mode=explore&site=amber) | Turn south behind the start | Cross between the buried ruins or go through the fractured solar arches |

The four radial corridors each have a transverse crossing at 1,700 indicated metres from centre. Their throats are 1,400 m from centre. There is no orbit constraint. For future layout experiments, useful clear test positions in scene units at Y 52 include the start (0, −2566), the actual crossing (0, 0), the flood basin (−1060, −740), the east junction (1100, 760) and the MIRA approach (0, 2100). These are survey positions only. No match objects or spawn rules were added.

## Design and implementation

[Chen et al., Interactive Procedural Street Modeling](https://www2.cs.uh.edu/~chengu/Publications/streetModeling/street_modeling.html) informed the choice of local directions and exclusion areas for parcels. Here the routes are explicit polylines. Commercial crescents, directional freight compounds, stepped civic blocks and decreasing parcel sizes fill the remaining land. [Circulation](https://book.leveldesignbook.com/process/layout/flow/circulation) and [wayfinding](https://book.leveldesignbook.com/process/blockout/wayfinding) informed the flanking routes and visible crossing landmarks. The [environmental storytelling](https://book.leveldesignbook.com/process/env-art/storytelling) approach informed the interrupted solar rings and dismantling cradle. All structures use local geometry and art.

- [Atlas](../../afterlight-atlas.js), [cities](../../afterlight-metropolis.js) and [perimeter](../../afterlight-perimeter.js) compile one seed into absolute placements. Seed 658 yielded 373 occupied cells, 12,442 placed pieces before cell floors, and 5,618 chart footprints. Stable marks and approaches are authored. Infill uses seeded streams independent of load order. Use the same build and seed across clients. Cross-engine floating point equivalence has not been established.
- [Streaming](../../afterlight-grid.js) retains 81 reusable slots with predictive loading. Each piece has one owner even when it spans cells. Cell extents bound visibility and the collision search. The renderer sizes instance pools from the actual plan, skips empty batches and uploads populated ranges. Active collision proxies are rebuilt from the same matrices. Ground, elevated decks and sloped banks are solid. Projection sheets, foliage, spray and light are permeable. Water has a solid bed just below the surface.
- [Navigation](../../afterlight-nav.js) bins the survey once. The radar and chart use oriented masses, altitude slices for tapered profiles, district edges, live heading and the same landmark coordinates. Existing Flow sensors in Midnight use placed bridges and junctions. The physics integrator and camera tuning are unchanged.
- Weather and lighting blend using distance from the divide and flared throats. Wind, precipitation and source placement work across headings. Rebased local rendering leaves absolute collision and speaker positions intact. Existing art supplies the projections, greenery, architectural surfaces, vehicles and weather. The perimeter reuses selected kits with new compact relief, terrain shading and static infrastructure. High quality enables reflections over the outer canals at low altitude. Medium and Low avoid the extra pass.

## Flight tests

[Controller tests](../../tests/test-signal-world.cjs) · [Measurements](routes.log) · [Browser flight](traversal.log)

Controller runs from rest near Twin Gate to within 17.5 m of the MIRA approach used binary input at 30 Hz and the existing 240 Hz physics. The observer test sampled a fixed position just north of the gate every 0.2 seconds. It measures cumulative obstruction by large oriented bounds, excluding fog. It cannot predict how long a moving rival will lose contact.

| Line | Time | Travel | Screened from fixed observer |
| --- | ---: | ---: | ---: |
| Centre at starting height | 25.10 s | 2,318 m | 0.0 s |
| Climb above Twin Gate and descend | 25.10 s | 2,395 m | 6.4 s |
| West via basin and Pelagia | 28.77 s | 2,735 m | 16.0 s |
| East via terraces | 29.30 s | 2,796 m | 14.8 s |
| Late diagonal to eastern junction | 29.17 s | 2,781 m | 12.8 s |

The centre is fastest and fully exposed from this observation point. The east diagonal only saves about 0.13 s over following the whole eastern leg. A clean rooftop line ties the centre because vertical acceleration is independent. No altitude penalties were added. A late full-speed right-angle turn onto the western branch hit a tower in an exploratory run. Braking before that turn or taking the earlier route is important. From 112 m/s, stopping took 3.4 s and 193 m. The observed half-turn diameter implies a radius of about 132 m at cruise. Climbing reached roughly 231 m altitude in the rooftop comparison.

Both directions passed through each principal axis and all four transverse corridors without contact. A stop and reversal midway through Salvage worked. The north boundary return reached the original approach within 1.1 indicated metres laterally after unloading the first cells. Reset reproduced the collision bounds. A climb into the underside of Twin Gate triggered one direct hit and allowed descent. Direct times were 25.10, 25.08 and 25.08 s at 30, 60 and 120 Hz. With the existing maximum development settings, the northbound controller crossed four regions at up to 486 km/h without a velocity reset.

Chrome ran two continuous northbound passes at up to 410 km/h. The first switched views in flight. Compare [rail hall](hall.jpg), [divide](crossing.jpg), [arcade](arcade.jpg), [MIRA](mira.jpg), [industrial front](front.jpg) and [dock](breaker.jpg). Both passes reached Salvage with zero impacts. Separate starts covered all six regions. Browser checks included M, zoom, reset, camera switching and low and high settings. No console exceptions were recorded. The Node regression run passed all 16 test files. The evidence checker confirmed the 21 screenshot reports.

## Performance

[Baseline](baseline.log) · [Connected](connected.log) · [Six starts](regions.log) · [Preset checks](quality.log)

Local headless Chrome, Metal, 1280 × 720 drawing buffer, Medium, 30 FPS cap, seed 658. Two 6.2-second W runs after reset, same heading, altitude and start. CPU is elapsed time inside the animation callback. GPU uses WebGL elapsed timer queries. Times are p50 / p95 in milliseconds. Draw counts are end samples, not averages.

| Run | Frame | CPU | GPU | Calls | Triangles | JS heap after GC |
| --- | --- | --- | --- | ---: | ---: | ---: |
| Previous 1 | 33.3 / 33.4 | 1.8 / 3.6 | 6.18 / 9.61 | 171 | 174,920 | 16.07 MB |
| Connected 1 | 33.3 / 33.4 | 2.1 / 4.3 | 5.52 / 9.22 | 97 | 103,036 | 16.38 MB |
| Previous 2 | 33.3 / 50.0 | 2.0 / 3.8 | 6.88 / 10.32 | 172 | 175,160 | 16.34 MB |
| Connected 2 | 33.3 / 50.0 | 1.8 / 3.6 | 5.45 / 8.42 | 97 | 103,036 | 16.50 MB |

The matched start dropped from 164 draws and 171,774 triangles to 96 and 104,636 at rest. The two longer northbound runs had frame p95 of 33.4 ms and GPU p95 of 8.65 / 8.23 ms. Geometry and texture counts settled at 24 and 12 on both passes. JS heap after collection was 16.24 then 16.01 MB. Cell build peak on that route was 1.3 ms. Reclaimed was heavier at about 255k triangles in Medium, with a 5.2 ms peak cell build. The High Reclaimed sample used 40 mirror draws. These short tests establish neither sustained thermal performance nor long-session memory behaviour.

## Remaining limits and review

- This is an offline geography prototype. Route balance, sightline fairness and simultaneous human pursuit still need testing. No networking, objectives, interception, scoring or new modes were implemented.
- The compact corridors reinterpret the linear scenes. Whiteout has simplified mountain relief, Salvage a fixed docked hull, and Amber smaller sculpted banks. Sky and surface transitions depend on pilot position. Distant masses can change appearance as the viewer crosses a weather front.
- The chart simplifies fine details and tilted or carved forms. Collision uses conservative proxies on complex silhouettes. Tests cover representative approaches and seams, not every possible low-altitude gap. Audio source placement and regression tests were checked, without a separate listening or mixing pass.
- Desktop Chrome only. No hardware temperature, battery or multiplayer measurements. Human approval pending.
