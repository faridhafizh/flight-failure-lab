'use client';
import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { ChevronUp } from 'lucide-react';
import ScenarioSelector from '@/components/ScenarioSelector';
import CrashStats, { TelemetryStrip } from '@/components/CrashStats';
import { useSim } from '@/lib/store';

/**
 * Phone-only bottom sheet. The peek row keeps the scenarios + live telemetry
 * reachable; expanding it reveals the full scenario breakdown in a scroll area.
 */
export default function MobileSheet() {
  const [open, setOpen] = useState(false);
  const sc = useSim((s) => s.scenario);
  const drag = useRef<{ y: number } | null>(null);
  const suppressClickUntil = useRef(0);

  const onPointerDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    drag.current = { y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerUp = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    const dy = e.clientY - d.y;
    if (Math.abs(dy) > 18) {
      // Swipe: expand upward, collapse downward. Ignore the synthetic click.
      suppressClickUntil.current = Date.now() + 400;
      setOpen(dy < 0);
    }
  };

  return (
    <section
      aria-label="Scenarios and telemetry"
      data-open={open || undefined}
      className="app-sheet shrink-0 overflow-hidden rounded-t-2xl border border-b-0 border-white/10 bg-[#070b12] md:hidden"
      style={{ paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))' }}
    >
      <button
        type="button"
        onClick={() => {
          if (Date.now() < suppressClickUntil.current) return;
          setOpen((o) => !o);
        }}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          drag.current = null;
        }}
        aria-expanded={open}
        aria-controls="mobile-details"
        className="relative flex h-9 w-full touch-none select-none items-center justify-center gap-2 text-white/40 transition hover:text-white/70"
      >
        <span className="h-1 w-9 rounded-full bg-white/25" />
        <span className="font-mono text-[9px] tracking-[0.22em]">{sc.code} · DETAILS</span>
        <ChevronUp size={14} className={`absolute right-3 transition-transform duration-300 ${open ? 'rotate-180' : ''}`} />
      </button>

      <div className="px-2">
        <ScenarioSelector variant="row" onSelect={() => setOpen(false)} />
      </div>

      <div className="px-2.5 pt-1.5">
        <TelemetryStrip />
      </div>

      <div
        id="mobile-details"
        className={`grid transition-[grid-template-rows] duration-300 ease-out ${open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="scroll-thin mt-2 max-h-[min(30dvh,320px)] overflow-y-auto overscroll-contain border-t border-white/10 px-3 pb-2 pt-3">
            <CrashStats />
          </div>
        </div>
      </div>
    </section>
  );
}
