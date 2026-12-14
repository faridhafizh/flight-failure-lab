'use client';
import { useSim } from '@/lib/store';

const K = 2.1; // px per degree of pitch

export default function PFD() {
  const pitch = useSim((s) => s.tel.pitch);
  const roll = useSim((s) => s.tel.roll);
  const hdg = useSim((s) => s.tel.heading);
  const g = useSim((s) => s.tel.g);
  const ladder = [-30, -20, -10, 10, 20, 30];
  return (
    <div className="glass sheet-fade absolute bottom-2 left-2 w-[96px] rounded-2xl p-1.5 sm:bottom-3 sm:left-3 sm:w-[132px] sm:p-2 short:w-[96px]">
      <svg viewBox="-60 -60 120 120" className="w-full">
        <defs>
          <clipPath id="pfd-clip">
            <circle r="52" />
          </clipPath>
        </defs>
        <g clipPath="url(#pfd-clip)">
          <g transform={`rotate(${-roll}) translate(0 ${pitch * K})`}>
            <rect x="-200" y="-400" width="400" height="400" fill="#2f7fc4" />
            <rect x="-200" y="0" width="400" height="400" fill="#7a5530" />
            <line x1="-200" x2="200" y1="0" y2="0" stroke="#fff" strokeWidth="1.2" />
            {ladder.map((p) => (
              <g key={p}>
                <line x1={p % 20 === 0 ? -16 : -9} x2={p % 20 === 0 ? 16 : 9} y1={-p * K} y2={-p * K} stroke="#fff" strokeWidth="0.8" />
                {p % 20 === 0 && (
                  <text x="20" y={-p * K + 2.5} fill="#fff" fontSize="6" fontFamily="monospace">
                    {Math.abs(p)}
                  </text>
                )}
              </g>
            ))}
          </g>
        </g>
        <circle r="52" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="1.5" />
        <g transform={`rotate(${-roll})`}>
          <path d="M0,-52 l-3,-6 h6 z" fill="#fbbf24" />
        </g>
        <path d="M-26,0 h14 v5 M26,0 h-14 v5" fill="none" stroke="#fbbf24" strokeWidth="2.2" />
        <circle r="2" fill="#fbbf24" />
      </svg>
      <div className="mt-1 flex justify-between px-1 font-mono text-[8px] tracking-widest text-white/60 sm:text-[9px]">
        <span>HDG {String(Math.round(hdg) % 360).padStart(3, '0')}</span>
        <span className={Math.abs(g - 1) > 1.6 ? 'text-red-400' : ''}>{g.toFixed(1)}G</span>
      </div>
    </div>
  );
}
