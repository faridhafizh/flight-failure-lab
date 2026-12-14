'use client';
import { ShieldCheck } from 'lucide-react';
import { useSim } from '@/lib/store';

const SEV_CLS = {
  LOW: 'text-green-400 border-green-400/30 bg-green-400/10',
  MED: 'text-yellow-400 border-yellow-400/30 bg-yellow-400/10',
  HIGH: 'text-orange-400 border-orange-400/30 bg-orange-400/10',
  CATASTROPHIC: 'text-red-500 border-red-500/30 bg-red-500/10',
} as const;

const OUTCOME = {
  airborne: 'FORCED DESCENT',
  crash: 'GROUND IMPACT',
  belly: 'BELLY LANDING',
  overrun: 'RUNWAY EXCURSION',
} as const;

export default function CrashStats() {
  const sc = useSim((s) => s.scenario);
  const playing = useSim((s) => s.playing);
  const { t, altFt, speedKts, vsFpm, g } = useSim((s) => s.tel);
  const T = sc.flight.duration;
  const ended = t >= T - 0.01;
  const started = t > 0.01;
  const status = playing ? '● IN PROGRESS' : ended ? '■ SEQUENCE END' : started ? '❚❚ PAUSED' : '○ STANDBY';
  const statusCls = playing ? 'text-red-400' : ended ? 'text-amber-300' : 'text-white/60';

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex items-center gap-2">
          <div className="h-2 w-2 animate-pulse rounded-full" style={{ background: sc.color }} />
          <span className="font-mono text-[10px] tracking-[0.2em] text-white/40">
            {sc.code} • {sc.phase}
          </span>
        </div>
        <span className={`rounded border px-2 py-0.5 font-mono text-[10px] tracking-widest ${SEV_CLS[sc.severity]}`}>{sc.severity}</span>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Stat label="ALTITUDE AGL" value={Math.round(altFt).toLocaleString('en-US')} unit="FT" bar={altFt / sc.flight.startAltFt} color="#22d3ee" />
        <Stat label="AIRSPEED" value={Math.round(speedKts)} unit="KTS" bar={speedKts / Math.max(1, sc.flight.startSpeedKts)} color="#fbbf24" />
        <Stat
          label="VERTICAL SPEED"
          value={`${vsFpm > 0 ? '+' : ''}${Math.round(vsFpm / 10) * 10}`}
          unit="FPM"
          bar={Math.min(1, Math.abs(vsFpm) / 12000)}
          color={vsFpm < -3000 ? '#ef4444' : '#a78bfa'}
        />
        <Stat label="LOAD FACTOR" value={g.toFixed(1)} unit="G" bar={Math.min(1, Math.abs(g - 1) / 5)} color={Math.abs(g - 1) > 1.6 ? '#ef4444' : '#34d399'} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2">
        <div>
          <div className="font-mono text-[9px] tracking-widest text-white/30">STATUS</div>
          <div className={`mt-0.5 font-mono text-[11px] font-bold tracking-widest ${statusCls}`}>{status}</div>
        </div>
        <div className="text-right">
          <div className="font-mono text-[9px] tracking-widest text-white/30">OUTCOME</div>
          <div className="mt-0.5 font-mono text-[11px] font-bold tracking-widest text-white/80">{OUTCOME[sc.flight.outcome]}</div>
        </div>
      </div>

      <p className="rounded-lg border border-white/10 bg-black/40 p-3 font-mono text-[11px] leading-relaxed text-white/70">{sc.description}</p>

      <div className="flex flex-wrap gap-1.5">
        {sc.causes.map((c) => (
          <span key={c} className="rounded-full border border-white/10 bg-white/5 px-2 py-1 text-[9px] tracking-widest text-white/45">
            {c.toUpperCase()}
          </span>
        ))}
      </div>

      <div className="flex gap-2.5 rounded-lg border border-emerald-400/20 bg-emerald-400/[0.06] p-3">
        <ShieldCheck size={15} className="mt-0.5 shrink-0 text-emerald-300" />
        <div>
          <div className="font-mono text-[9px] tracking-[0.2em] text-emerald-300/80">WHAT PREVENTS THIS</div>
          <p className="mt-1 text-[11.5px] leading-relaxed text-white/70">{sc.lesson}</p>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, unit, bar, color }: { label: string; value: string | number; unit: string; bar: number; color: string }) {
  return (
    <div className="rounded-lg border border-white/10 bg-white/[0.04] p-2.5">
      <div className="font-mono text-[9px] tracking-widest text-white/30">{label}</div>
      <div className="font-mono text-lg font-bold tabular-nums">
        {value}
        <span className="ml-1 text-[10px] text-white/40">{unit}</span>
      </div>
      <div className="mt-1 h-1 overflow-hidden rounded-full bg-white/10">
        <div className="h-full rounded-full transition-[width] duration-150" style={{ width: `${Math.max(3, Math.min(100, bar * 100))}%`, background: color }} />
      </div>
    </div>
  );
}

/** Compact live readout shown in the mobile sheet while the 3D view is visible. */
export function TelemetryStrip() {
  const { altFt, speedKts, vsFpm, g } = useSim((s) => s.tel);
  const items = [
    { label: 'ALT AGL', value: Math.round(altFt).toLocaleString('en-US'), unit: 'FT', cls: 'text-cyan-300' },
    { label: 'AIRSPEED', value: Math.round(speedKts).toLocaleString('en-US'), unit: 'KTS', cls: 'text-amber-300' },
    {
      label: 'V/S',
      value: `${vsFpm > 0 ? '+' : ''}${Math.round(vsFpm / 10) * 10}`,
      unit: 'FPM',
      cls: vsFpm < -3000 ? 'text-red-400' : 'text-violet-300',
    },
    { label: 'LOAD', value: g.toFixed(1), unit: 'G', cls: Math.abs(g - 1) > 1.6 ? 'text-red-400' : 'text-emerald-300' },
  ];
  return (
    <div className="grid grid-cols-4 gap-1.5" aria-label="Live telemetry">
      {items.map((it) => (
        <div key={it.label} className="min-w-0 rounded-lg border border-white/[0.07] bg-white/[0.03] px-1.5 py-1">
          <div className="truncate font-mono text-[8px] tracking-[0.14em] text-white/30">{it.label}</div>
          <div className={`truncate font-mono text-[10px] font-bold tabular-nums leading-tight sm:text-[11px] ${it.cls}`}>
            {it.value}
            <span className="ml-0.5 text-[7px] font-normal text-white/35 sm:text-[8px]">{it.unit}</span>
          </div>
        </div>
      ))}
    </div>
  );
}
