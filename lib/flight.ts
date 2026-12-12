import * as THREE from 'three';
import { D2R, clamp, lerp, smoothstep } from './rng';
import { groundHeight, type TerrainKind } from './terrain';
import type {
  CrashScenario,
  EffectDef,
  PartBreak,
  PartName,
  PlanId,
  Vec3,
  When,
} from './scenarios';

export const GRAVITY = 9; // scene units / s² (a bit stronger than real, reads better on screen)
export const PARTS: PartName[] = ['fwd', 'mid', 'aft', 'wingL', 'wingR', 'engL', 'engR'];

/** local-space centre of each separable section (rotation pivot after separation) */
export const PART_PIVOT: Record<PartName, THREE.Vector3> = {
  fwd: new THREE.Vector3(0, 0, 4.3),
  mid: new THREE.Vector3(0, 0, 0),
  aft: new THREE.Vector3(0, 0.2, -4.4),
  wingL: new THREE.Vector3(3.2, 0, -0.4),
  wingR: new THREE.Vector3(-3.2, 0, -0.4),
  engL: new THREE.Vector3(2.2, -0.95, 0.3),
  engR: new THREE.Vector3(-2.2, -0.95, 0.3),
};
const PART_RADIUS: Record<PartName, number> = {
  fwd: 0.9, mid: 1.0, aft: 0.8, wingL: 0.35, wingR: 0.35, engL: 0.55, engR: 0.55,
};

export const REST_GEAR_DOWN = 1.9; // plane centre above ground, wheels on the ground
export const REST_BELLY = 1.55; // resting on engine nacelles / belly
export const REST_CRASH = 1.3;

export interface Pose {
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
}
export const makePose = (): Pose => ({ pos: new THREE.Vector3(), quat: new THREE.Quaternion() });

export interface Metrics {
  altFt: number;
  speedKts: number;
  vsFpm: number;
  pitch: number;
  roll: number;
  heading: number;
  g: number;
}
export const makeMetrics = (): Metrics => ({
  altFt: 0, speedKts: 0, vsFpm: 0, pitch: 0, roll: 0, heading: 90, g: 1,
});

export interface Attitude {
  pitch: number;
  roll: number;
  yaw: number;
}

export interface FlightPlan {
  id: PlanId;
  duration: number;
  scale: number;
  terrain: TerrainKind;
  impactT: number | null;
  impactPos: THREE.Vector3;
  planePose(t: number, out: Pose): Pose;
  partPose(part: PartName, t: number, out: Pose): Pose;
  detachT(part: PartName): number | null;
  attitude(t: number, out: Attitude): Attitude;
  rates(t: number, out: Attitude): Attitude;
  velocity(t: number, out: THREE.Vector3): THREE.Vector3;
  metrics(t: number, out: Metrics): Metrics;
  gear(t: number): { main: number; nose: number };
  spoilers(t: number): number;
  engineSpool(part: 'engL' | 'engR', t: number): number;
  rat(t: number): number;
  ice(t: number): number;
  burn(t: number): number;
  shake(t: number): number;
  flash(t: number): number;
  fireWindow(part: PartName): [number, number] | null;
}

/* ------------------------------------------------------------------ */

interface Raw {
  x: number; y: number; z: number;
  pitch: number; roll: number; yaw: number;
}

const STEP = 1 / 120;
const _eul = new THREE.Euler();
const _qa = new THREE.Quaternion();
const _qb = new THREE.Quaternion();
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();

export function resolveWhen(w: When, duration: number, impactT: number | null): number {
  if (typeof w === 'number') return w * duration;
  if (w === 'impact') return impactT ?? duration * 0.98;
  return duration;
}

interface Detach {
  tD: number;
  pivotW: THREE.Vector3;
  v0: THREE.Vector3;
  Rd: THREE.Quaternion;
  axis: THREE.Vector3;
  rate: number;
  tc: number;
  pc: THREE.Vector3;
  vc: THREE.Vector3;
  rad: number;
}

interface CoreOpts {
  id: PlanId;
  T: number;
  scale: number;
  terrain: TerrainKind;
  raw: (t: number, out: Raw) => void;
  impactT: number | null;
  impactPos: THREE.Vector3;
  breaks: PartBreak[];
}

interface Core {
  N: number;
  pos: Float32Array;
  quat: Float32Array;
  ang: Float32Array;
  planePose(t: number, out: Pose): Pose;
  attitude(t: number, out: Attitude): Attitude;
  velocity(t: number, out: THREE.Vector3): THREE.Vector3;
  partPose(part: PartName, t: number, out: Pose): Pose;
  detachT(part: PartName): number | null;
}

function buildCore(o: CoreOpts): Core {
  const { T } = o;
  const N = Math.ceil(T / STEP) + 2;
  const pos = new Float32Array(N * 3);
  const quat = new Float32Array(N * 4);
  const ang = new Float32Array(N * 3);
  const raw: Raw = { x: 0, y: 0, z: 0, pitch: 0, roll: 0, yaw: 0 };
  for (let i = 0; i < N; i++) {
    o.raw(Math.min(i * STEP, T), raw);
    pos[i * 3] = raw.x; pos[i * 3 + 1] = raw.y; pos[i * 3 + 2] = raw.z;
    _eul.set(-raw.pitch * D2R, -raw.yaw * D2R, raw.roll * D2R, 'YXZ');
    _qa.setFromEuler(_eul);
    // keep neighbouring quaternions in the same hemisphere
    if (i > 0) {
      const d = _qa.x * quat[(i - 1) * 4] + _qa.y * quat[(i - 1) * 4 + 1] + _qa.z * quat[(i - 1) * 4 + 2] + _qa.w * quat[(i - 1) * 4 + 3];
      if (d < 0) _qa.set(-_qa.x, -_qa.y, -_qa.z, -_qa.w);
    }
    quat[i * 4] = _qa.x; quat[i * 4 + 1] = _qa.y; quat[i * 4 + 2] = _qa.z; quat[i * 4 + 3] = _qa.w;
    ang[i * 3] = raw.pitch; ang[i * 3 + 1] = raw.roll; ang[i * 3 + 2] = raw.yaw;
  }

  const idx = (t: number): [number, number] => {
    const f = clamp(t, 0, T) / STEP;
    const i = Math.min(Math.floor(f), N - 2);
    return [i, f - i];
  };

  const planePose = (t: number, out: Pose): Pose => {
    const [i, a] = idx(t);
    out.pos.set(
      lerp(pos[i * 3], pos[i * 3 + 3], a),
      lerp(pos[i * 3 + 1], pos[i * 3 + 4], a),
      lerp(pos[i * 3 + 2], pos[i * 3 + 5], a),
    );
    out.quat.set(
      lerp(quat[i * 4], quat[i * 4 + 4], a),
      lerp(quat[i * 4 + 1], quat[i * 4 + 5], a),
      lerp(quat[i * 4 + 2], quat[i * 4 + 6], a),
      lerp(quat[i * 4 + 3], quat[i * 4 + 7], a),
    ).normalize();
    return out;
  };

  const attitude = (t: number, out: Attitude): Attitude => {
    const [i, a] = idx(t);
    out.pitch = lerp(ang[i * 3], ang[i * 3 + 3], a);
    out.roll = lerp(ang[i * 3 + 1], ang[i * 3 + 4], a);
    out.yaw = lerp(ang[i * 3 + 2], ang[i * 3 + 5], a);
    return out;
  };

  const tmpA: Pose = makePose();
  const tmpB: Pose = makePose();
  const velocity = (t: number, out: THREE.Vector3): THREE.Vector3 => {
    const dt = 0.06;
    const t0 = Math.max(0, t - dt);
    const t1 = Math.min(T, t + dt);
    planePose(t0, tmpA);
    planePose(t1, tmpB);
    return out.copy(tmpB.pos).sub(tmpA.pos).divideScalar(Math.max(1e-4, t1 - t0));
  };

  /* ---------- separations ---------- */
  const detaches: Partial<Record<PartName, Detach>> = {};
  const pa = makePose();
  for (const b of o.breaks) {
    const tD = clamp(resolveWhen(b.at, T, o.impactT), 0.05, T);
    planePose(tD, pa);
    const Rd = pa.quat.clone();
    const pivotLocal = PART_PIVOT[b.part].clone().multiplyScalar(o.scale);
    const pivotW = pivotLocal.clone().applyQuaternion(Rd).add(pa.pos);
    const vel = velocity(Math.max(0.05, tD - 0.05), new THREE.Vector3());
    const kick = new THREE.Vector3(...(b.vel ?? [0, 0, 0])).applyQuaternion(Rd);
    const v0 = vel.multiplyScalar(0.9).add(kick);
    const spinW = new THREE.Vector3(...(b.spin ?? [0, 0, 0])).applyQuaternion(Rd);
    const rate = spinW.length();
    const axis = rate > 1e-5 ? spinW.clone().divideScalar(rate) : new THREE.Vector3(0, 1, 0);
    const rad = PART_RADIUS[b.part] * o.scale;

    // find ground contact of the pivot (ballistic arc over the real terrain)
    let tc = 14;
    let prev = 0;
    for (let tau = 0.03; tau < 14; tau += 0.025) {
      const x = pivotW.x + v0.x * tau;
      const z = pivotW.z + v0.z * tau;
      const y = pivotW.y + v0.y * tau - 0.5 * GRAVITY * tau * tau;
      const gap = y - (groundHeight(o.terrain, x, z) + rad);
      if (gap <= 0) {
        tc = tau;
        if (prev > 0 && tau > 0.06) {
          const x0 = pivotW.x + v0.x * (tau - 0.025);
          const z0 = pivotW.z + v0.z * (tau - 0.025);
          const y0 = pivotW.y + v0.y * (tau - 0.025) - 0.5 * GRAVITY * (tau - 0.025) ** 2;
          const gap0 = y0 - (groundHeight(o.terrain, x0, z0) + rad);
          tc = tau - 0.025 + 0.025 * (gap0 / Math.max(1e-5, gap0 - gap));
        }
        break;
      }
      prev = gap;
    }
    const pc = new THREE.Vector3(
      pivotW.x + v0.x * tc,
      0,
      pivotW.z + v0.z * tc,
    );
    pc.y = groundHeight(o.terrain, pc.x, pc.z) + rad;
    const vc = new THREE.Vector3(v0.x, 0, v0.z).multiplyScalar(0.55);
    detaches[b.part] = { tD, pivotW, v0, Rd, axis, rate, tc, pc, vc, rad };
  }

  const qs = new THREE.Quaternion();
  const partPose = (part: PartName, t: number, out: Pose): Pose => {
    const d = detaches[part];
    if (!d || t < d.tD) return planePose(t, out);
    const tau = t - d.tD;
    let x: number, y: number, z: number, angle: number;
    if (tau <= d.tc) {
      x = d.pivotW.x + d.v0.x * tau;
      z = d.pivotW.z + d.v0.z * tau;
      y = d.pivotW.y + d.v0.y * tau - 0.5 * GRAVITY * tau * tau;
      angle = d.rate * tau;
    } else {
      const s = tau - d.tc;
      const f = (1 - Math.exp(-3 * s)) / 3;
      x = d.pc.x + d.vc.x * f;
      z = d.pc.z + d.vc.z * f;
      y = groundHeight(o.terrain, x, z) + d.rad;
      angle = d.rate * (d.tc + ((1 - Math.exp(-2.5 * s)) / 2.5) * 0.5);
    }
    qs.setFromAxisAngle(d.axis, angle);
    out.quat.copy(qs).multiply(d.Rd);
    const pl = _v2.copy(PART_PIVOT[part]).multiplyScalar(o.scale).applyQuaternion(out.quat);
    out.pos.set(x - pl.x, y - pl.y, z - pl.z);
    return out;
  };

  const detachT = (part: PartName) => detaches[part]?.tD ?? null;

  return { N, pos, quat, ang, planePose, attitude, velocity, partPose, detachT };
}

/* ------------------------------------------------------------------ */

function collectWindows(effects: EffectDef[], plan: PlanId, T: number, impactT: number | null) {
  const windows: Partial<Record<PartName, [number, number]>> = {};
  for (const e of effects) {
    if (e.kind !== 'fire' || (e.plan ?? 'main') !== plan) continue;
    const a = resolveWhen(e.from, T, impactT);
    const b = resolveWhen(e.to ?? 'end', T, impactT);
    const w = windows[e.part];
    windows[e.part] = w ? [Math.min(w[0], a), Math.max(w[1], b)] : [a, b];
  }
  return windows;
}

export function buildMainPlan(sc: CrashScenario): FlightPlan {
  const f = sc.flight;
  const ph = sc.physics;
  const T = f.duration;
  const terrain = f.terrain;
  const H = (x: number, z: number) => groundHeight(terrain, x, z);

  const ground = f.outcome !== 'airborne';
  const uNom = f.impactAt ?? 1;
  const rest0 = f.gear === 'up' ? REST_BELLY : REST_GEAR_DOWN;
  const x0 = f.startX ?? 0;

  const a = clamp((ph.speedLoss / 100) * 0.85, 0, 0.85);
  const sz = (w: number) => (w - (a * w * w) / 2) / (1 - a / 2);
  const dsz = (w: number) => (1 - a * w) / (1 - a / 2);

  const xAt = (u: number) =>
    x0 + (f.lateral ?? 0) * smoothstep(0, 1, u / uNom) + (f.sway ?? 0) * Math.sin(u * T * 0.7);
  const zPre = (u: number) => f.startZ + f.travel * sz(Math.min(u / uNom, 1));

  const xNom = xAt(uNom);
  const zNom = zPre(uNom);
  const hGroundNom = H(xNom, zNom) + rest0;
  const hEnd = f.h0 * (1 - ph.altitudeDrop / 100);
  const hFree = (u: number) =>
    ground
      ? f.h0 + (hGroundNom - f.h0) * Math.pow(Math.max(0, u / uNom), f.curve)
      : f.h0 + (hEnd - f.h0) * Math.pow(u, f.curve);
  const yPre = (u: number) => {
    const x = xAt(u);
    const z = zPre(u);
    return Math.max(hFree(u), H(x, z) + rest0);
  };

  /* ---- ground contact (numeric: terrain can rise into the flight path) ---- */
  let impactU: number | null = null;
  if (ground) {
    const hit = (u: number) => hFree(u) <= H(xAt(u), zPre(u)) + rest0 + 1e-3;
    const N = 1600;
    let found = false;
    for (let i = 1; i <= N; i++) {
      const u = i / N;
      if (hit(u)) {
        let lo = (i - 1) / N;
        let hi = u;
        for (let k = 0; k < 14; k++) {
          const mid = (lo + hi) / 2;
          if (hit(mid)) hi = mid;
          else lo = mid;
        }
        impactU = hi;
        found = true;
        break;
      }
    }
    if (!found) impactU = uNom;
  }
  const impactT = impactU != null ? impactU * T : null;
  const zI = impactU != null ? zPre(impactU) : 0;
  const xI = impactU != null ? xAt(impactU) : 0;
  const vI = impactU != null ? (f.travel * dsz(Math.min(impactU / uNom, 1))) / (uNom * T) : 0;
  const tail = impactU != null ? (1 - impactU) * T : 1;
  const slide = f.slide;
  const pExp = slide > 0 ? clamp((vI * tail) / slide, 1.05, 6) : 1;
  const rest = f.rest ?? { pitch: 0, roll: 0, yaw: 0 };
  const settle = f.settle ?? 6;

  /* ---- attitude ---- */
  const attPre = (u: number, o: Attitude) => {
    const uc = Math.min(u / uNom, 1.25);
    const s = u * T;
    let pitch = 0;
    let roll = 0;
    let yaw = 0;
    switch (f.maneuver) {
      case 'glide': {
        pitch = ph.pitch * smoothstep(0, 0.55, uc) + 0.7 * Math.sin(s * 1.3);
        roll = ph.roll * smoothstep(0.08, 1, uc) + 2.2 * Math.sin(s * 0.8);
        yaw = ph.yaw * smoothstep(0, 1, uc);
        break;
      }
      case 'approach': {
        const k = smoothstep(0.55, 1, uc);
        pitch = lerp(f.approachPitch ?? -3, f.flare ?? ph.pitch, k) + 0.5 * Math.sin(s * 1.7);
        roll = ph.roll * smoothstep(0.3, 1, uc) + 1.6 * Math.sin(s * 1.1) * (1 - k * 0.8);
        yaw = ph.yaw * smoothstep(0.5, 1, uc);
        break;
      }
      case 'stall': {
        const k1 = smoothstep(0, 0.38, uc);
        const k2 = smoothstep(0.38, 0.62, uc);
        const k3 = smoothstep(0.4, 1, uc);
        const buffet = smoothstep(0.18, 0.4, uc) * (1 - k2);
        pitch = 22 * k1 * (1 - k2) + ph.pitch * k2 + 2.2 * buffet * Math.sin(s * 15);
        roll = 3 * Math.sin(s * 1.1) * (1 - k2) + ph.roll * smoothstep(0.38, 0.58, uc) + 9 * k3 * Math.sin(s * 3.4);
        yaw = ph.yaw * k2 + (f.spinTurns ?? 0) * 360 * Math.pow(k3, 1.2);
        break;
      }
      case 'shake': {
        const ub = f.onset ?? 0.4;
        const post = smoothstep(ub, 1, uc);
        const A = (2.5 + 11 * smoothstep(0, 0.34, uc)) * (1 - 0.5 * post);
        roll = A * (0.8 * Math.sin(s * 5.3) + 0.5 * Math.sin(s * 8.9 + 1.3)) + ph.roll * post;
        pitch = A * 0.55 * Math.sin(s * 6.7 + 0.8) + ph.pitch * post;
        yaw = A * 0.25 * Math.sin(s * 3.1) + ph.yaw * post;
        break;
      }
      case 'dive': {
        pitch = ph.pitch * smoothstep(0.15, 0.85, uc) + 5 * smoothstep(0.82, 0.97, uc);
        roll = ph.roll * smoothstep(0.55, 0.97, uc) + 1.5 * Math.sin(s * 1.2);
        yaw = ph.yaw * uc;
        break;
      }
      case 'roll': {
        const u0 = f.onset ?? 0.3;
        const k = smoothstep(u0, 0.9, uc);
        const dt0 = Math.max(0, uc - u0) * T;
        const bump = 28 * Math.exp(-dt0 * 2.5) * Math.sin(dt0 * 6);
        roll = 2.5 * Math.sin(s * 0.9) * (1 - smoothstep(u0 - 0.02, u0, uc)) + ph.roll * Math.pow(k, 1.15) + bump;
        pitch = 1.0 * Math.sin(s * 1.3) + ph.pitch * smoothstep(u0 + 0.02, 0.85, uc);
        yaw = ph.yaw * smoothstep(u0, 1, uc);
        break;
      }
      case 'flutter': {
        const ub = f.onset ?? 0.6;
        const wob = 3 + 10 * smoothstep(0.35, 0.9, uc);
        roll = wob * Math.sin(s * 1.9) + ph.roll * smoothstep(ub, 1, uc);
        pitch =
          ph.pitch * smoothstep(0.3, 1, uc) * 0.85 +
          2.5 * smoothstep(0.1, 0.5, uc) * (1 - smoothstep(0.5, 0.62, uc)) +
          1.0 * Math.sin(s * 2.7) * smoothstep(0.3, 0.9, uc);
        yaw = ph.yaw * smoothstep(ub, 1, uc);
        break;
      }
    }
    o.pitch = pitch; o.roll = roll; o.yaw = yaw;
    return o;
  };

  const aI: Attitude = { pitch: 0, roll: 0, yaw: 0 };
  if (impactU != null) attPre(impactU, aI);
  const aTmp: Attitude = { pitch: 0, roll: 0, yaw: 0 };

  const restPost = (tt: number) => {
    switch (f.outcome) {
      case 'overrun': return REST_GEAR_DOWN;
      case 'belly':
        return f.gear === 'collapse'
          ? lerp(REST_GEAR_DOWN, REST_BELLY, 1 - Math.exp(-tt * 9))
          : REST_BELLY;
      default: return lerp(rest0, REST_CRASH, 1 - Math.exp(-tt * 10));
    }
  };

  const raw = (t: number, out: Raw) => {
    const u = clamp(t / T);
    if (impactU == null || u <= impactU) {
      out.x = xAt(u);
      out.z = zPre(u);
      out.y = yPre(u);
      attPre(u, aTmp);
      out.pitch = aTmp.pitch; out.roll = aTmp.roll; out.yaw = aTmp.yaw;
      return;
    }
    const w = clamp((u - impactU) / (1 - impactU));
    const tt = (u - impactU) * T;
    out.z = zI + slide * (1 - Math.pow(1 - w, pExp));
    out.x = xI + (f.veer ?? 0) * (1 - (1 - w) * (1 - w));
    const bounce = f.outcome === 'crash' ? 0 : (f.outcome === 'overrun' ? 0.1 : 0.22) * Math.exp(-tt * 5) * Math.abs(Math.sin(tt * 11));
    out.y = H(out.x, out.z) + restPost(tt) + bounce;
    const q = 1 - Math.exp(-tt * settle);
    const shock = f.outcome === 'crash' ? 1 : 0.35;
    out.pitch = lerp(aI.pitch, rest.pitch, q) + 5 * shock * Math.exp(-tt * 4) * Math.sin(tt * 14);
    out.roll = lerp(aI.roll, rest.roll, q) + 5 * shock * Math.exp(-tt * 3.5) * Math.sin(tt * 16);
    out.yaw = aI.yaw + rest.yaw * q;
  };

  const impactPos = new THREE.Vector3();
  if (impactU != null) impactPos.set(xI, H(xI, zI), zI);

  const core = buildCore({
    id: 'main', T, scale: 1, terrain, raw, impactT, impactPos, breaks: sc.breaks,
  });

  /* ---- derived metric tables (altitude AGL, speed, vertical speed, g) ---- */
  const N = core.N;
  const altAgl = new Float32Array(N);
  const agl0 = Math.max(1, f.h0 - H(x0, f.startZ) - rest0);
  for (let i = 0; i < N; i++) {
    const x = core.pos[i * 3], y = core.pos[i * 3 + 1], z = core.pos[i * 3 + 2];
    altAgl[i] = (Math.max(0, y - H(x, z) - rest0) / agl0) * f.startAltFt;
  }
  const speedU = new Float32Array(N);
  const vsU = new Float32Array(N);
  const k = 8; // 8 samples ≈ 0.067 s
  for (let i = 0; i < N; i++) {
    const i0 = Math.max(0, i - k);
    const i1 = Math.min(N - 1, i + k);
    const dt = (i1 - i0) * STEP;
    const dx = core.pos[i1 * 3] - core.pos[i0 * 3];
    const dy = core.pos[i1 * 3 + 1] - core.pos[i0 * 3 + 1];
    const dz = core.pos[i1 * 3 + 2] - core.pos[i0 * 3 + 2];
    speedU[i] = Math.hypot(dx, dy, dz) / dt;
    vsU[i] = ((altAgl[i1] - altAgl[i0]) / dt) * 60 * (T / f.realSeconds);
  }
  const v0 = Math.max(1e-3, speedU[0] > 0.01 ? speedU[0] : speedU[Math.min(10, N - 1)]);

  const sample = (arr: Float32Array, t: number) => {
    const fIdx = clamp(t, 0, T) / STEP;
    const i = Math.min(Math.floor(fIdx), N - 2);
    return lerp(arr[i], arr[i + 1], fIdx - i);
  };
  const att: Attitude = { pitch: 0, roll: 0, yaw: 0 };
  const shakeAt = (t: number) => {
    const u = clamp(t / T);
    const uc = Math.min(u / uNom, 1);
    let s = 0;
    switch (f.maneuver) {
      case 'shake': s += 0.25 + 0.6 * smoothstep(0, 0.4, uc); break;
      case 'stall': s += 0.5 * smoothstep(0.15, 0.4, uc) * (1 - smoothstep(0.4, 0.6, uc)) + 0.35 * smoothstep(0.4, 1, uc); break;
      case 'flutter': s += 0.12 + 0.35 * smoothstep(0.5, 1, uc); break;
      case 'dive': s += 0.05 + 0.15 * smoothstep(0.7, 1, uc); break;
      default: s += 0.04;
    }
    if (impactT != null && t > impactT) s += Math.exp(-(t - impactT) * 2.2);
    for (const bt of breakTimes) if (t > bt && bt < (impactT ?? T)) s += 0.7 * Math.exp(-(t - bt) * 3);
    return clamp(s, 0, 1.3);
  };

  // Synthetic load factor: buffet / turbulence / structural shocks (the playback is time-compressed,
  // so differentiating the kinematic path would give meaningless accelerations).
  const loadFactor = (t: number) => {
    const sh = shakeAt(t);
    let g = 1 + sh * (2.2 * Math.sin(t * 11) + 1.1 * Math.sin(t * 23.7));
    if (impactT != null && t > impactT) g += (f.outcome === 'crash' ? 5.5 : 2.2) * Math.exp(-(t - impactT) * 4);
    return clamp(g, -2.5, 9);
  };
  const metrics = (t: number, out: Metrics) => {
    core.attitude(t, att);
    out.altFt = sample(altAgl, t);
    out.speedKts = (sample(speedU, t) / v0) * f.startSpeedKts;
    out.vsFpm = sample(vsU, t);
    out.pitch = att.pitch;
    out.roll = att.roll;
    out.heading = (((90 + att.yaw) % 360) + 360) % 360;
    out.g = loadFactor(t);
    return out;
  };

  const rates = (t: number, out: Attitude) => {
    const a0 = core.attitude(Math.max(0, t - 0.1), { pitch: 0, roll: 0, yaw: 0 });
    const a1 = core.attitude(Math.min(T, t + 0.1), { pitch: 0, roll: 0, yaw: 0 });
    const dt = Math.max(1e-3, Math.min(T, t + 0.1) - Math.max(0, t - 0.1));
    out.pitch = (a1.pitch - a0.pitch) / dt;
    out.roll = (a1.roll - a0.roll) / dt;
    out.yaw = (a1.yaw - a0.yaw) / dt;
    return out;
  };

  const flashEvents: [number, number][] = [];
  for (const e of sc.effects) {
    if (e.kind === 'burst' && (e.flash ?? 0) > 0 && (e.plan ?? 'main') === 'main') {
      flashEvents.push([resolveWhen(e.at, T, impactT), e.flash ?? 0]);
    }
  }
  const breakTimes = sc.breaks.map((b) => resolveWhen(b.at, T, impactT));
  const fireWin = collectWindows(sc.effects, 'main', T, impactT);

  const burnStart = fireWin.mid?.[0] ?? fireWin.engL?.[0] ?? fireWin.fwd?.[0] ?? fireWin.engR?.[0] ?? null;

  return {
    id: 'main',
    duration: T,
    scale: 1,
    terrain,
    impactT,
    impactPos,
    planePose: core.planePose,
    partPose: core.partPose,
    detachT: core.detachT,
    attitude: core.attitude,
    rates,
    velocity: core.velocity,
    metrics,
    gear(t) {
      if (f.gear === 'up') return { main: 0, nose: 0 };
      if (f.gear === 'down') return { main: 1, nose: 1 };
      if (impactT == null || t < impactT) return { main: 1, nose: 1 };
      return { main: 1 - 0.75 * smoothstep(0, 0.35, t - impactT), nose: 1 - 0.7 * smoothstep(0, 0.45, t - impactT) };
    },
    spoilers(t) {
      if (impactT == null || (f.outcome !== 'belly' && f.outcome !== 'overrun')) return 0;
      return smoothstep(0, 0.4, t - impactT);
    },
    engineSpool(part, t) {
      const fu = part === 'engL' ? sc.engineOut?.engL : sc.engineOut?.engR;
      let s = 1;
      if (fu != null && t >= fu * T) s = Math.max(0.14, 1 - (t - fu * T) / 2.4);
      if (impactT != null && t > impactT) s *= Math.exp(-(t - impactT) * 2.2);
      return s;
    },
    rat(t) {
      return sc.rat == null ? 0 : smoothstep(sc.rat * T, sc.rat * T + 1.2, t);
    },
    ice(t) {
      return sc.ice ? smoothstep(sc.ice[0] * T, sc.ice[1] * T, t) : 0;
    },
    burn(t) {
      return burnStart == null ? 0 : clamp((t - burnStart) / 3.5) * 0.85;
    },
    shake: shakeAt,
    flash(t) {
      let m = 0;
      for (const [te, st] of flashEvents) if (t >= te) m = Math.max(m, st * Math.exp(-(t - te) * 7));
      return m;
    },
    fireWindow(part) {
      return fireWin[part] ?? null;
    },
  };
}

/** The second aircraft of the mid-air collision scenario. */
export function buildTrafficPlan(sc: CrashScenario, main: FlightPlan): FlightPlan | null {
  const td = sc.traffic;
  if (!td) return null;
  const T = main.duration;
  const tc = td.collideAt * T;
  const mp = makePose();
  main.planePose(tc, mp);
  const C = mp.pos.clone().add(new THREE.Vector3(...(td.offset as Vec3)));
  const raw = (t: number, out: Raw) => {
    out.x = C.x + td.speed * (tc - t);
    out.y = C.y - 1.0 * (tc - t);
    out.z = C.z;
    out.pitch = 3; out.roll = 0; out.yaw = 90;
  };
  const core = buildCore({
    id: 'traffic', T, scale: td.scale, terrain: main.terrain, raw,
    impactT: null, impactPos: new THREE.Vector3(), breaks: td.breaks,
  });
  // pitch 3 / yaw +90 (nose turned right) = nose pointing toward -X, i.e. crossing the main aircraft's path
  const fireWin = collectWindows(sc.effects, 'traffic', T, null);
  return {
    id: 'traffic',
    duration: T,
    scale: td.scale,
    terrain: main.terrain,
    impactT: null,
    impactPos: new THREE.Vector3(),
    planePose: core.planePose,
    partPose: core.partPose,
    detachT: core.detachT,
    attitude: core.attitude,
    rates: (_t, out) => { out.pitch = 0; out.roll = 0; out.yaw = 0; return out; },
    velocity: core.velocity,
    metrics: (_t, out) => out,
    gear: () => ({ main: 0, nose: 0 }),
    spoilers: () => 0,
    engineSpool: (_p, t) => (t < tc ? 1 : Math.max(0, 1 - (t - tc) * 0.8)),
    rat: () => 0,
    ice: () => 0,
    burn: (t) => clamp((t - tc) / 3.5) * 0.85,
    shake: () => 0,
    flash: () => 0,
    fireWindow: (p) => fireWin[p] ?? null,
  };
}
