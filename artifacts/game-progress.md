# Midnight • Flow

## Design brief
Choose the next opening at speed. Leave room to brake or commit to a tighter line, carry speed through the exit, then decide where to use the extra thrust. Seeking a better personal line is optional. A relaxed flight has no deadline. No missions, collectible objects, new artwork or trivia. Phase 3 baseline 5ff4784.

## Loop
Clear a structure at speed to earn a short reserve. Spend it on an exit with Shift, or save it while setting up a change of altitude or heading. Changing the line before the next clean pass extends the chain. Collisions cost momentum and interrupt the chain. R restarts from the plaza.

## Encounter plan
From the default northbound start the first span is 141 m ahead. Rise toward its underside, clear the trailing edge, then climb over the next one or bank into a crossing street. Three high spans lead into three low ones. Anticipate the drop or seek a side route. Use the existing radar for heading. Give an unobtrusive cue for the upcoming span and room to read the architecture. Surface real clearance only after clearing a structure.

Acceptance requires a clean route, no passive earnings on the default straight, a usable thrust advantage, replay after impact, same outcomes at different simulation frame rates, and legible feedback in both cameras. Verify the original performance cap and map pause. No external jobs.

## Completed prototype
The loop now also rewards fast banked exits into perpendicular streets. A turn offers an alternative to climbing on the opening approach. Weaving is easiest to discover, while a deliberate tower skim needs the most precision. Guidance anticipates climb inertia and gives a general change-of-level cue for a distant vertical step. It leaves approach selection to the pilot. The existing map, restart and opt-out were checked using keyboard and pointer input. No outstanding asset jobs. Test results, remaining limits and the player-review question are in [final evidence](final-evidence.md).

## Phase 4A • One geography

The connected free-flight prototype replaces the repeated grid in the live exploration path. [World survey](phase4a/final-evidence.md) and [matched gallery](phase4a/index.html) record layout decisions, route comparisons, browser and controller checks, and open questions. The separate Phase 4 Flow baseline is preserved. User review pending.

## Phase 4A.1 • Expanded world and streaming

The [survey](phase4a1/final-evidence.md) and [interactive comparisons](phase4a1/index.html) supersede the earlier dimensions for free flight. The two cities retain their centre and gain diagonal approaches to two crossings per peripheral bank. The outer environment generators now run inside the shared survey. The current 6.48 km diameter is experimental. Gameplay rules remain unchanged.

## Phase 4A.2 · Environmental QA and reverse

[Review and limitations](phase4a2/final-evidence.md) · [Before and after](phase4a2/index.html) · [Timings](phase4a2/timings.json)

## Phase 4B · Private free flight
Acceptance before edits — join via code or invitation, identify the other pilot at Twin Gate and on both maps, fly the arterial route in formation, separate and regroup across stream boundaries. Require server-simulated input, responsive local controls, bounded remote motion through jitter, safe reconnect, isolated rooms and unchanged offline modes. Compare real Chrome sessions against solo. No player contact or match rules. Baseline experimental/signal-qa 7cb4d90.

Phase 4B implemented. Four independent browsers joined, two flew the arterial route and the late pair tested altitude, radar, failure recovery and leave. [Verification and remaining checks](phase4b/final-evidence.md). No external deployment or human WAN session. Next verification is a second-device flight.

## Shared flight visibility
Find, pursue, lose sight behind a block and reacquire a friend without moving the camera automatically. Compare original 4B frames against adaptive cues in both views. Keep surveyed geometry, server physics and vehicle scale unchanged. Check relative elevation, blind sectors, drift at speed, bright displays, close formation and radar separation.

[Visibility run](visibility/report.md) completed with paired browser captures, cover check and formation retest.

## Phase 5 · Signal Run
Promise — read the city, steal a transmission in flight and turn pursuit into escape. Every few seconds decide whether to follow, gain height or cut across. Short matches rotate stations and roles, highest deliveries wins. Recoveries cost possession, never a life. Rematch or practise with the same friends.
Contract — fly through the broadcast, use buildings to break a sustained E lock, then cross the receiver to bank a point. A transfer reverses pressure without resetting momentum.
Encounter plan — start abreast at Twin Gate, race north along a known clear axis, reveal a distant receiver, then alternate junctions at changing heights across both cities. Preserve both cameras, flight dynamics and room prediction. No new world assets, accounts, progression or team rules. Verify with independent clients and a delayed socket.

Signal Run integrated. The server owns match transitions, sight, locks and delivery. Checked eight station clearances and a four-lane simulation, followed by Chrome duels. Corrected a legacy receiver class collision caught in cockpit screenshots. [QA record](signal/report.md). Pending human balance testing on a real network.

## 6A · Pursuit handling
Acceptance for the human feedback pass. Retain the city, Signal Run objectives and shared fixed-step controller. Target 250–280 km/h sustained, better turn entry and shorter stops, exact hover from climb or reverse, no camera steering inputs and no stuck interception. Verify control replay, one northbound formation and contested transfer under delay. Inspect chase, canopy, orbit, map and return to chase. Check frame intervals and corrections against Phase 5. Human comfort and competitive balance remain separate review gates.

6A verification complete locally. The first rearward look returned too abruptly, so the final pass capped return velocity. Added the pause bindings, verified both mouse buttons together, retained match timing. [37 checks and paired browser results](handling/report.md). Human comfort and balance review pending.

## 6B · Competitive modes

**Brief.** Friends choose their reason to chase. Keep the 6A inputs, handling, cameras, shared map and audiovisual cues. Players should see why an escape, a shortcut or an early steal mattered. Delivery remains the control. Rush pays for new progress, pursuit and turning a steal into transport. Dead Air turns time in motion into score. Free Flight has no match state on screen. No progression or world reconstruction.

**Loop.** Race to a visible broadcast, then choose whether to follow, intercept ahead or break sight. Risk a tighter turn for progress or spend time evading. Lost possession immediately reverses the roles. Read the standings and change tactics before the buzzer. Rematch or change rules in the same room. Scoring, sight checks, seat limits, host succession and voting are server decisions.

**Encounter plan.** Start abreast as before with a short varied opener. Choose surveyed volumes and varied receiver legs at the 264 km/h cruise speed. Prefer nearby rendezvous after scores and resets. Keep carrier signal fixes distinct from live positions. Verify six-district coverage, passive and repeated scoring resistance, room transitions, a real pair of browsers in each mode and zero 6A controller changes. Prior build remains in the working tree with its existing uncommitted work.

**Phase 6B verification.** Three 90 s automated competitive duels in independent Chrome profiles followed by Free Flight, reconnect and return to practice. The same pilot won 2–1, 56–38 and 49–5 respectively. The follow-up tested idle release, the chart, rematch, disconnection and parking in place. 53 Node checks passed. See [the report](modes/report.md) for experimental values, screenshots, timings and unresolved human questions. No human approval or external release.
