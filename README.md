# Srijita's Quest: Rescue Worm Vansh

A retro pixel-art adventure platformer built with HTML5 Canvas, JavaScript, and Web Audio.

## Story

Evil **Witch Malvora** has turned **Vansh** into a worm and locked him away in her Citadel! Play as **Srijita**, journey across **4 unique worlds** with rising difficulty, collect coins, gems, and keys, and stomp Witch Malvora in the final boss battle to free Vansh.

## Worlds

1. **World 1 — Whispering Meadows** (`1-1 Sunlit Glade`, `1-2 Mushroom Canopy`): Giant oak trees, waterfalls, mushroom platforms, and clouds.
2. **World 2 — Sunset Canyon** (`2-1 Sandstone Ascent`, `2-2 Desert Outpost`): Vertical sandstone climbs, wooden bridges, ladders, and moving platforms.
3. **World 3 — Frostbite Peaks** (`3-1 Crystal Glacier`, `3-2 Frozen Fortress Gate`): Slippery ice physics, snowmen, bounce springs, and sky-cloud highways.
4. **World 4 — Witch's Citadel** (`4-1 The Shadow Gauntlet`, `4-2 Throne of the Evil Witch`): Torch-lit corridors, lava chasms, spiky gears, and the final boss fight against Witch Malvora.

## Controls

| Action | Keyboard |
| --- | --- |
| Move Left / Right | `A` / `D` or `Left` / `Right` |
| Jump / Climb Up | `W` / `Up` / `Space` |
| Climb Down | `S` / `Down` |
| Restart Level | `R` |
| Mute / Unmute Audio | `M` |

On-screen touch controls are also included for mobile devices.

## Play Locally

Serve the repository root over any static HTTP server:

```bash
python -m http.server 8000
```

Then open `http://localhost:8000` in your browser.

## Deploy

- **Vercel**: Import this GitHub repository in Vercel with **Framework Preset: Other** and leave Build Command / Output Directory empty (`vercel.json` and `.vercelignore` are already configured).
- **GitHub Pages**: Enable **Settings → Pages → Deploy from a branch (`main` / `/root`)**. All asset paths are relative.

## Validate Levels

```bash
python validate_levels.py
```

## Credits

- **Sprites & Tiles**: [Kenney Pixel Platformer](https://kenney.nl/assets/pixel-platformer) (CC0 1.0 Universal — see `License.txt`)
