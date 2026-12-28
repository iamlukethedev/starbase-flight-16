# Starbase Simulator · Flight 16

[Play the deployed game](https://starbase-flight16-3d.vercel.app)

An independent 3D interpretation of the December 21–22, 2026 Starship mission. This is a guided piloting game. The first stage flies out and returns to Tower 2, then control transfers to the upper stage for orbital flight, satellite deployment, reentry, flip and catch.

## Play

**Launch broadcast** is the default. It replays the mission as a live webcast: ten minutes 20 seconds, cut closely after the public coverage, with more of the crowd and of Starship's return, and with the same camera positions, telemetry graphics, clock and radio callouts timed to match. You take the controls for both catches. Chapters along the timeline jump to any part. The scenes, graphics, sound and voices are made for this project; no footage or audio from the coverage is included. The spectators in the split screen are generic figures and portray nobody: twelve avatars from the [Microsoft Rocketbox library](https://github.com/microsoft/Microsoft-Rocketbox) (MIT), dressed and recoloured, fill the hall, and simpler hand-made figures sit in the control room. They watch the launch, cheer both catches as they happen, and are heard: hundreds of generated voices, mixed by `tools/make-crowd.py`. In free flight the caught booster waits in the second tower's arms while Starship comes home.

**Free flight**, Booster catch and Ship catch are the original game. A free flight takes 3 minutes 27 seconds at 1×. The displayed mission clock advances faster than simulation time on long coasts. The rate control cycles through 1×, 2×, 4× and 0.5×.

- Steer with WASD, the arrow keys or the touch joystick. A and D move the marker left and right. W and S move it up and down.
- Adjust thrust with Shift and Ctrl, + and −, or the on-screen thrust buttons. On approach, watch distance to the arms and vertical speed. Release trim before the pins reach the arms. Sustained extra thrust can make you miss the window. Reducing thrust can cause a hard landing.
- Center the marker on approach. A catch requires the pins to descend to the raised supports inside the green circle: within 0.8 m of center at 2.2 m/s or slower, with at most 2.4° of tilt. The orange arrow on the dial shows where the wind pushes, and gusts change on every try. Steer early with short taps. If you miss, the vehicle falls and explodes, and you can retry the approach from the result screen.
- Settings has three landings. Pilot, the default, leaves the steering to you. Assisted corrects drift automatically and allows 2 m. Expert has stronger gusts and allows 0.5 m at 1.9 m/s. All of them guide the gravity turn, engine sequence and orbital route. The arms close based on the distance to the pins.
- Drag the view and scroll or pinch to zoom. Double-click to reset. Press C to cycle between tracking, side, low angle and onboard cameras. Space or Escape pauses the game. Sound is on from the first tap; M mutes it. F toggles fullscreen where available.

## Run and verify

Use Node.js 22.12+ and a WebGL 2 browser with hardware acceleration.

```sh
npm ci
npm run dev -- --host 127.0.0.1
```

Open http://127.0.0.1:5193. Run `npm test` for the mission and controls tests. Run `npm run build` to produce the static site in dist. The Vercel configuration uses Vite.

The broadcast lives in `src/broadcast.js` (shot list and timing), `src/shots.js` (measured camera and vehicle positions) and `src/director.js` (cameras). `src/finish.js` holds each shot's exposure and colour, the `*view.js` files paint what single shots show, and `src/later.js` prepares coming shots in idle moments.

The optional review scripts use Google Chrome through Playwright with the development server running on port 5193.

- `node play-v3.mjs` plays the menu, controls, both catches, a deliberate miss and a retry at desktop and touch sizes.
- `node play-live.mjs` plays the broadcast on desktop and touch and checks that its sound is audible, mutes and pauses.
- `S=folder node cast.mjs name 1280x720 17 125 435` renders single moments of the broadcast, by second, into `folder/f`.
- `node loop-v3.mjs` runs a whole mission in real time and reports frame rate and the worst hitch.
- `node motion-v3.mjs` records consecutive frames around critical events.
- `node film-v3.mjs` renders the highlight film to `review/v3/Flight-16-v3.mp4` with FFmpeg. Add `--test` with `S` set to a scratch folder for six frames of each shot.

The older `play.mjs`, `loop.mjs`, `motion.mjs`, `preview.mjs`, `comparison-v2.mjs`, `reel.mjs` and `reel-audio.mjs` belong to the previous version and write into `review`.

Three generated files are kept in `public` and only need rebuilding if their inputs change: `tools/make-billow.mjs` (3D noise for steam and cloud), `tools/make-site.mjs` (ground photograph and site map) and `tools/make-shore.mjs` (waterline traced from the satellite map).

`tools/make-radio.mjs` rebuilds the radio callouts in `public/radio`. They are synthetic voices, generated offline with Kokoro-82M (Apache-2.0); the file's header has the exact command.

## Rendering and scope

Three.js draws instanced structures and moving stages. One scattering model lights everything: a small sky table is computed each frame for the current altitude and sun, and the sky, sea, land haze, reflections and orbital limb all read from it. Launch is lit for mid-afternoon on December 21 and the ship catch for early afternoon on December 22. Launch steam, catch steam and fair-weather cumulus are ray-marched volumes with self-shadowing. The final image uses 4× multisampling on desktop, temporal accumulation, bloom and a filmic curve. Touch devices use fewer steps, less grass, smaller maps and no multisampling.

During launch and the last 13 seconds of booster approach and 12 seconds of ship approach, the game integrates local forces in metres, seconds and kilograms. The model includes propellant use, variable gravity, drag, crosswind, angular inertia, throttle response and limited gimbal travel. A controller commands thrust along a reference approach, and the player can change the outcome. The two-second grace period prevents long hovers. Precision disables lateral position hold on return. The game interpolates the time-compressed ascent, staging and orbital path between events. This is a game model with tuned masses and aerodynamic coefficients, without full flight telemetry or engineering validation.

Altitudes, speeds, lighting, engine transitions and arm motion are approximations. Near Starbase the terrain uses USGS 3DEP elevations and local aerial imagery. An 81.92 km square of Copernicus Sentinel-2 imagery extends the coastline. The elevation tapers outside the local area, and orbital Earth uses a separate curved-surface shader. Surf follows the traced waterline. Shadows, reflections and velocity history are real-time approximations. The camera and primary vehicle have motion reprojection, while the moving arms, particles and satellites do not have separate velocity buffers.

## References

- [SpaceX mission notes and event timeline](https://www.spacex.com/launches/starship-flight-16/)
- [Flight 16 broadcast](https://x.com/i/broadcasts/2YRrVkRznZoApm) sampled around ignition, separation, both returns and the orbital phase
- [Pad 2 and vehicle photographs](https://www.space.com/space-exploration/launches-spacecraft/spacex-stacks-starship-megarocket-ahead-of-flight-16-double-catch-mission-photos)
- [Texture sources, modifications and licenses](public/credits.txt)

No affiliation with or endorsement by SpaceX.
