'use client';
import { useRef, useState } from 'react';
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

/** Touch devices / phones get a lighter render pipeline to keep the frame rate up. */
function detectLowQuality() {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 768;
}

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
  const [low] = useState(detectLowQuality);
  const [touch] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches,
  );
  const view = useSim((s) => s.view);
  const setView = useSim((s) => s.setView);
  const scenario = useSim((s) => s.scenario);
  const playing = useSim((s) => s.playing);
  const t = useSim((s) => s.tel.t);
  const atm = ATMOSPHERES[scenario.flight.atmosphere];
  const idle = t < 0.001 && !playing;
  const ended = t >= scenario.flight.duration - 0.01;

  return (
    <div className="relative h-full w-full touch-none select-none overflow-hidden rounded-2xl border border-white/10 bg-black">
      <Canvas
        shadows={low ? false : 'percentage'}
        dpr={low ? [1, 1.25] : [1, 1.75]}
        camera={{ fov: 42, near: 0.3, far: 9000, position: [-15, 6, 19] }}
        gl={{ antialias: low, powerPreference: 'high-performance', toneMapping: THREE.NoToneMapping, preserveDrawingBuffer: true }}
      >
        <Scene flashRef={flashRef} low={low} />
      </Canvas>

      {view === 'cockpit' && <CockpitFrame />}
      <div ref={flashRef} className="pointer-events-none absolute inset-0 bg-white opacity-0 mix-blend-screen" />

      <Callouts />

      {/* top-left: camera modes */}
      <div className="glass absolute left-2 top-2 flex gap-1 rounded-xl p-1 sm:left-3 sm:top-3">
        {VIEWS.map(({ id, label, key, Icon }) => (
          <button
            key={id}
            onClick={() => setView(id)}
            aria-label={`${label} camera`}
            aria-pressed={view === id}
            title={`${label} (${key})`}
            className={`flex h-11 w-11 touch-manipulation items-center justify-center gap-1.5 rounded-lg font-mono text-[10px] tracking-widest transition lg:h-auto lg:w-auto lg:px-2.5 lg:py-1.5 ${
              view === id ? 'bg-white text-black' : 'text-white/55 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Icon size={14} />
            <span className="hidden lg:inline">{label}</span>
          </button>
        ))}
      </div>

      {/* top-right: REC / atmosphere */}
      <div className="absolute right-2 top-2 flex items-center gap-2 font-mono text-[10px] tracking-widest sm:right-3 sm:top-3">
        <span className="glass hidden rounded-lg px-2.5 py-1.5 text-white/55 lg:block">{atm.label}</span>
        <span className="glass flex items-center gap-1.5 rounded-lg px-2.5 py-1.5">
          <span className={`h-2 w-2 rounded-full ${playing ? 'animate-pulse bg-red-500' : ended ? 'bg-white/40' : 'bg-white/25'}`} />
          <span className={playing ? 'text-red-400' : 'text-white/50'}>{playing ? 'REC' : ended ? 'END' : 'STBY'}</span>
        </span>
      </div>

      <PFD />

      {idle && (
        <div className="sheet-fade pointer-events-none absolute inset-x-0 top-16 flex justify-center px-3 sm:top-16 short:hidden">
          <div className="glass max-w-full rounded-full px-3 py-1.5 text-center font-mono text-[9px] tracking-[0.18em] text-white/70 sm:px-4 sm:text-[10px] sm:tracking-[0.2em]">
            {touch ? (
              'DRAG TO ORBIT · PINCH TO ZOOM · TAP ▶ TO SIMULATE'
            ) : (
              'DRAG TO ORBIT · SCROLL TO ZOOM · PRESS SPACE TO SIMULATE'
            )}
          </div>
        </div>
      )}
    </div>
  );
}
