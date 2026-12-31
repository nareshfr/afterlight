# Afterlight radio

Use **Music** from the title screen or during flight to choose Radio, Cinematic score, or Music off. The score is the default. The music volume is independent of effects. Settings still provides master, vehicle, environment, and interface levels.

Radio can follow the district or stay on a selected station. Automatic tuning waits for the district to settle before crossfading. Music softens during checkpoint challenges and pause. The decks pause when the tab is hidden.

## Local recordings needed

The local library now has 13 connected recordings across the three stations. Titles identify the remaining files to supply and do not serve as search or download instructions.

| Station | Local recordings to supply |
| --- | --- |
| After Hours | Resonance, both versions · Memory Reboot |
| Ghost Frequencies | U Weren’t Here I Really Missed You |
| Blue Hour | This Is What Winter Feels Like |

Place the actual files in a local folder under the project, such as `assets/radio-local/`. Set the corresponding `src` entries in [afterlight-radio-library.js](afterlight-radio-library.js) to paths relative to `afterlight.html`. Leave missing tracks at `null`. A track can specify an optional `gain` from 0–1 to balance different masters. The default trim is 0.64.

Automatic tuning uses After Hours for Midnight and the Salvage Wastes, Ghost Frequencies for Holographic and Amber, and Blue Hour for Reclaimed and Whiteout. The manifest can change these assignments or add stations.

The game accepts local files within the project or files served from its own origin. Use a local web server for browsers that restrict the volume of file URLs. Opening the page on a local server also routes the radio through the shared Web Audio master and compressor. Radio crossfades use track time and do not require BPM or beat markers.
