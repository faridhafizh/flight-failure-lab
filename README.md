# ✈️ Flight Failure Lab v2 – 3D Aircraft Failure Visualizer

Interactive educational visualization of 10 aircraft failure modes.

**Stack:** Next.js 16 · React 19 · three.js 0.187 · React Three Fiber 9 · drei 10 · `@react-three/postprocessing`
· Zustand · Motion · Tailwind CSS 4 · lucide-react

## What's new in v2

- **Procedural airliner** – lathe/loft built fuselage, airfoil-section wings with winglets, nacelles with spinning fan
  blades, retractable landing gear, RAT, nav lights/strobes/beacon, painted livery texture. Ailerons, elevators, rudder and
  ground spoilers move with the aircraft's attitude rates.
- **Deterministic flight model** (`lib/flight.ts`) – every pose is a pure function of time, so the timeline is fully
  scrubbable. Sections (wings, engines, tail, nose…) separate and fall on ballistic arcs over the real terrain.
- **Stateless GPU particles** (`components/scene/Particles.tsx`) – fire, smoke, sparks, spray, dust, feathers and wingtip
  vortices are instanced billboards computed from `(time, index)`; no simulation state, no re-render per frame.
- **Atmospheres per scenario** – golden hour, night, fog, thunderstorm (rain + lightning), icing/snow, clear day.
- **Terrain & airport** – analytic height field (shared by mesh, physics and particles), mountain, trees, runway with
  markings/lights, EMAS bed, terminal and tower.
- **Cameras** – Orbit (follows the aircraft), Chase, Cockpit, Cinema, with impact camera-shake.
- **Post-processing** – Bloom, ACES tone mapping, vignette, film grain, chromatic aberration, SMAA.
- **Cockpit UI** – attitude indicator, live telemetry (altitude AGL, airspeed, V/S, G), warning callouts with master-warning
  flash, scrubbable timeline with event markers, 0.25×–2× playback.
- Performance: telemetry reaches React at 20 Hz; the 3D scene reads a mutable clock, so there are no per-frame renders.

## Scenarios
1. **EF-01** Dual Engine Failure – glide, RAT, smoke
2. **ST-02** Aerodynamic Stall – wing drop, spin
3. **TB-03** Severe Turbulence Breakup – structural disintegration + debris
4. **BS-04** Multiple Bird Strike – feathers, engine fire + surge
5. **LG-05** Landing Gear Collapse – belly landing, sparks
6. **RO-06** Runway Overrun – wet runway, spray, EMAS
7. **CF-07** CFIT Terrain Impact – mountain collision, fireball, wreck fires
8. **MA-08** Mid-Air Collision – second aircraft, wing strike, spiral
9. **IC-09** Severe Icing – ice accretion, snow, stall
10. **FE-10** Fuel Exhaustion – flameout, RAT, forced belly landing

## Controls
| Key | Action |
|---|---|
| `Space` | Play / pause |
| `R` | Restart |
| `1` `2` `3` `4` | Orbit / Chase / Cockpit / Cinema |
| `←` `→` | Scrub ±0.5 s |

## Run
```bash
bun install      # or: npm install
bun run dev      # http://localhost:3000
```

## Build
```bash
bun run build
bun run start
```
`bun run typecheck` runs `tsc --noEmit`. For automation/debugging, `window.__sim` exposes the store and the clock.

## Project layout
```
lib/            scenarios · flight model · effects builder · terrain · atmosphere · zustand store
components/
  scene/        Airliner · Atmosphere · World · Particles · Systems (camera, post-fx) · Scene
  ui/           PFD · Callouts · Transport (timeline)
```
Adding a scenario = adding one object to `lib/scenarios.ts` (flight profile, part breaks, effects, callouts).
