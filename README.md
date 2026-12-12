# Flight Failure Lab

**Interactive 3D aircraft-failure visualizer.** Ten engine, structural, and aerodynamic failure scenarios rendered in real time with a procedural airliner, a deterministic flight model, GPU-driven particles, and a fully scrubbable accident timeline.

![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=0B0B0B)
![Three.js](https://img.shields.io/badge/three.js-0.187-000000?logo=threedotjs&logoColor=white)
![React Three Fiber](https://img.shields.io/badge/R3F-9-000000?logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![Status](https://img.shields.io/badge/status-active-22c55e)

---

## Overview

Flight Failure Lab recreates ten well-known classes of aircraft failure — dual engine loss, stall, turbulence breakup, bird strike, gear collapse, runway overrun, CFIT, mid-air collision, icing, and fuel exhaustion — as short, cinematic 3D sequences.

Every scenario is built from the same primitives: a shared procedural airliner, an analytic terrain field, a deterministic flight path, and a declarative effects graph. Because the whole simulation is a pure function of time, you can pause, rewind, and scrub through an accident frame by frame while watching the instruments react.

> **Educational use only.** These visualizations are simplified for illustration and are not suitable for flight training, operational decision-making, or engineering analysis.

---

## Table of Contents

- [Features](#features)
- [Scenarios](#scenarios)
- [Tech Stack](#tech-stack)
- [Getting Started](#getting-started)
- [Controls](#controls)
- [Project Structure](#project-structure)
- [How It Works](#how-it-works)
- [Available Scripts](#available-scripts)
- [Adding a Scenario](#adding-a-scenario)
- [Disclaimer](#disclaimer)

---

## Features

### Simulation

- **Deterministic flight model** — every pose is a pure function of time (`lib/flight.ts`), so the timeline is fully scrubbable and reproducible.
- **10 authored scenarios** with distinct phases, severities, causes, and recovery lessons.
- **Realistic unit handling** — compressed playback is converted back into plausible vertical speeds, airspeeds, and G-loads for the HUD.
- **Airframe breakup** — wings, engines, tail, and fuselage sections separate and follow ballistic arcs over the real terrain.
- **Traffic aircraft** for the mid-air collision scenario, with its own independent breakup.

### Visuals

- **Procedural airliner** — lathe/loft-built fuselage, airfoil-section wings and winglets, spinning fan blades, retractable gear, RAT, and nav/strobe/beacon lighting. Control surfaces move with the aircraft's attitude rates.
- **Stateless GPU particles** — fire, smoke, sparks, spray, dust, snow, feathers, debris, and wingtip vortices are instanced billboards computed from `(time, index)`, with no per-frame simulation state.
- **Atmospheres** — golden hour, day, night, fog, thunderstorm (rain + lightning), and icing/snow.
- **Terrain and airport** — analytic height field shared by the mesh, physics, and particles; mountain, trees, runway markings and lights, EMAS bed, terminal, and tower.
- **Post-processing** — bloom, ACES tone mapping, vignette, film grain, chromatic aberration, and SMAA, plus impact camera shake.

### Interface

- **Four camera modes** — Orbit (follows the aircraft), Chase, Cockpit, and Cinema.
- **Cockpit display** — attitude indicator, live telemetry (altitude AGL, airspeed, vertical speed, G-load), and warning callouts with master-warning flash.
- **Timeline transport** — scrubbable timeline with event markers and `0.25×`–`2×` playback.
- **Performance-minded** — telemetry reaches React at 20 Hz while the 3D scene reads a mutable clock, so there are no per-frame React renders.

---

## Scenarios

| Code | Scenario | Phase | Severity | Outcome |
|:----:|----------|-------|:--------:|---------|
| `EF-01` | Dual Engine Failure | Cruise | High | Forced glide |
| `ST-02` | Aerodynamic Stall | Climb / Approach | Catastrophic | Spin & crash |
| `TB-03` | Severe Turbulence Breakup | Cruise | Catastrophic | Structural breakup |
| `BS-04` | Multiple Bird Strike | Takeoff | Medium | Engine fire, return |
| `LG-05` | Landing Gear Collapse | Landing | High | Belly landing |
| `RO-06` | Runway Overrun | Landing | High | EMAS arrest |
| `CF-07` | CFIT — Terrain Impact | Descent | Catastrophic | Terrain collision |
| `MA-08` | Mid-Air Collision | Cruise | Catastrophic | Uncontrolled descent |
| `IC-09` | Severe Icing | Cruise / Holding | High | Stall & impact |
| `FE-10` | Fuel Exhaustion | Cruise / Diversion | High | Forced landing |

---

## Tech Stack

| Layer | Technology |
|-------|------------|
| Framework | [Next.js 16](https://nextjs.org) (App Router) |
| UI | [React 19](https://react.dev), [Tailwind CSS 4](https://tailwindcss.com) |
| 3D | [three.js](https://threejs.org) · [React Three Fiber](https://docs.pmnd.rs/react-three-fiber) · [drei](https://github.com/pmndrs/drei) |
| Effects | [`@react-three/postprocessing`](https://github.com/pmndrs/react-postprocessing) · `postprocessing` |
| Animation | [Motion](https://motion.dev) |
| State | [Zustand](https://zustand.docs.pmnd.rs) |
| Icons & Fonts | [lucide-react](https://lucide.dev) · [Fontsource](https://fontsource.org) |
| Language | TypeScript 5.9 |

---

## Getting Started

### Prerequisites

- **Node.js ≥ 20.9** or **Bun**
- A modern browser with WebGL 2 support

### Install and run

```bash
# with Bun (recommended)
bun install
bun run dev

# or with npm
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Production build

```bash
bun run build
bun run start
```

### Type checking

```bash
bun run typecheck
```

---

## Controls

| Input | Action |
|-------|--------|
| `Space` | Play / pause |
| `R` | Restart the current scenario |
| `1` `2` `3` `4` | Orbit / Chase / Cockpit / Cinema camera |
| `←` `→` | Scrub ±0.5 s |

All controls are also available on-screen. For automation and debugging, `window.__sim` exposes the Zustand store and the simulation clock.

---

## Project Structure

```
plane-crash/
├── app/
│   ├── layout.tsx           # Metadata, fonts, root layout
│   ├── page.tsx             # Shell: 3D viewport, scenario panel, transport
│   └── globals.css          # Tailwind entry + custom utilities
├── components/
│   ├── FlightSimulator.tsx  # R3F canvas, camera modes, cockpit frame
│   ├── ScenarioSelector.tsx # Scenario grid
│   ├── CrashStats.tsx       # Causes, physics, recovery lesson
│   ├── scene/
│   │   ├── Scene.tsx        # Scene composition
│   │   ├── Airliner.tsx     # Procedural aircraft
│   │   ├── World.tsx        # Terrain, runway, airport, trees
│   │   ├── Atmosphere.tsx   # Sky, weather, lighting
│   │   ├── Particles.tsx    # Instanced GPU particle systems
│   │   ├── Systems.tsx      # Camera rig, post-processing
│   │   └── aircraftGeometry.ts
│   └── ui/
│       ├── PFD.tsx          # Attitude indicator
│       ├── Callouts.tsx     # Warning callouts
│       └── Transport.tsx    # Timeline and playback controls
├── lib/
│   ├── scenarios.ts         # Scenario definitions (single source of truth)
│   ├── flight.ts            # Deterministic flight model
│   ├── effects.ts           # Declarative effects → emitter bundles
│   ├── terrain.ts           # Analytic height field
│   ├── atmosphere.ts        # Sky and weather presets
│   ├── store.ts             # Zustand state + simulation clock
│   └── rng.ts               # Seeded random helpers
├── next.config.mjs
├── postcss.config.mjs
├── tsconfig.json
└── package.json
```

---

## How It Works

**Deterministic by design.** A scenario declares its terrain, atmosphere, duration, start conditions, maneuver, and ground-contact point. `lib/flight.ts` turns those parameters into a continuous pose function, so any frame can be rendered in isolation — which is exactly what makes the timeline scrubbable.

**Declarative effects.** Scenarios describe fire, smoke, sparks, spray, and bursts by part and time window. `lib/effects.ts` compiles those definitions into instanced emitter bundles that the renderer evaluates per frame.

**No per-frame React work.** The simulation clock is a mutable object read directly by the 3D scene. React only subscribes to throttled telemetry (20 Hz) and UI state, keeping the render loop independent of component updates.

**One source of truth for terrain.** The same analytic height function drives the terrain mesh, the aircraft's ground collision, and particle spawning, so everything lines up.

---

## Available Scripts

| Command | Description |
|---------|-------------|
| `bun run dev` | Start the development server |
| `bun run build` | Create a production build |
| `bun run start` | Serve the production build |
| `bun run typecheck` | Run `tsc --noEmit` |

> `npm run …` and `pnpm run …` work the same way.

---

## Adding a Scenario

Scenarios are data, not code. Add one object to the `scenarios` array in [`lib/scenarios.ts`](lib/scenarios.ts) with:

- **Metadata** — `id`, `code`, `title`, `severity`, `phase`, `description`, `causes`, `lesson`.
- **`flight`** — terrain, atmosphere, duration, start altitude/speed, maneuver, impact point, and outcome.
- **`breaks`** — which parts detach, when, and with what impulse.
- **`effects`** — fire, smoke, sparks, spray, and impact bursts.
- **`callouts`** — timed warnings and advisories.

No component changes are required — the selector, HUD, timeline, and renderer pick it up automatically.

---

## Disclaimer

This project is an **educational visualization**. The scenarios, physics, and recovery advice are deliberately simplified and stylized. They must not be used for flight training, safety-critical decisions, or engineering analysis.

---

## Author

Built by [faridhafizh](https://github.com/faridhafizh).

If you find this useful, consider giving the repository a star.
