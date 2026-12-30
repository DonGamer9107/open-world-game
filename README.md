# Aetheris — Open World Explorer v3.0

A procedural 3D open-world adventure built with **Three.js + Vite** — zero login, zero external assets, zero CDNs, static-host ready. Upgraded with actionable tips inspired by **`@riso_ecom/shorts`**.

## What's New in v3.0 (`@riso_ecom` Expansion)
- **Drivable Clearcoat Aether Rover (`src/vehicle.js`):** `MeshPhysicalMaterial` clearcoat paint, **suspension lean & pitch rig**, articulated steering wheels, headlights + volumetric cones, **turbo exhaust boost (`Shift`)**, live **speedometer**, and exit/enter anytime with **`E`**.
- **Abyssal Leviathan World Boss (`src/actors.js`):** Kraken-inspired sea boss off the North Coast with **8 animated writhing tentacles**, wet clearcoat skin shader, enraged phase (<45% HP), **Boss Health Bar**, and `+1000` pt victory burst.
- **6 Autonomous AI Villagers (`src/actors.js`):** Roaming Haven Outpost with distinct roles, energy stats, patrol loops, and interactive dialogue (`E`).
- **Haven Forge Upgrade System (`U`):** Spend earned points on **Pulse Overcharge**, **Thruster Boots**, **Shield Plating**, and **Rover Turbo** (3 tiers each, saved locally).
- **Dynamic Weather System (`Y`):** Cycle **Clear Sky**, **Golden Sunset**, **Coastal Mist**, and **Thunderstorm** (falling rain streaks, lightning flashes, higher ocean waves & scrolling foam texture).
- **6 Glowing Sky Rings:** Jump or drive through them for `+120` pts and a turbo speed boost.
- **Cinematic Slow-Motion (`Z`):** Toggle slow-mo for jumps, drifts, and boss hits.
- **Procedural PBR Textures (`src/textures.js`):** Canvas-generated bump maps and water foam textures (zero external downloads).

## Core World & Systems
- **720×720 Procedural Island** across 7 biome zones (*Deep Ocean*, *Sunlit Coast*, *Emerald Plains*, *Whispering Forest*, *Amber Canyon*, *Granite Highlands*, *Alpine Peaks*).
- **24 Aether Crystals**, **4 Ancient Beacons** (with skybeams), **10 Patrolling Sentinel Drones**.
- **Pre-Baked Radar Minimap** (tracks player, beacons, crystals, drones, Rover, and Leviathan boss).
- **Procedural Web Audio** (`src/audio.js`) + **Versioned `localStorage` Save/Load** (`src/save.js`).

## Controls
| Key | Action |
| :--- | :--- |
| `WASD` / Arrows | Move Explorer / Drive Rover |
| Mouse Drag / Wheel | Look / Zoom |
| `Shift` | Sprint / Rover Turbo Boost |
| `Space` | Jump / Rover Handbrake |
| `E` | Enter/Exit Rover, Ignite Beacon, Talk / Open Forge |
| `F` | Aether Pulse Attack / Boss Cannon |
| `U` | Open / Close Upgrade Forge |
| `Y` | Cycle Weather (Clear / Golden / Mist / Storm) |
| `T` | Cycle Time of Day |
| `Z` | Toggle Slow-Motion |
| `V` | Toggle 1st / 3rd Person Camera |
| `M` | Mute / Unmute Audio |
| `R` | Respawn at Haven Outpost |
| `Esc` / `P` | Pause & Settings |

## Run Locally
```bash
npm install
npm run dev      # http://localhost:5174
npm run build    # outputs static dist/
```
