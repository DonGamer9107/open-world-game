# Aetheris — Open World Explorer

A procedural 3D open-world adventure built with **Three.js + Vite** — zero login, zero external assets, zero CDNs, static-host ready.

## Features
- **720×720 Procedural Island (`src/noise.js`, `src/world.js`):** Deterministic multi-octave FBM heightmap with **6 biomes** (*Deep Ocean*, *Sunlit Coast*, *Emerald Plains*, *Whispering Forest*, *Amber Canyon*, *Granite Highlands*, *Alpine Peaks*).
- **Living World & Landmarks:** Animated rippling ocean, instanced pine/oak forests, boulders, wildflowers, ancient stone arches, drifting stylized clouds, starfield, and **Haven Outpost** (starting village with 4 cottages, glowing windows, lanterns, and flickering campfire).
- **Dynamic Day/Night Cycle:** Smooth transitions between Dawn, High Noon, Golden Hour, Dusk, and Starlit Night (toggleable with `T`).
- **Explorer Avatar & Controls (`src/entities.js`, `src/main.js`):** Articulated 3rd-person avatar with walk/run/jump/land animation, **1st/3rd person camera toggle (`V`)**, coyote time & jump buffering, sprint stamina bar, collision response, and responsive mobile touch controls.
- **24 Aether Crystals:** Floating collectibles across all land biomes with magnetic pickup, combo scoring, and particle bursts.
- **4 Ancient Beacon Towers:** Ignite with `E` to trigger golden skybeams, heal health, and restore the island.
- **10 Patrolling Sentinel Drones:** AI patrol → alert/chase → lunge attack; blast them with the **Aether Pulse (`F`)** shockwave!
- **Pre-Baked Live Radar Minimap:** Real-time player arrow, biome terrain colors, beacons, crystals, and sentinel blips.
- **Procedural Web Audio (`src/audio.js`):** Ambient wind bed, footsteps, jumps, crystal chimes, pulse blasts, combat SFX, and beacon fanfare (mute with `M`).
- **Versioned `localStorage` Save/Load (`src/save.js`):** Autosaves every 8 seconds and on milestones; manual Save, Reset, and quality presets (**High / Medium / Low**).

## Controls
| Key | Action |
| :--- | :--- |
| `WASD` / Arrows | Move Explorer |
| Mouse Drag / Wheel | Look / Zoom |
| `Shift` | Sprint |
| `Space` | Jump |
| `F` | Aether Pulse Attack |
| `E` | Ignite Nearby Beacon |
| `V` | Toggle 1st / 3rd Person Camera |
| `T` | Cycle Time of Day |
| `M` | Mute / Unmute Audio |
| `R` | Respawn at Haven Outpost |
| `Esc` / `P` | Pause & Settings |

## Run Locally
```bash
npm install
npm run dev      # http://localhost:5174
npm run build    # outputs static dist/
```
