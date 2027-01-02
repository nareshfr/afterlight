# Afterlight — Signal Run
## Game and world design • v1.3

**Direction** is the agreed design for this version. **Prototype** marks proposed rules to make the first match playable. **Experimental** marks untested tuning, dimensions and layout choices. **Later** means outside the first multiplayer test. This document describes intended behaviour. Check the repository for implementation status.

**Implemented · Phase 5.** [Private rooms](multiplayer.md) offer shared practice and Signal Run. Section 5 describes the playable rules. Section 6 records the original hypotheses for comparison. Tuning remains experimental. See the [playtest report](../artifacts/signal/report.md).

**Implemented · Phase 6A.** [Handling verification](../artifacts/handling/report.md) covers the revised shared controller. Normal level flight reaches about 264 km/h with the default assist. The earlier 400 km/h references describe historical tests. That pass retained the Phase 5 scoring and stations.

**Implemented · Phase 6B.** Private rooms now offer three competitive rule sets and unscored Free Flight. [Playtest and tuning](../artifacts/modes/report.md).

## 1. The game

Independent pilots carry transmissions through a failing communications network. Race to acquire a broadcast, evade rivals and fly it through a receiver. If another pilot gets there first, anticipate their route and intercept them. Whoever carries the signal can change in seconds. Whoever knows the city should be able to catch a faster pilot.

The central skill is reading three-dimensional space at speed. A pilot should be able to point out a landmark to a friend, predict where an opponent will emerge and decide whether to follow, climb or cut across. Leave room for quiet shared exploration between matches. Keep the existing radio, local broadcasts, rain, cinematic distant chase and clear first-person view. Keep legacy typing and trivia separate from Signal Run.

## 2. One connected world — direction

Use the supplied sketch as the geographic reference. North is up. The perimeter is roughly circular. Its outline can follow the terrain. Never force the vehicle onto a circular path.

~~~text
                          NORTH
                    Salvage Wastes
                .------/     \------.
             .-'                     '-.
            /       HOLOGRAPHIC         \
           /       open flight area      \
 Whiteout >      shared city crossings    < Reclaimed
           \        open flight area     /
            \          MIDNIGHT         /
             '-.                     .-'
                '------\     /------'
                         Amber
                         SOUTH
~~~

Holographic occupies the northern urban core and Midnight the southern core. Together they form most of the freely explorable airspace. Give them a broad shared edge with several crossings at different heights. A player can fly directly from one city into the other and turn back at any time. Districts change with physical position. Keep previews or test entry points if useful.

The four shaded regions are traversable perimeter corridors. The hatching indicates area only. Each corridor should take a pilot somewhere useful. Preserve space around the wedges for the city to extend toward the rim.

**Experimental connection plan.** Give each corridor distinct mouths opening onto different city approaches. West and east can bypass the central crossings. North and south can loop between opposite flanks of their adjoining city. This interprets the sketch without requiring a continuous outer motorway. Adjust the mouths after timing both directions.

| Position | District | Flight experience and example geometry |
|---|---|---|
| North | Salvage Wastes | A freight bypass between Holographic's flanks. Cut behind a suspended hull or cross the exposed salvage basin above it. |
| East | Reclaimed | A canal route between the cities. Use spillways, broken aqueducts, overgrown concrete and a low passage behind spray. Preserve visibility at the exit. |
| South | Amber | A sweeping route between Midnight's flanks. Use eroded stone ribs and partially buried viaducts to alternate open speed with brief cover. |
| West | Whiteout | A mountain crossing between the cities. Split a high saddle from a low glacial cut beneath the fortress bridge. |
| North centre | Holographic | Broad commercial avenues, projection plazas and backstage service routes. MIRA and PELAGIA identify different approaches from a distance. |
| South centre | Midnight | Rain, massive civic and industrial architecture, interchanges, open basins and layered routes through heavy infrastructure. |

Corridors can narrow, split and rejoin. Keep them bidirectional and allow overtaking, retreat and re-entry. Give a pilot approaching a choke point a visible decision before committing. Avoid an unavoidable single-file tunnel or a dead end at the boundary. Blend adjacent districts using terrain, skyline, materials, light, weather and spatial audio. Crossing a seam should preserve momentum, camera, position and an ongoing pursuit.

**Phase 4A.1 traversal prototype.** The [expanded survey](../artifacts/phase4a1/final-evidence.md) tests a 6.48 km diameter. The four mouths start 1.40 km from the city crossing. Each has a transverse route at 1.70 km and another at 2.76 km. In Phase 4A.1 the original Twin Gate to MIRA approach took roughly 25 seconds from rest. The [comparison gallery](../artifacts/phase4a1/index.html) shows the new footprint and matched flights. These are free-flight test dimensions. Signal Run player counts, pickup locations and pursuit balance remain open.

## 3. Rebuild Midnight around routes

The supplied overview shows evenly spaced footprints across nearly the whole map. The flight screenshot shows similar rooflines repeating through the rain. Changing individual tower heights or adding small random offsets would leave the same flight pattern.

**Lay out the empty space first.** Sketch the main openings, landmarks, crossings, height changes and interception lines before filling parcels. Use deliberate local order. A planned residential block can have a grid, a freight yard can follow a diagonal rail line and the waterfront can bend around a basin. Their junctions create memorable turns. Reserve long views across open space between compressed sections.

**Example neighbourhoods, experimental.** Reuse good existing structures and names. These are examples of spatial differences, not a mandatory asset list.

| Place | Recognizable silhouette | Decision in flight |
|---|---|---|
| Twin Gate | Paired tapered towers straddling a raised crossbeam | Go above for a clear view or through the opening to break visual contact. |
| Flood basin | Broad dark water, low pump houses and a curved retaining wall | Cross the exposed centre or follow the sheltered edge. |
| Midnight Interchange | Stacked railway decks converging on a station hall | Dive between decks or take a diagonal cut to the far exit. |
| Works quarter | Long low sheds, cooling stacks, pipe spans and a dry dock | Use an offset service passage or stay high to see the next junction. |
| Civic terrace | Stepped slabs and a huge recessed courtyard | Descend behind the terrace and emerge on a different heading. |

Vary block area, spacing, orientation, height clusters and roof outlines together. Include connected complexes, cantilevers, courtyards, setbacks, occasional isolated towers and intentional gaps. Put fine details where pilots pass close. Keep the city's graphite, rain, cool shadows and sparse warm lights. Holographic should have its own street pattern and landmarks even when viewed without colour.

Use stable authored landmarks and routes with seeded variation for infill. Buildings, openings and gameplay-relevant objects must remain in the same place after revisits, reloads, camera changes and different chunk load orders. Change objective combinations between rounds while players learn the geography.

## 4. Design for a chase

**Example play.** A carrier leaves Twin Gate for a receiver near MIRA. A pursuer sees them descend into the interchange. Following under the deck keeps the carrier visible but requires a sharp exit turn. Cutting across the basin loses visual contact and offers an earlier arrival at the junction. The carrier can anticipate the ambush and peel east into Reclaimed. Either pilot can win through a better read.

For major deliveries, provide a direct exposed line, a covered alternative and a chance to cut across. Let routes reconnect at different elevations. Large structures should interrupt sightlines long enough for a meaningful escape. Make primary routes legible from both cameras in district weather. Keep critical holes, corners and bridge clearances consistent with collision geometry.

Give high flight a purpose for scouting and repositioning. Put stations at varied heights and shelter some approaches beneath infrastructure. Time an above-roof shortcut against low and middle routes before adding special altitude penalties. Preserve unrestricted exploration inside the world boundary.

**Scale is experimental.** Measure actual world displacement, turning radius, braking distance and climb rate in the current build. At a true 400 km/h a vehicle travels about 111 m every second. A turn revealed 100 m ahead leaves less than a second to react. Use measured approach times to place cues. Test a typical contested leg around 20–40 seconds of clean flight, then adjust for the real handling. This is a pacing hypothesis, not a fixed map radius.

Define stable world-space candidates for spawns, pickups, receivers and recovery. Check clearance, approach direction, exits and travel time. Avoid a permanent best spawn, receivers with only one defensible entrance and objectives hidden in decorative geometry. For small rooms, choose nearby connected objectives so pilots encounter each other quickly. The rest of the world stays accessible.

## 5. Private room modes · Phase 6B

The host chooses **Signal Run**, **Signal Rush**, **Dead Air** or **Free Flight**, 2–4 seats, and a 90 s, 3 min or 5 min match. Default is 3 min with four seats. Fly while waiting. In competitive modes every connected pilot must click **Ready**. The 3.5 s countdown rotates starting lanes near Twin Gate. Host **Setup** works before play and on results. Applying changes cancels votes and resets the competition for everyone. Guests can read **Rules** before readying.

**Shared contest.** Fly through blue from any direction. The authority compares swept entry times every 50 ms. Exact ties use roster order. The carrier has an amber marker. Hold **right mouse or F** within 110 m, facing the carrier with a clear line from the vehicle for 1.65 s. The horizontal half-angle is about 40° with more vertical allowance. Loss of aim or sight pauses the lock for up to 320 ms. Releasing cancels it. Steals swap roles immediately and grant 2.5 s of protection. Cover interrupts locks even when the map shows an old position. Beyond 650 m a radio fix arrives every four seconds. Dead Air also refreshes that fix behind cover. Hidden carriers transmit no velocity.

**Signal Run.** Most deliveries wins. Enter the green receiver with the signal to score one. Delivery beats a simultaneous lock. In both receiver modes a steal refreshes the 50 s carry clock. A recovery, disconnect, 1.8 s without inputs or expiry restores the broadcast away from its receiver. Light scrapes preserve possession.

**Signal Rush.** Highest combined score wins. One leg lasts until the next delivery, including drops and reacquisitions.

| Action | Points | Condition |
| --- | ---: | --- |
| Transport | +1 | Each 75 m of personal new progress per leg. Only reductions of the shared best 3D distance to the receiver surface count. |
| Pursuit | +2 | Face a visible carrier within 180 m for 1.25 s with both moving horizontally at 90+ km/h. Lost contact drains pursuit twice as fast. Once per pilot per leg. |
| Converted steal | +4 | Advance the shared best by another 100 m in the stolen possession. Once per pilot per leg. |
| Delivery | +2 to +10 | 2 + floor(8 × min(1, personal progress / 300 m)). |

Stealing beside the receiver pays only the minimum delivery bonus for a pilot with zero prior progress. Transfers and restoration positions cannot earn metres. Detours keep earned points but require overtaking the previous best to earn more. Read the point breakdown at results.

**Dead Air.** No receiver. Most whole seconds on air wins. Fractions carry across possessions. Hold at least 90 km/h horizontally, at or below 140 m indicated altitude and inside the dashed 3 km radius. Cover at least 40 m net over a rolling 3 s. The server checks distance as well as velocity. Five inactive seconds cost possession, with active flight clearing inactivity twice as quickly. A continuous 25 s hold relocates the signal. A steal starts a new hold. The competition boundary never blocks flight.

**Free Flight.** No votes, match clock, signal or scoring. The host can enable a competitive mode in Setup.

**Results and continuity.** Tied leaders get 45 s of overtime. The next unique lead wins, otherwise the match ends in a draw. A last tied leader wins if other participants remain. New pilots can fly but wait for the next competition. With fewer than two contestants the room returns to practice. Seats remain reserved for 30 s after a dropped connection. Host duty passes to the first remaining online pilot. The next match needs all online votes. Anyone can return the room to practice from results.

**Experimental placement and tuning.** The server uses 77 surveyed volumes across six districts, seven launch approaches, a recent-history penalty and seeded choices among comparable candidates. It favors rendezvous near two pilots and receiver legs of 720–1,610 m center to center. Distance estimates are straight-line. Choose your own path through the buildings. See [stations](../signal-sites.cjs), [selection](../signal-distribution.cjs), [scoring and thresholds](../signal-scoring.cjs) and [match lifecycle](../signal-run.cjs). All numbers remain provisional. The world, movement and Flow rewards are shared.

### Flight controls · Phase 6A

Solo connected flight, shared practice and Signal Run use the same bindings. Accelerate with W or ↑. Brake with S or ↓ and hold to reverse. Turn with A/D or ←/→. E climbs and Q descends. Space takes priority over thrust and altitude, stops motion and leaves the pilot free to turn in place. Release thrust keys before releasing Space to stay parked. Shift spends Flow earned from precise flying in Midnight.

C switches between chase and first person. Left drag looks around and release recentres. Scroll over the world to adjust chase distance. Vehicle heading determines interception aim even when looking behind. M opens the north-up chart. N toggles radar. Radar defaults to north up, with heading up available in Settings. The room clock runs while menus are open.

## 6. Original experimental tuning register · historical comparison

All values in this table are **experimental**. Keep them configurable. They are starting points for playtests, not verified balance or performance limits.

| Parameter | First trial | What to observe |
|---|---|---|
| Room size | 2 pilots, then 4. Explore 6–8 later | How long a trailing pilot spends outside the action |
| Match | 5 minutes, one active signal, one point per delivery | Comebacks, dead time and desire for a rematch |
| Lock distance | 80 m maximum, 35 m as a close-range reference | Can a pursuer maintain contact at full speed? |
| Lock timing | 2.5 s sustained, 0.4 s obstruction grace | Can a deliberate dive break contact? Does latency decide transfers? |
| Transfer protection | 3 s | Immediate steal-backs versus uncatchable final approaches |
| Player contact | Start with vehicles passing through each other | Test soft contact separately if blocking would improve play |
| Boost | Shift for a short burst, recharge via clean close passes | Can skill close a gap without farming one obstacle? |
| Interaction | Originally E, superseded by right mouse or F | Can players steer, climb and intercept together? Allow remapping. |
| Carrier balance | Start with identical base speed and handling | If pursuit stalls, trial reduced carrier boost reserve or drafting separately |
| Visibility | Carrier marker while visible, last known position behind cover, receiver always marked | Can rivals predict a route while carriers can still deceive them? |

Phase 6A supersedes the original altitude and interception bindings. See the flight controls in Section 5.

**Later experiments.** Test partial transport credit only if camping dominates. Consider team handoffs, electronic countermeasures, coverage limits, unusual transmissions, public matchmaking and cosmetics after the duel works. Keep any new mechanic isolated enough to compare it against the baseline. No permanent competitive vehicle upgrades.

## 7. World implementation and acceptance

Build on the existing Three.js systems. Keep the chunk grid internal if useful. Let routes and structures cross chunk boundaries. Use one world description for rendering, collision, navigation, landmarks and future multiplayer queries. Update the existing radar and expanded map to show actual footprints, traversable gaps, landmarks, links and altitude relationships. Keep the existing HUD style. Ensure cosmetic holograms, spray and fog do not silently behave like solid buildings.

**Evidence required for the map pass**

- Capture comparable before/after overhead views plus low, middle and skyline views. Confirm that negative space and silhouettes make places recognizable even without labels.
- Fly directly between the cities and traverse each corridor in both directions. Reverse midway, revisit after unloading and approach seams at maximum speed. Check for position jumps, disappearing terrain, abrupt weather changes and invisible collisions.
- Fly the same pickup-to-receiver journey using a rooftop route, a covered route and a pursuer's cutoff. Record times, where visibility breaks and where paths rejoin. Revise any route that dominates every test. Use manual test markers if match logic does not exist.
- Check first-person and distant chase visibility, recovery locations, full map accuracy and stable layout after reload. Compare matching seeds under different approach orders.
- Compare frame times, draw calls and memory before and after on the same device, viewport, settings and route. Repeat the loop to catch retained chunks. Preserve existing frame caps and quality settings. Never load all districts at full detail simultaneously.
- Report what was actually tested, what remains unverified and the quickest way to reach the revised locations.

**Human playtest after networking.** Ask two friends to swap roles on the same leg. Can each describe a shortcut, explain why contact broke and identify a better move for the next attempt? Watch for long empty flights, camping, effortless rooftop wins and rapid ownership loops. Change one variable at a time. Expand beyond duels only after the pursuit is enjoyable from both sides.
