'use client';
import { useRef } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { Eye, Film, Plane, Rotate3d } from 'lucide-react';
import { useSim, type ViewMode } from '@/lib/store';
import { ATMOSPHERES } from '@/lib/atmosphere';
import Scene from './scene/Scene';
import PFD from './ui/PFD';
import Callouts from './ui/Callouts';

const VIEWS: { id: ViewMode; label: string; key: string; Icon: typeof Eye }[] = [
  { id: 'orbit', label: 'ORBIT', key: '1', Icon: Rotate3d },
  { id: 'chase', label: 'CHASE', key: '2', Icon: Plane },
  { id: 'cockpit', label: 'COCKPIT', key: '3', Icon: Eye },
  { id: 'cinema', label: 'CINEMA', key: '4', Icon: Film },
];

function CockpitFrame() {
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
      <defs>
        <linearGradient id="cp" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#05070b" />
          <stop offset="1" stopColor="#0c1118" />
        </linearGradient>
      </defs>
      <polygon points="0,0 100,0 100,9 62,14 38,14 0,9" fill="url(#cp)" />
      <polygon points="0,100 100,100 100,78 70,84 30,84 0,78" fill="url(#cp)" />
      <polygon points="0,0 9,0 16,100 0,100" fill="url(#cp)" />
      <polygon points="100,0 91,0 84,100 100,100" fill="url(#cp)" />
      <polygon points="47.6,14 52.4,14 53.2,84 46.8,84" fill="#070a10" />
      <polygon points="100,0 91,0 84,100 100,100" fill="none" />
    </svg>
  );
}

export default function FlightSimulator() {
  const flashRef = useRef<HTMLDivElement>(null);
  const view = useSim((s) => s.view);
  const setView = useSim((s) => s.setView);
  const scenario = useSim((s) => s.scenario);
  const playing = useSim((s) => s.playing);
  const t = useSim((s) => s.tel.t);
  const atm = ATMOSPHERES[scenario.flight.atmosphere];
  const idle = t < 0.001 && !playing;
  const ended = t >= scenario.flight.duration - 0.01;

  return (
    <div className="relative h-full w-full overflow-hidden rounded-2xl border border-white/10 bg-black">
      <Canvas
        shadows="percentage"
        dpr={[1, 1.75]}
        camera={{ fov: 42, near: 0.3, far: 9000, position: [-15, 6, 19] }}
        gl={{ antialias: false, powerPreference: 'high-performance', toneMapping: THREE.NoToneMapping, preserveDrawingBuffer: true }}
      >
        <Scene flashRef={flashRef} />
      </Canvas>

      {view === 'cockpit' && <CockpitFrame />}
      <div ref={flashRef} className="pointer-events-none absolute inset-0 bg-white opacity-0 mix-blend-screen" />

      <Callouts />

      {/* top-left: camera modes */}
      <div className="glass absolute left-3 top-3 flex gap-1 rounded-xl p-1">
        {VIEWS.map(({ id, label, key, Icon }) => (
          <button
            key={id}
            onClick={() => setView(id)}
            aria-label={`${label} camera`}
            aria-pressed={view === id}
            title={`${label} (${key})`}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-mono text-[10px] tracking-widest transition ${
              view === id ? 'bg-white text-black' : 'text-white/55 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Icon size={13} />
            <span className="hidden sm:inline">{label}</span>
          </button>
        ))}
      </div>

      {/* top-right: REC / atmosphere */}
      <div className="absolute right-3 top-3 flex items-center gap-2 font-mono text-[10px] tracking-widest">
        <span className="glass hidden rounded-lg px-2.5 py-1.5 text-white/55 md:block">{atm.label}</span>
        <span className="glass flex items-center gap-1.5 rounded-lg px-2.5 py-1.5">
          <span className={`h-2 w-2 rounded-full ${playing ? 'animate-pulse bg-red-500' : ended ? 'bg-white/40' : 'bg-white/25'}`} />
          <span className={playing ? 'text-red-400' : 'text-white/50'}>{playing ? 'REC' : ended ? 'END' : 'STBY'}</span>
        </span>
      </div>

      <PFD />

      {idle && (
        <div className="pointer-events-none absolute inset-x-0 top-16 flex justify-center">
          <div className="glass rounded-full px-4 py-1.5 font-mono text-[10px] tracking-[0.2em] text-white/70">
            DRAG TO ORBIT · SCROLL TO ZOOM · PRESS SPACE TO SIMULATE
          </div>
        </div>
      )}
    </div>
  );
}
