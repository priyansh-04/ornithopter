# Ornithopter — Arrakis Flight Demo

An interactive, Dune-inspired 3D flight simulation that lets you pilot an ornithopter across the desert of Arrakis, explore the landscape from cockpit and chase cameras, and encounter moving sandworms. Built with native WebGL 2, GLSL and vanilla JavaScript, this project explores real-time computer graphics, flight simulation and predictive obstacle avoidance without an external game engine.

**[Launch the live demo](https://priyansh-04.github.io/ornithopter/)** — no installation required.

## Features

- Animated aircraft wings, takeoff, landing and folded-wing dives.
- Real-time desert terrain, lighting and shadows.
- Cockpit and third-person chase cameras.
- Interactive flight map with selectable approach locations.
- Automatic evasive manoeuvres near sandworms.
- Flight instrumentation and synthesized audio.

## Getting started

**Requirements:** Git, Python 3 and a modern desktop browser with WebGL 2 support.

```bash
git clone https://github.com/priyansh-04/ornithopter.git
cd ornithopter
python3 -m http.server 8000
```

Open **[http://localhost:8000](http://localhost:8000)** in your browser. Wait for the aircraft and terrain to load, then press **R** to start flying. Press **H** to display the controls.

No npm installation, build step, backend or API key is required. Do not open `index.html` directly from the filesystem: modules and binary assets require HTTP. If rendering fails, check that browser hardware acceleration and WebGL 2 are enabled. Press Ctrl+C to stop the server.

## Flight controls

| Key | Action |
| --- | --- |
| R | Start / land and stop |
| W / S | Accelerate / brake |
| A / D | Bank left / right |
| Q / E | Yaw left / right |
| Space / Shift | Climb / descend |
| V | Cockpit / chase camera |
| M | Flight map |
| 4–7 | Jump to an approach |
| G | Start at 650 m when parked |
| X | Dive at 120 m or higher / pull out |
| Mouse drag / wheel | Look around / zoom |
| 1 / 2 / 3 | Nose / drives / skids |
| C | Centre camera |
| F | Toggle interface |
| P | Pause / resume |
| H | Toggle controls |

## Mobile controls

Touchscreen devices automatically display two virtual joysticks. Landscape orientation is recommended. The left stick controls throttle and bank; the right stick controls climb/descent and horizontal camera movement. Hold the yaw buttons to rotate, and use the existing Start, Dive, Map and View buttons for flight actions. Pause and Centre are available between the sticks. Desktop keyboard controls remain available. Mobile rendering resolution is capped to reduce GPU load. Physical-device compatibility and performance still require testing.

## Technology stack

| Technology | Purpose |
| --- | --- |
| HTML5 and CSS3 | Interface |
| Vanilla JavaScript (ES modules) | Application logic and simulation |
| WebGL 2 | GPU-accelerated 3D rendering |
| GLSL | Lighting and shadow shaders |
| Canvas 2D | Instrumentation and map |
| Web Audio API | Sound synthesis |

The demo runs entirely on the client, without Three.js, Unity, Unreal Engine or an external physics engine.

## Architecture

The application updates aircraft motion and sandworm trajectories, predicts potential encounters, applies assisted evasive manoeuvres, and renders the resulting scene through a custom WebGL pipeline. The avoidance controller uses moving body segments and predictive steering, with emergency clearance as a fallback.

```text
ornithopter/
├── index.html
├── style.css
├── src/
│   ├── main.js       # Flight, cameras, input and rendering
│   ├── shaders.js    # GPU shaders
│   ├── scenery.js    # Environment geometry
│   ├── sandworm.js   # Worm trajectories
│   └── avoidance.js  # Predictive obstacle avoidance
├── assets/
│   ├── craft.bin     # Aircraft mesh
│   └── terrain.bin   # Terrain texture
└── tests/            # Automated tests
```

## Testing

With Node.js installed, run `npm test`. Ten dependency-free tests cover segment distances, direct approaches, high-altitude passes and emergency clearance across three worm routes. These isolated tests use flat terrain and do not guarantee collision-free interactive flight. Extreme encounters may produce visible emergency position corrections; parked aircraft are outside assisted-flight scope.

## About

A standalone computer graphics and simulation showcase, not a full game or a validated aerodynamic simulator. Development was AI-assisted. This unofficial fan study is inspired by Dune and is not affiliated with the franchise. Asset rights and attribution should be verified before redistribution.
