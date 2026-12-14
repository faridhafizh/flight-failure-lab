'use client';
import { useRef, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { useSim } from '@/lib/store';

const SPEEDS = [0.25, 0.5, 1, 2];
const SPEED_LABEL: Record<number, string> = { 0.25: '¼×', 0.5: '½×', 1: '1×', 2: '2×' };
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
    <div className="glass flex shrink-0 flex-col gap-1.5 rounded-2xl p-2.5 sm:gap-2 sm:p-3 short:p-2">
      <div className="flex items-center gap-1.5 sm:gap-2">
        <button
          onClick={toggle}
          aria-label={playing ? 'Pause' : 'Play'}
          className="flex h-11 min-w-0 flex-1 touch-manipulation items-center justify-center gap-2 rounded-xl bg-white px-3 font-mono text-[10px] font-bold tracking-[0.14em] text-black transition hover:bg-white/90 sm:flex-none sm:px-5 sm:text-[11px] sm:tracking-[0.16em]"
        >
          {playing ? <Pause size={15} fill="currentColor" className="shrink-0" /> : <Play size={15} fill="currentColor" className="shrink-0" />}
          <span className="truncate">
            {playing ? (
              'PAUSE'
            ) : ended ? (
              'REPLAY'
            ) : t > 0.01 ? (
              'RESUME'
            ) : (
              <>
                <span className="hidden sm:inline">SIMULATE </span>
                <span className="hidden min-[360px]:inline sm:hidden">SIM </span>
                {sc.code}
              </>
            )}
          </span>
        </button>
        <button
          onClick={restart}
          aria-label="Restart"
          className="flex h-11 w-11 shrink-0 touch-manipulation items-center justify-center rounded-xl border border-white/10 text-white/70 transition hover:bg-white/10 hover:text-white"
        >
          <RotateCcw size={16} />
        </button>
        <div className="ml-auto flex shrink-0 items-center rounded-xl border border-white/10 p-0.5 font-mono text-[10px]">
          {SPEEDS.map((s) => (
            <button
              key={s}
              onClick={() => setSpeed(s)}
              aria-label={`${s} times speed`}
              aria-pressed={speed === s}
              className={`h-9 touch-manipulation rounded-lg px-2 tracking-wider transition lg:h-8 lg:px-2.5 ${
                speed === s ? 'bg-white/90 text-black' : 'text-white/50 hover:text-white'
              }`}
            >
              <span className="lg:hidden">{SPEED_LABEL[s]}</span>
              <span className="hidden lg:inline">{s}x</span>
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-3">
        <span className="w-9 shrink-0 font-mono text-[9px] tabular-nums text-white/60 sm:w-[42px] sm:text-[10px]">{fmt(value * T)}</span>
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
          <div className="pointer-events-none absolute inset-x-[7px] top-1/2 h-1.5 -translate-y-1/2">
            {sc.callouts.map((c, i) => (
              <span
                key={i}
                className="absolute top-0 h-1.5 w-[3px] -translate-x-1/2 rounded-full"
                style={{ left: `${c.at * 100}%`, background: LEVEL[c.level], opacity: 0.85 }}
              />
            ))}
          </div>
        </div>
        <span className="w-9 shrink-0 text-right font-mono text-[9px] tabular-nums text-white/35 sm:w-[42px] sm:text-[10px]">{fmt(T)}</span>
      </div>
    </div>
  );
}
