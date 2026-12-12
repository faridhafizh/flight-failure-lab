'use client';
import { motion } from 'motion/react';
import { scenarios } from '@/lib/scenarios';
import { useSim } from '@/lib/store';

const SEV: Record<string, string> = {
  LOW: 'bg-green-400',
  MED: 'bg-yellow-400',
  HIGH: 'bg-orange-400',
  CATASTROPHIC: 'bg-red-500',
};

export default function ScenarioSelector() {
  const selected = useSim((s) => s.scenario.id);
  const select = useSim((s) => s.select);
  return (
    <div className="grid grid-cols-2 gap-1.5">
      {scenarios.map((s) => {
        const active = s.id === selected;
        return (
          <button
            key={s.id}
            onClick={() => select(s.id)}
            aria-pressed={active}
            className={`relative overflow-hidden rounded-xl border px-3 py-2.5 text-left transition ${
              active ? 'border-white/30 bg-white/[0.08]' : 'border-white/[0.07] bg-white/[0.02] hover:border-white/20 hover:bg-white/[0.05]'
            }`}
          >
            {active && (
              <motion.span layoutId="sel-glow" className="absolute inset-y-0 left-0 w-[3px]" style={{ background: s.color }} />
            )}
            <div className="flex items-center justify-between">
              <span className="font-mono text-[9px] tracking-[0.2em] text-white/40">{s.code}</span>
              <span className={`h-1.5 w-1.5 rounded-full ${SEV[s.severity]}`} title={s.severity} />
            </div>
            <div className="mt-0.5 text-[11.5px] font-semibold leading-tight text-white/90">{s.title}</div>
            <div className="mt-0.5 font-mono text-[9px] tracking-wider text-white/30">{s.phase}</div>
          </button>
        );
      })}
    </div>
  );
}
