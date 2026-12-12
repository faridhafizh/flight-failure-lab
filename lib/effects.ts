import * as THREE from 'three';
import { makePose, resolveWhen, type FlightPlan } from './flight';
import type { CrashScenario, EffectDef, PartName, PlanId } from './scenarios';

export interface EmitterSpec {
  plan: PlanId;
  /** 'world' = `offset` is a world position */
  anchor: PartName | 'world';
  offset: THREE.Vector3;
  count: number;
  life: number;
  from: number;
  to: number;
  burst: boolean;
  vel: THREE.Vector3;
  velRand: number;
  /** y-squash of the random velocity (0 = purely horizontal spray) */
  flat: number;
  gravity: number;
  drag: number;
  spread: number;
  size0: number;
  size1: number;
  c0: THREE.Color;
  c1: THREE.Color;
  a0: number;
  a1: number;
  blend: 'add' | 'normal';
  rot: number;
  seed: number;
}

export interface DebrisSpec {
  at: number;
  origin: THREE.Vector3;
  count: number;
  speed: number;
  up: number;
  seed: number;
}

export interface ShockSpec {
  at: number;
  pos: THREE.Vector3;
  fireball: boolean;
  big: boolean;
}

export interface EffectsBundle {
  emitters: EmitterSpec[];
  debris: DebrisSpec[];
  shocks: ShockSpec[];
}

const C = (hex: string, k = 1) => new THREE.Color(hex).multiplyScalar(k);
let seedCounter = 1;

function base(over: Partial<EmitterSpec> & Pick<EmitterSpec, 'plan' | 'anchor' | 'from' | 'to'>): EmitterSpec {
  return {
    offset: new THREE.Vector3(),
    count: 40,
    life: 1,
    burst: false,
    vel: new THREE.Vector3(),
    velRand: 1,
    flat: 1,
    gravity: 0,
    drag: 0,
    spread: 0.1,
    size0: 1,
    size1: 2,
    c0: C('#ffffff'),
    c1: C('#ffffff'),
    a0: 1,
    a1: 0,
    blend: 'normal',
    rot: 0.5,
    seed: seedCounter++ * 17.31,
    ...over,
  };
}

const v3 = (a?: [number, number, number]) => new THREE.Vector3(...(a ?? [0, 0, 0]));

function worldAt(plan: FlightPlan, part: PartName, offset: THREE.Vector3, t: number) {
  const p = makePose();
  plan.partPose(part, t, p);
  return offset.clone().multiplyScalar(plan.scale).applyQuaternion(p.quat).add(p.pos);
}

export function buildEffects(sc: CrashScenario, main: FlightPlan, traffic: FlightPlan | null): EffectsBundle {
  seedCounter = 1;
  const T = main.duration;
  const iT = main.impactT;
  const out: EffectsBundle = { emitters: [], debris: [], shocks: [] };
  const planeOf = (id: PlanId | undefined) => (id === 'traffic' && traffic ? traffic : main);

  /* wingtip vortices on every flying aircraft */
  const addTrails = (plan: FlightPlan) => {
    const end = plan.impactT != null ? plan.impactT : T;
    (['wingL', 'wingR'] as const).forEach((part) => {
      const x = part === 'wingL' ? 5.75 : -5.75;
      const detach = plan.detachT(part);
      out.emitters.push(
        base({
          plan: plan.id, anchor: part, offset: new THREE.Vector3(x, 0.62, -2.15), count: 150, life: 1.7,
          from: 0, to: Math.min(end, detach ?? end), vel: v3([0, 0, 0]), velRand: 0.35, drag: 0.6, spread: 0.05,
          size0: 0.35, size1: 1.0, c0: C('#ffffff'), c1: C('#dfe9f5'), a0: 0.2, a1: 0, rot: 0.2,
        }),
      );
    });
  };
  addTrails(main);
  if (traffic) addTrails(traffic);

  const flame = (e: Extract<EffectDef, { kind: 'fire' }>) => {
    const plan = planeOf(e.plan);
    const k = e.size ?? 1;
    const from = resolveWhen(e.from, T, iT);
    const to = resolveWhen(e.to ?? 'end', T, iT);
    const common = { plan: plan.id, anchor: e.part, offset: v3(e.offset), from, to } as const;
    out.emitters.push(
      base({
        ...common, count: Math.round(80 * k), life: 0.5, vel: v3([0, 0.5, -5]), velRand: 1.6, gravity: -4, drag: 0.6,
        spread: 0.18 * k, size0: 1.4 * k, size1: 0.35 * k, c0: C('#ff9a2e', 2.6), c1: C('#ff3a00', 1.1), a0: 0.95, a1: 0,
        blend: 'add',
      }),
      base({
        ...common, count: Math.round(40 * k), life: 0.3, vel: v3([0, 0.2, -3]), velRand: 0.8, gravity: -2, drag: 0.6,
        spread: 0.08 * k, size0: 0.75 * k, size1: 0.2 * k, c0: C('#fff0b0', 3.4), c1: C('#ffb347', 1.8), a0: 1, a1: 0,
        blend: 'add',
      }),
    );
  };

  const smoke = (e: Extract<EffectDef, { kind: 'smoke' }>) => {
    const plan = planeOf(e.plan);
    const k = e.size ?? 1;
    const dark = e.dark ?? 0.6;
    const from = resolveWhen(e.from, T, iT);
    const to = resolveWhen(e.to ?? 'end', T, iT);
    const c0 = C('#a4a9b0').lerp(C('#0c0c0e'), dark);
    const c1 = C('#c3c7cd').lerp(C('#3a3836'), dark);
    out.emitters.push(
      base({
        plan: plan.id, anchor: e.part, offset: v3(e.offset), from, to,
        count: Math.round(90 * Math.min(k, 1.6)), life: 3.6, vel: v3([0, 0.6, -1]), velRand: 0.9, gravity: -0.9, drag: 0.7,
        spread: 0.2 * k, size0: 0.9 * k, size1: 5 * k, c0, c1, a0: 0.55, a1: 0, blend: 'normal',
      }),
    );
  };

  const sparks = (e: Extract<EffectDef, { kind: 'sparks' }>) => {
    out.emitters.push(
      base({
        plan: 'main', anchor: e.part, offset: v3(e.offset), from: resolveWhen(e.from, T, iT), to: resolveWhen(e.to ?? 'end', T, iT),
        count: 80, life: 0.6, vel: v3([0, 2.5, -9]), velRand: 6, gravity: 16, drag: 0.3, spread: 0.2,
        size0: 0.13, size1: 0.04, c0: C('#ffe0a8', 2.6), c1: C('#ff5a10', 1.2), a0: 1, a1: 0, blend: 'add',
      }),
    );
  };

  const spray = (e: Extract<EffectDef, { kind: 'spray' }>) => {
    const tone = {
      water: { c0: C('#dce9f7'), c1: C('#b6c9dc'), a: 0.34, s0: 0.9, s1: 3.4, g: 4, vy: 3.5 },
      dust: { c0: C('#a4957e'), c1: C('#7e7261'), a: 0.42, s0: 1.2, s1: 6.5, g: -0.3, vy: 2.2 },
      snow: { c0: C('#f4f9ff'), c1: C('#d4e2ee'), a: 0.45, s0: 1.0, s1: 5.5, g: -0.2, vy: 2.2 },
    }[e.tone];
    out.emitters.push(
      base({
        plan: 'main', anchor: e.part, offset: v3(e.offset), from: resolveWhen(e.from, T, iT), to: resolveWhen(e.to ?? 'end', T, iT),
        count: 90, life: 1.7, vel: v3([0, tone.vy, -3]), velRand: 2.4, gravity: tone.g, drag: 0.9, spread: 0.3,
        size0: tone.s0, size1: tone.s1, c0: tone.c0, c1: tone.c1, a0: tone.a, a1: 0, blend: 'normal',
      }),
    );
  };

  const burst = (e: Extract<EffectDef, { kind: 'burst' }>) => {
    const plan = planeOf(e.plan);
    const t = resolveWhen(e.at, T, iT);
    const pos = worldAt(plan, e.part ?? 'mid', v3(e.offset), t);
    const common = { plan: plan.id, anchor: 'world' as const, offset: pos, from: t, to: t + 0.14, burst: true };
    if (e.fireball) {
      out.emitters.push(
        base({
          ...common, count: 80, life: 1.4, vel: v3([0, 5, 0]), velRand: 13, flat: 0.8, gravity: -3, drag: 1.4,
          size0: 3, size1: 12, c0: C('#ffd27a', 2.6), c1: C('#ff4a00', 1.2), a0: 1, a1: 0, blend: 'add',
        }),
        base({
          ...common, count: 70, life: 5, vel: v3([0, 5, 0]), velRand: 8, flat: 0.9, gravity: -1.6, drag: 1.1,
          size0: 3, size1: 15, c0: C('#2b2622'), c1: C('#807a74'), a0: 0.72, a1: 0, blend: 'normal',
        }),
        base({
          ...common, count: 90, life: 1.3, vel: v3([0, 6, 0]), velRand: 24, flat: 0.9, gravity: 14, drag: 0.4,
          size0: 0.3, size1: 0.08, c0: C('#ffe4ad', 3), c1: C('#ff6a1a', 1.4), a0: 1, a1: 0, blend: 'add',
        }),
      );
    }
    if (e.dust) {
      const col = {
        dust: [C('#8f816e'), C('#b3a58f'), 0.55],
        snow: [C('#f1f7fc'), C('#d3e1ee'), 0.55],
        smoke: [C('#dfe6ee'), C('#b9c3cd'), 0.45],
      }[e.dust] as [THREE.Color, THREE.Color, number];
      out.emitters.push(
        base({
          ...common, count: 100, life: 3.2, vel: v3([0, 1.5, 0]), velRand: 10, flat: 0.28, gravity: -0.2, drag: 1.2,
          size0: 2.2, size1: 11, c0: col[0], c1: col[1], a0: col[2], a1: 0, blend: 'normal',
        }),
      );
    }
    if (e.vapor) {
      out.emitters.push(
        base({
          ...common, count: 50, life: 2.2, vel: v3([0, 0, 0]), velRand: 6, flat: 1, gravity: 0, drag: 1.2,
          size0: 2, size1: 9, c0: C('#ffffff'), c1: C('#dfe8f2'), a0: 0.5, a1: 0, blend: 'normal',
        }),
      );
    }
    if (e.feathers) {
      out.emitters.push(
        base({
          ...common, count: 34, life: 2, vel: v3([0, 1, -4]), velRand: 5, flat: 1, gravity: 1.2, drag: 1.1,
          size0: 0.22, size1: 0.16, c0: C('#f4f1ea'), c1: C('#bdb6a8'), a0: 0.95, a1: 0, blend: 'normal', rot: 4,
        }),
      );
    }
    if (e.debris) out.debris.push({ at: t, origin: pos, count: e.debris, speed: e.fireball ? 17 : 12, up: 7, seed: seedCounter++ * 3.7 });
    if (e.shock || e.fireball) out.shocks.push({ at: t, pos, fireball: !!e.fireball, big: !!e.shock });
  };

  for (const e of sc.effects) {
    if (e.kind === 'fire') flame(e);
    else if (e.kind === 'smoke') smoke(e);
    else if (e.kind === 'sparks') sparks(e);
    else if (e.kind === 'spray') spray(e);
    else burst(e);
  }
  return out;
}

