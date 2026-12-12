'use client';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, Info, OctagonAlert } from 'lucide-react';
import { useSim } from '@/lib/store';

const STYLE = {
  info: { cls: 'border-cyan-400/30 bg-cyan-500/10 text-cyan-200', Icon: Info },
  caution: { cls: 'border-amber-400/40 bg-amber-500/15 text-amber-200', Icon: AlertTriangle },
  warning: { cls: 'border-red-500/50 bg-red-600/20 text-red-100', Icon: OctagonAlert },
} as const;

export default function Callouts() {
  const sc = useSim((s) => s.scenario);
  const t = useSim((s) => s.tel.t);
  const T = sc.flight.duration;
  const recent = sc.callouts
    .map((c, i) => ({ ...c, i, ts: c.at * T }))
    .filter((c) => c.ts <= t && t - c.ts < 4.5)
    .slice(-3);
  const master = recent.some((c) => c.level === 'warning' && t - c.ts < 2.2);

  return (
    <>
      {master && <div className="master-warning pointer-events-none absolute inset-0 rounded-2xl" />}
      <div className="pointer-events-none absolute inset-x-0 bottom-3 flex flex-col items-center gap-1.5 px-3">
        <AnimatePresence initial={false}>
          {recent.map((c) => {
            const { cls, Icon } = STYLE[c.level];
            return (
              <motion.div
                key={`${sc.id}-${c.i}`}
                initial={{ opacity: 0, y: 14, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.22 }}
                className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 font-mono text-[11px] font-semibold tracking-[0.14em] backdrop-blur-md ${cls}`}
              >
                <Icon size={13} />
                {c.text}
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </>
  );
}
