'use client';
import dynamic from 'next/dynamic';
import { useEffect } from 'react';
import ScenarioSelector from '@/components/ScenarioSelector';
import CrashStats from '@/components/CrashStats';
import Transport from '@/components/ui/Transport';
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
    <main className="flex h-dvh w-screen flex-col overflow-hidden bg-[#04070d] text-white lg:flex-row">
      {/* Left: 3D */}
      <div className="relative flex min-h-0 flex-1 flex-col gap-3 p-3 lg:p-4">
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-[11px] font-black tracking-widest text-black">LAB</div>
            <div>
              <div className="text-[13px] font-bold tracking-[0.15em]">FLIGHT FAILURE LAB</div>
              <div className="font-mono text-[10px] tracking-widest text-white/40">NEXT.JS 16 • REACT THREE FIBER • POSTPROCESSING • TAILWIND 4</div>
            </div>
          </div>
          <div className="hidden items-center gap-2 font-mono text-[10px] md:flex">
            <span className="rounded-full border border-white/10 bg-white/5 px-2 py-1 text-white/40">SPACE ▶ · 1-4 CAM · R RESTART</span>
            <span className="rounded-full border border-cyan-500/20 bg-cyan-500/10 px-2 py-1 text-cyan-300">LIVE 3D</span>
          </div>
        </header>

        <div className="min-h-[46vh] flex-1 lg:min-h-0">
          <FlightSimulator />
        </div>

        <Transport />
      </div>

      {/* Right: panel */}
      <aside className="scroll-thin flex max-h-[42vh] w-full shrink-0 flex-col gap-4 overflow-y-auto border-t border-white/10 p-3 lg:max-h-none lg:w-[400px] lg:border-l lg:border-t-0 lg:p-4">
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
