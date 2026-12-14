<div align="center">

# ✈️ Flight Failure Lab

**An interactive 3D aircraft-failure visualizer, rendered in real time and fully scrubbable.**

Ten engine, structural, and aerodynamic failure scenarios, built on a procedural airliner, a deterministic flight model, stateless GPU particles, and a live cockpit HUD.

[![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=0B0B0B)](https://react.dev)
[![three.js](https://img.shields.io/badge/three.js-0.187-000000?logo=threedotjs&logoColor=white)](https://threejs.org)
[![R3F](https://img.shields.io/badge/R3F-9-000000?logo=react&logoColor=61DAFB)](https://docs.pmnd.rs/react-three-fiber)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
![Status](https://img.shields.io/badge/status-active-22c55e)

[Features](#-features) ·
[Scenarios](#-scenarios) ·
[Quick Start](#-quick-start) ·
[Controls](#-controls) ·
[Architecture](#-architecture) ·
[Adding a Scenario](#-adding-a-scenario)

<!-- Replace with a real screenshot or GIF, e.g. docs/preview.gif -->
<!-- <img src="docs/preview.gif" alt="Flight Failure Lab preview" width="860" /> -->

</div>

> [!IMPORTANT]
> **Educational use only.** The scenarios and physics are simplified for illustration. They are not suitable for flight training, operational decision-making, or engineering analysis.

---

## 📖 Overview

Flight Failure Lab recreates ten well-known classes of aircraft failure as short, cinematic 3D sequences: dual engine loss, stall, turbulence breakup, bird strike, gear collapse, runway overrun, CFIT, mid-air collision, icing, and fuel exhaustion.

Every scenario is composed from the same four primitives:

| Primitive | Role |
|-----------|------|
| **Procedural airliner** | A shared, fully procedural aircraft model |
| **Analytic terrain field** | One height function used by mesh, physics, and particles |
| **Deterministic flight path** | Aircraft pose as a pure function of time |
| **Declarative effects graph** | Fire, smoke, sparks, and debris described as data |

Because the entire simulation is a **pure function of time**, you can pause, rewind, and scrub through an accident frame by frame while watching the instruments react.

---

## ✨ Features

### Simulation

- **Deterministic flight model:** every pose is computed in `lib/flight.ts`, making playback fully scrubbable and reproducible.
- **10 authored scenarios** with distinct phases, severities, causes, and recovery lessons.
- **Realistic unit handling:** compressed playback is converted back into plausible vertical speeds, airspeeds, and G-loads for the HUD.
- **Airframe breakup:** wings, engines, tail, and fuselage sections separate and follow ballistic arcs over the real terrain.
- **Traffic aircraft** in the mid-air collision scenario, with independent breakup.

### Visuals

- **Procedural airliner:** lathe/loft-built fuselage, airfoil-section wings and winglets, spinning fan blades, retractable gear, RAT, and nav/strobe/beacon lighting. Control surfaces respond to attitude rates.
- **Stateless GPU particles:** fire, smoke, sparks, spray, dust, snow, feathers, debris, and wingtip vortices, all instanced billboards computed from `(time, index)` with no per-frame simulation state.
- **Atmospheres:** golden hour, day, night, fog, thunderstorm (rain and lightning), and icing/snow.
- **Terrain and airport:** analytic height field, mountain, trees, runway markings and lights, EMAS bed, terminal, and tower.
- **Post-processing:** bloom, ACES tone mapping, vignette, film grain, chromatic aberration, SMAA, and impact camera shake.

### Interface

- **Four camera modes:** Orbit (follows the aircraft), Chase, Cockpit, and Cinema.
- **Cockpit display:** attitude indicator, live telemetry (altitude AGL, airspeed, vertical speed, G-load), and warning callouts with master-warning flash.
- **Timeline transport:** scrubbable timeline with event markers and `0.25×` to `2×` playback.
- **Responsive shell:** full-screen 3D with a swipeable scenario sheet on phones, a compact side-by-side layout on tablets and landscape phones, 44px touch targets, safe-area support, and an automatically lighter render pipeline on touch devices.
- **Performance-minded:** telemetry reaches React at 20 Hz while the 3D scene reads a mutable clock, so there are no per-frame React renders.

---

## 🛩️ Scenarios

| Code | Scenario | Phase | Severity | Outcome |
|:----:|----------|-------|:--------:|---------|
| `EF-01` | Dual Engine Failure | Cruise | 🟠 High | Forced glide |
| `ST-02` | Aerodynamic Stall | Climb / Approach | 🔴 Catastrophic | Spin and crash |
| `TB-03` | Severe Turbulence Breakup | Cruise | 🔴 Catastrophic | Structural breakup |
| `BS-04` | Multiple Bird Strike | Takeoff | 🟡 Medium | Engine fire, return |
| `LG-05` | Landing Gear Collapse | Landing | 🟠 High | Belly landing |
| `RO-06` | Runway Overrun | Landing | 🟠 High | EMAS arrest |
| `CF-07` | CFIT: Terrain Impact | Descent | 🔴 Catastrophic | Terrain collision |
| `MA-08` | Mid-Air Collision | Cruise | 🔴 Catastrophic | Uncontrolled descent |
| `IC-09` | Severe Icing | Cruise / Holding | 🟠 High | Stall and impact |
| `FE-10` | Fuel Exhaustion | Cruise / Diversion | 🟠 High | Forced landing |

---

## 🧰 Tech Stack

| Layer | Technology |
|-------|------------|
| Framework | [Next.js 16](https://nextjs.org) (App Router) |
| UI | [React 19](https://react.dev), [Tailwind CSS 4](https://tailwindcss.com) |
| 3D | [three.js](https://threejs.org), [React Three Fiber](https://docs.pmnd.rs/react-three-fiber), [drei](https://github.com/pmndrs/drei) |
| Effects | [`@react-three/postprocessing`](https://github.com/pmndrs/react-postprocessing), `postprocessing` |
| Animation | [Motion](https://motion.dev) |
| State | [Zustand](https://zustand.docs.pmnd.rs) |
| Icons & Fonts | [lucide-react](https://lucide.dev), [Fontsource](https://fontsource.org) |
| Language | TypeScript 5.9 |

---

## 🚀 Quick Start

### Prerequisites

- **Node.js ≥ 20.9** or **Bun**
- A modern browser with **WebGL 2** support

### Install and run

```bash
# Clone
git clone https://github.com/faridhafizh/plane-crash.git
cd plane-crash

# Install and start (Bun recommended)
bun install
bun run dev

# or with npm
npm install
npm run dev
```

Open **http://localhost:3000**.

### Production build

```bash
bun run build
bun run start
```

### Scripts

| Command | Description |
|---------|-------------|
| `bun run dev` | Start the development server |
| `bun run build` | Create a production build |
| `bun run start` | Serve the production build |
| `bun run typecheck` | Run `tsc --noEmit` |

> `npm run …` and `pnpm run …` work the same way.

---

## 🎮 Controls

| Input | Action |
|-------|--------|
| `Space` | Play / pause |
| `R` | Restart the current scenario |
| `1` `2` `3` `4` | Orbit / Chase / Cockpit / Cinema camera |
| `←` `→` | Scrub ±0.5 s |
| Drag / pinch (touch) | Orbit / zoom the 3D view |
| Swipe the scenario sheet up | Expand telemetry and scenario details |

All controls are also available on-screen. For automation and debugging, `window.__sim` exposes the Zustand store and the simulation clock.

---

## 🏗️ Architecture

### Data flow

```mermaid
flowchart LR
    S["lib/scenarios.ts<br/>(scenario data)"] --> F["lib/flight.ts<br/>pose = f(t)"]
    S --> E["lib/effects.ts<br/>emitter bundles"]
    T["lib/terrain.ts<br/>height field"] --> F
    T --> E
    T --> W["World.tsx<br/>terrain mesh"]
    F --> R["Scene (R3F)<br/>reads mutable clock"]
    E --> R
    W --> R
    C["store.ts<br/>simulation clock"] --> R
    R -- "telemetry @ 20 Hz" --> U["React UI<br/>PFD · Callouts · Transport"]
```

### Design principles

**Deterministic by design.** A scenario declares its terrain, atmosphere, duration, start conditions, maneuver, and ground-contact point. `lib/flight.ts` turns those parameters into a continuous pose function, so any frame can be rendered in isolation. That is what makes the timeline scrubbable.

**Declarative effects.** Scenarios describe fire, smoke, sparks, spray, and bursts by part and time window. `lib/effects.ts` compiles those definitions into instanced emitter bundles that the renderer evaluates per frame.

**No per-frame React work.** The simulation clock is a mutable object read directly by the 3D scene. React only subscribes to throttled telemetry (20 Hz) and UI state, keeping the render loop independent of component updates.

**One source of truth for terrain.** The same analytic height function drives the terrain mesh, the aircraft's ground collision, and particle spawning, so everything lines up.

### Project structure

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

## ➕ Adding a Scenario

Scenarios are **data, not code**. Add one object to the `scenarios` array in [`lib/scenarios.ts`](lib/scenarios.ts):

| Field | Purpose |
|-------|---------|
| **Metadata** | `id`, `code`, `title`, `severity`, `phase`, `description`, `causes`, `lesson` |
| **`flight`** | Terrain, atmosphere, duration, start altitude/speed, maneuver, impact point, outcome |
| **`breaks`** | Which parts detach, when, and with what impulse |
| **`effects`** | Fire, smoke, sparks, spray, and impact bursts |
| **`callouts`** | Timed warnings and advisories |

No component changes are required. The selector, HUD, timeline, and renderer pick it up automatically.

---

## 🤝 Contributing

Contributions, issues, and ideas are welcome.

1. Fork the repository and create a branch: `git checkout -b feat/my-feature`
2. Make your changes and run `bun run typecheck`
3. Commit with a clear message and open a pull request

---

## ⚠️ Disclaimer

This project is an **educational visualization**. The scenarios, physics, and recovery advice are deliberately simplified and stylized. They must not be used for flight training, safety-critical decisions, or engineering analysis.

---

## 👤 Author

Built by [**faridhafizh**](https://github.com/faridhafizh).

If you find this project useful, consider giving it a ⭐.
