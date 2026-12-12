import { create } from 'zustand';
import { scenarios, type CrashScenario } from './scenarios';

export type ViewMode = 'orbit' | 'chase' | 'cockpit' | 'cinema';

/** Mutable simulation clock, read every frame by the 3D scene (no React re-render). */
export const simClock = { t: 0 };

export interface Telemetry {
  t: number;
  altFt: number;
  speedKts: number;
  vsFpm: number;
  pitch: number;
  roll: number;
  heading: number;
  g: number;
}

const zeroTel = (alt: number, spd: number): Telemetry => ({
  t: 0, altFt: alt, speedKts: spd, vsFpm: 0, pitch: 0, roll: 0, heading: 90, g: 1,
});

interface SimState {
  scenario: CrashScenario;
  playing: boolean;
  speed: number;
  view: ViewMode;
  tel: Telemetry;
  select: (id: string) => void;
  play: () => void;
  pause: () => void;
  toggle: () => void;
  restart: () => void;
  seek: (t: number) => void;
  setSpeed: (s: number) => void;
  setView: (v: ViewMode) => void;
  setTel: (t: Telemetry) => void;
}

export const useSim = create<SimState>((set, get) => ({
  scenario: scenarios[0],
  playing: false,
  speed: 1,
  view: 'orbit',
  tel: zeroTel(scenarios[0].flight.startAltFt, scenarios[0].flight.startSpeedKts),
  select: (id) => {
    const sc = scenarios.find((s) => s.id === id);
    if (!sc) return;
    simClock.t = 0;
    set({ scenario: sc, playing: false, tel: zeroTel(sc.flight.startAltFt, sc.flight.startSpeedKts) });
  },
  play: () => {
    const { scenario } = get();
    if (simClock.t >= scenario.flight.duration - 0.01) simClock.t = 0;
    set({ playing: true });
  },
  pause: () => set({ playing: false }),
  toggle: () => (get().playing ? get().pause() : get().play()),
  restart: () => {
    simClock.t = 0;
    set({ playing: true });
  },
  seek: (t) => {
    simClock.t = Math.max(0, Math.min(get().scenario.flight.duration, t));
  },
  setSpeed: (speed) => set({ speed }),
  setView: (view) => set({ view }),
  setTel: (tel) => set({ tel }),
}));

// Debug / automation hook (handy for screenshots and the browser console)
if (typeof window !== 'undefined') {
  (window as unknown as { __sim: unknown }).__sim = { useSim, simClock };
}
