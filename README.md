# PlayGround

<!-- omgithub:readme:start -->
## 🚀 Build, play, and remix with OMGithub

**Created using [OMGithub.com](https://go.ondev.store/).**

[![OMGithub](https://img.shields.io/badge/OMGithub-Open%20project-orange?style=for-the-badge)](https://go.ondev.store/gmaealt/PlayGround)
[![GitHub](https://img.shields.io/badge/GitHub-Source-181717?logo=github&style=for-the-badge)](https://github.com/gmaealt/PlayGround)

- 🎮 [Open the project](https://go.ondev.store/gmaealt/PlayGround).
- ✨ [Remix this project](https://go.ondev.store/gmaealt/PlayGround?remix=1).
- 💻 [Explore the source](https://github.com/gmaealt/PlayGround).
- 🛠️ [Check build runs](https://github.com/gmaealt/PlayGround/actions).
- 🐛 [Report an issue](https://github.com/gmaealt/PlayGround/issues).
- 👤 [Explore the creator's projects](https://go.ondev.store/gmaealt).
- 🌍 [Create with OMGithub](https://go.ondev.store/).
<!-- omgithub:readme:end -->

## VICE VI — Leonida

An original, fully procedural GTA-style open-world browser game built with Three.js and Vite. No external art, audio, or network assets are used — the city, vehicles, characters, textures, sky, ocean and radio soundtrack are all generated at runtime.

### Play

```bash
npm install
npm run dev      # http://localhost:3000
npm run build    # static production build in dist/
npm run preview  # serve the production build
```

Open the page, press **PLAY NOW**, and the game drops you into a sunset drive down Vice Beach.

### Features

- Procedural coastal city with Art Deco towers, hotels, palms, neon signs, beach, ocean and a day/night cycle.
- Arcade driving with boost, handbrake drifts, tire smoke, skid marks, collisions and a third-person chase camera.
- On-foot exploration with jumping, aiming, shooting, reloading and enter/exiting vehicles.
- Drive-by shooting from behind the wheel with auto-aim for pursuing police and nearby targets.
- Alternating mission types: timed Courier Run deliveries and multi-checkpoint Checkpoint Rush time trials.
- Ambient traffic, pedestrians, police pursuit, wanted stars, health/armor, BUSTED/WASTED respawns.
- Radar mission markers, pickup/delivery and checkpoint stages, timers and cash rewards.
- Three procedural radio stations (synthwave, urbano, dark synth), engine audio, sirens, rain, thunder and SFX via WebAudio.
- HUD with circular radar, speedometer, wanted stars, clock, district, radio info and toasts.
- Desktop keyboard/mouse controls and mobile touch controls (virtual stick, gas/brake/fire/enter/radio, drag-to-look).
- Low-power mode that activates automatically on software renderers, plus URL tuning flags.

### Controls

| Input | Action |
| --- | --- |
| `W A S D` / arrows | Drive / move |
| `Shift` | Sprint / boost |
| `Space` | Jump / handbrake |
| `F` | Enter / exit vehicle |
| Mouse | Look / aim |
| Left mouse button | Fire (on foot or drive-by from a vehicle) |
| `R` | Next radio station |
| `T` | Shift time of day |
| `G` | Toggle storm weather |
| `M` | Mute / unmute |
| `Esc` | Pause / resume |

On touch devices use the virtual stick, the GAS / BRAKE / FIRE / ENTER / RADIO buttons, and drag on the scene to look around.

### Low-power / debug URL flags

Append any of these to the game URL:

`fast`, `nopost`, `nobloom`, `noenv`, `noshadow`, `noshadowupdate`, `notraffic`, `nopeds`, `nocar`, `nocity`, `lowwater`, `nowater`, `nosky`, `pr=<ratio>`

Example: `/?fast=1&nobloom&noenv&nopost&pr=0.75`

`window.__game` exposes live systems (renderer, scene, car, player, police, missions, audio, state) for debugging, and `window.__freeze = true` pauses rendering for inspection/screenshots.

> VICE VI — Leonida is an original fan-inspired project. It is not affiliated with or endorsed by Rockstar Games, and contains no GTA assets or trademarks.
