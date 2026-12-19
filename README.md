# Ornithopter flight demo
A Dune-inspired browser graphics and assisted-flight study using vanilla JavaScript, WebGL 2 and GLSL. No backend or build dependencies.

## Run
From this directory run `python3 -m http.server 8000` and open `http://localhost:8000`. Do not double-click index.html: modules and binary assets require HTTP. Use a desktop browser with WebGL 2.

## Source
- `src/main.js`: application, flight simulation, input, cameras and rendering orchestration.
- `src/shaders.js`: GLSL and shader compilation.
- `src/scenery.js`: procedural scenery meshes.
- `src/sandworm.js`: shared worm trajectory and visibility.
- `src/avoidance.js`: predictive steering and emergency clearance.
- `assets/craft.bin`: original decoded mesh, eight float32 values per vertex (position, normal, material index, ambient occlusion).
- `assets/terrain.bin`: original decoded 2048×2048 RGBA texture.

## Tests
`npm test` runs ten dependency-free Node tests for segment distance, direct approaches, high-altitude passes and emergency clearance on all three worm routes. These are isolated tests with flat terrain, not end-to-end flight verification. Browser startup and interactive flight still require verification. Emergency position correction may be visible during extreme encounters. Parked aircraft are outside the assisted-flight scope.

## Scope
Standalone demo, not a game or a validated aerodynamic simulation. No versioned release plan. Dune-inspired fan study; verify asset rights and attribution before public distribution. AI-assisted implementation.
