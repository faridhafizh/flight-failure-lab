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

export default function ScenarioSelector({
  variant = 'grid',
  onSelect,
}: {
  variant?: 'grid' | 'row';
  onSelect?: (id: string) => void;
}) {
  const selected = useSim((s) => s.scenario.id);
  const select = useSim((s) => s.select);
  const row = variant === 'row';

  return (
    <div
      className={
        row
          ? 'no-scrollbar -mx-1 flex snap-x snap-mandatory gap-1.5 overflow-x-auto px-1 pb-0.5'
          : 'grid grid-cols-2 gap-1.5'
      }
      role="group"
      aria-label="Failure scenarios"
    >
      {scenarios.map((s) => {
        const active = s.id === selected;
        return (
          <button
            key={s.id}
            onClick={() => {
              select(s.id);
              onSelect?.(s.id);
            }}
            aria-pressed={active}
            className={`relative snap-start overflow-hidden rounded-xl border text-left transition touch-manipulation ${
              row ? 'min-h-[64px] w-[148px] shrink-0 px-2.5 py-2' : 'px-3 py-2.5'
            } ${
              active ? 'border-white/30 bg-white/[0.08]' : 'border-white/[0.07] bg-white/[0.02] hover:border-white/20 hover:bg-white/[0.05]'
            }`}
          >
            {active && (
              <motion.span
                layoutId={`sel-glow-${variant}`}
                className="absolute inset-y-0 left-0 w-[3px]"
                style={{ background: s.color }}
              />
            )}
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[9px] tracking-[0.2em] text-white/40">{s.code}</span>
              <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${SEV[s.severity]}`} title={s.severity} />
            </div>
            <div className={`mt-0.5 font-semibold leading-tight text-white/90 ${row ? 'line-clamp-2 text-[11px]' : 'text-[11.5px]'}`}>
              {s.title}
            </div>
            {!row && <div className="mt-0.5 font-mono text-[9px] tracking-wider text-white/30">{s.phase}</div>}
          </button>
        );
      })}
    </div>
  );
}
