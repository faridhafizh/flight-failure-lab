'use client';
import dynamic from 'next/dynamic';
import { useEffect } from 'react';
import ScenarioSelector from '@/components/ScenarioSelector';
import CrashStats from '@/components/CrashStats';
import Transport from '@/components/ui/Transport';
import MobileSheet from '@/components/ui/MobileSheet';
import { simClock, useSim, type ViewMode } from '@/lib/store';

const FlightSimulator = dynamic(() => import('@/components/FlightSimulator'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center rounded-2xl border border-white/10 bg-black font-mono text-[11px] tracking-[0.3em] text-white/40">
      INITIALIZING FLIGHT SIM…
    </div>
  ),
});

const VIEW_KEYS: Record<string, ViewMode> = { '1': 'orbit', '2': 'chase', '3': 'cockpit', '4': 'cinema' };

function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.tagName === 'INPUT' && (el as HTMLInputElement).type !== 'range') return;
      const s = useSim.getState();
      if (e.code === 'Space') {
        e.preventDefault();
        s.toggle();
      } else if (e.key === 'r' || e.key === 'R') s.restart();
      else if (VIEW_KEYS[e.key]) s.setView(VIEW_KEYS[e.key]);
      else if (e.key === 'ArrowRight') s.seek(simClock.t + 0.5);
      else if (e.key === 'ArrowLeft') s.seek(simClock.t - 0.5);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

export default function Page() {
  useShortcuts();
  const scenario = useSim((s) => s.scenario);
  return (
    <main className="app-shell safe-x flex h-dvh w-full flex-col overflow-hidden bg-[#04070d] text-white md:flex-row">
      {/* Left: 3D viewport + transport (+ bottom sheet on phones) */}
      <div className="app-left safe-t relative flex min-h-0 min-w-0 flex-1 flex-col gap-2 p-2 pb-0 sm:p-3 sm:pb-0 md:gap-3 md:p-4 md:pb-4">
        <header className="flex shrink-0 items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-[10px] font-black tracking-widest text-black sm:h-9 sm:w-9 sm:text-[11px]">
              LAB
            </div>
            <div className="min-w-0">
              <div className="truncate text-[12px] font-bold tracking-[0.14em] sm:text-[13px] sm:tracking-[0.15em]">FLIGHT FAILURE LAB</div>
              <div className="hidden truncate font-mono text-[10px] tracking-widest text-white/40 lg:block">
                NEXT.JS 16 • REACT THREE FIBER • POSTPROCESSING • TAILWIND 4
              </div>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2 font-mono text-[10px]">
            <span className="hidden rounded-full border border-white/10 bg-white/5 px-2 py-1 text-white/40 lg:inline">
              SPACE ▶ · 1-4 CAM · R RESTART
            </span>
            <span className="rounded-full border border-cyan-500/20 bg-cyan-500/10 px-2 py-1 text-cyan-300">LIVE 3D</span>
          </div>
        </header>

        <div className="min-h-0 flex-1">
          <FlightSimulator />
        </div>

        <Transport />
        <MobileSheet />
      </div>

      {/* Right: panel — tablets and desktops */}
      <aside className="app-panel scroll-thin hidden w-[300px] shrink-0 flex-col gap-4 overflow-y-auto border-l border-white/10 p-3 md:flex lg:w-[400px] lg:p-4 short:w-[272px] short:gap-3 short:p-2.5">
        <section>
          <h2 className="mb-2 font-mono text-[10px] tracking-[0.25em] text-white/35">SCENARIOS</h2>
          <ScenarioSelector />
        </section>
        <section key={scenario.id}>
          <h2 className="mb-2 font-mono text-[10px] tracking-[0.25em] text-white/35">{scenario.title.toUpperCase()}</h2>
          <CrashStats />
        </section>
      </aside>
    </main>
  );
}
