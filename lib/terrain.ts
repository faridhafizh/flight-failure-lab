import { clamp, hash2, lerp, smoothstep } from './rng';

export type TerrainKind = 'airport' | 'field' | 'hills' | 'mountain';

export const RUNWAY = { halfWidth: 7.5, z0: -140, z1: 560 };
export const EMAS = { z0: 572, length: 64, halfWidth: 10 };
export const PEAK = { x: 0, z: 520, radius: 270, height: 125 };

function vnoise(x: number, z: number) {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const xf = x - xi;
  const zf = z - zi;
  const u = xf * xf * (3 - 2 * xf);
  const v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi);
  const b = hash2(xi + 1, zi);
  const c = hash2(xi, zi + 1);
  const d = hash2(xi + 1, zi + 1);
  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}

export function fbm(x: number, z: number, oct = 5) {
  let amp = 0.5;
  let f = 1;
  let sum = 0;
  let norm = 0;
  for (let i = 0; i < oct; i++) {
    sum += vnoise(x * f, z * f) * amp;
    norm += amp;
    amp *= 0.5;
    f *= 2.03;
  }
  return sum / norm;
}

function ridged(x: number, z: number, oct = 4) {
  let amp = 0.5;
  let f = 1;
  let sum = 0;
  let norm = 0;
  for (let i = 0; i < oct; i++) {
    const n = 1 - Math.abs(vnoise(x * f, z * f) * 2 - 1);
    sum += n * n * amp;
    norm += amp;
    amp *= 0.5;
    f *= 2.1;
  }
  return sum / norm;
}

const rectDist = (x: number, z: number, x0: number, x1: number, z0: number, z1: number) =>
  Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));

function hills(x: number, z: number, amp: number) {
  const n = fbm(x * 0.0042 + 3.1, z * 0.0042 - 1.7);
  return Math.pow(n, 1.7) * amp * 2.4 + ridged(x * 0.0125, z * 0.0125) * amp * 0.18;
}

/** Analytic ground height. Used by the mesh, the flight model and the particles (single source of truth). */
export function groundHeight(kind: TerrainKind, x: number, z: number): number {
  switch (kind) {
    case 'airport': {
      const d = rectDist(x, z, -24, 24, RUNWAY.z0 - 140, EMAS.z0 + EMAS.length + 160);
      let h = hills(x, z, 36) * smoothstep(70, 320, d);
      const ex = 1 - smoothstep(EMAS.halfWidth, EMAS.halfWidth + 3, Math.abs(x));
      const ez =
        smoothstep(EMAS.z0, EMAS.z0 + 3, z) *
        (1 - smoothstep(EMAS.z0 + EMAS.length, EMAS.z0 + EMAS.length + 3, z));
      h -= 0.6 * ex * ez;
      return h;
    }
    case 'field': {
      const d = rectDist(x, z, -150, 150, -500, 1500);
      const m = smoothstep(90, 450, d);
      return hills(x, z, 44) * m + (fbm(x * 0.05, z * 0.05) - 0.5) * 0.5 * (1 - m);
    }
    case 'mountain': {
      const d = rectDist(x, z, -70, 70, -500, 60);
      const base = hills(x, z, 26) * smoothstep(60, 420, d);
      const dd = Math.hypot((x - PEAK.x) * 0.85, z - PEAK.z);
      const p = Math.pow(clamp(1 - dd / PEAK.radius), 1.35) * PEAK.height;
      const rough = (ridged(x * 0.02, z * 0.02) - 0.4) * 0.35 * p;
      return base + p + rough * smoothstep(5, 40, p);
    }
    case 'hills':
    default:
      return hills(x, z, 30);
  }
}
