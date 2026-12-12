'use client';
import { useRef, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { useSim } from '@/lib/store';

const SPEEDS = [0.25, 0.5, 1, 2];
const fmt = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${(s % 60).toFixed(1).padStart(4, '0')}`;
const LEVEL = { info: '#22d3ee', caution: '#fbbf24', warning: '#ef4444' } as const;

export default function Transport() {
  const sc = useSim((s) => s.scenario);
  const playing = useSim((s) => s.playing);
  const speed = useSim((s) => s.speed);
  const t = useSim((s) => s.tel.t);
  const { toggle, restart, seek, pause, play, setSpeed } = useSim.getState();
  const T = sc.flight.duration;
  const [drag, setDrag] = useState<number | null>(null);
  const wasPlaying = useRef(false);
  const value = drag ?? t / T;
  const ended = t >= T - 0.01;

  return (
    <div className="glass flex flex-col gap-2 rounded-2xl p-3">
      <div className="flex items-center gap-2">
        <button
          onClick={toggle}
          aria-label={playing ? 'Pause' : 'Play'}
          className="flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-white font-mono text-[11px] font-bold tracking-[0.16em] text-black transition hover:bg-white/90 sm:flex-none sm:px-5"
        >
          {playing ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" />}
          {playing ? 'PAUSE' : ended ? 'REPLAY' : t > 0.01 ? 'RESUME' : `SIMULATE ${sc.code}`}
        </button>
        <button
          onClick={restart}
          aria-label="Restart"
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 text-white/70 transition hover:bg-white/10 hover:text-white"
        >
          <RotateCcw size={15} />
        </button>
        <div className="ml-auto flex items-center rounded-xl border border-white/10 p-0.5 font-mono text-[10px]">
          {SPEEDS.map((s) => (
            <button
              key={s}
              onClick={() => setSpeed(s)}
              className={`rounded-lg px-2 py-1.5 tracking-wider transition ${speed === s ? 'bg-white/90 text-black' : 'text-white/50 hover:text-white'}`}
            >
              {s}x
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-3">
        <span className="w-[42px] font-mono text-[10px] tabular-nums text-white/60">{fmt(value * T)}</span>
        <div className="relative flex-1">
          <input
            type="range"
            className="timeline"
            min={0}
            max={1000}
            value={Math.round(value * 1000)}
            aria-label="Timeline"
            style={{ ['--p' as string]: `${value * 100}%`, ['--fill' as string]: sc.color }}
            onPointerDown={() => {
              wasPlaying.current = useSim.getState().playing;
              pause();
            }}
            onChange={(e) => {
              const u = Number(e.target.value) / 1000;
              setDrag(u);
              seek(u * T);
            }}
            onPointerUp={() => {
              setDrag(null);
              if (wasPlaying.current) play();
            }}
          />
          <div className="pointer-events-none absolute inset-x-[7px] top-[17px] h-1.5">
            {sc.callouts.map((c, i) => (
              <span
                key={i}
                className="absolute top-0 h-1.5 w-[3px] -translate-x-1/2 rounded-full"
                style={{ left: `${c.at * 100}%`, background: LEVEL[c.level], opacity: 0.85 }}
              />
            ))}
          </div>
        </div>
        <span className="w-[42px] text-right font-mono text-[10px] tabular-nums text-white/35">{fmt(T)}</span>
      </div>
    </div>
  );
}
