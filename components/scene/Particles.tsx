'use client';
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { simClock } from '@/lib/store';
import { groundHeight } from '@/lib/terrain';
import { hash1, hash2, lerp, smoothstep } from '@/lib/rng';
import { GRAVITY, makePose, type FlightPlan } from '@/lib/flight';
import type { EffectsBundle, EmitterSpec, DebrisSpec, ShockSpec } from '@/lib/effects';
import type { AtmosphereDef } from '@/lib/atmosphere';

/* ------------------------------------------------------------------ *
 *  Billboard shader (soft puffs, noisy clouds, sparks)
 * ------------------------------------------------------------------ */

const VERT = /* glsl */ `
attribute vec3 aPos;
attribute vec4 aData;
attribute vec3 aColor;
uniform float uNear;
uniform float uFogDensity;
varying vec2 vUv;
varying vec4 vData;
varying vec3 vColor;
varying float vFade;
varying float vFog;
void main(){
  vec4 mv = viewMatrix * vec4(aPos, 1.0);
  float c = cos(aData.w), s = sin(aData.w);
  vec2 p = vec2(c*position.x - s*position.y, s*position.x + c*position.y);
  mv.xy += p * aData.x;
  vUv = uv; vData = aData; vColor = aColor;
  float d = -mv.z;
  vFade = smoothstep(uNear, uNear*3.0, d);
  vFog = 1.0 - exp(-pow(uFogDensity*d, 2.0));
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = /* glsl */ `
precision highp float;
uniform float uMode;
uniform float uAdd;
uniform vec3 uFogColor;
uniform vec3 uDark;
varying vec2 vUv;
varying vec4 vData;
varying vec3 vColor;
varying float vFade;
varying float vFog;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float a=0.5,s=0.0; for(int i=0;i<4;i++){ s+=a*n(p); p*=2.03; a*=0.5; } return s; }
void main(){
  vec2 q = vUv - 0.5;
  float r = length(q) * 2.0;
  float a; vec3 col = vColor;
  if (uMode < 0.5) {
    float nn = n(vUv*5.0 + vData.z*19.0);
    a = smoothstep(1.0, 0.0, r); a = a*a*(0.6 + 0.4*nn);
  } else if (uMode < 1.5) {
    float nn = fbm(vUv*3.2 + vData.z*31.0);
    a = smoothstep(1.0, 0.2, r) * smoothstep(0.2, 0.75, nn + (0.5 - r)*0.6);
    col = mix(uDark, vColor, smoothstep(0.1, 0.9, vUv.y + (nn-0.5)*0.4));
  } else {
    a = pow(smoothstep(1.0, 0.0, r), 2.0);
  }
  float alpha = a * vData.y * vFade;
  if (alpha < 0.003) discard;
  if (uAdd > 0.5) gl_FragColor = vec4(col * (1.0 - vFog), alpha);
  else gl_FragColor = vec4(mix(col, uFogColor, vFog), alpha);
}`;

function makeMaterial(mode: number, additive: boolean, near = 1.5) {
  return new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: {
      uMode: { value: mode },
      uAdd: { value: additive ? 1 : 0 },
      uNear: { value: near },
      uFogDensity: { value: 0.001 },
      uFogColor: { value: new THREE.Color('#aaaaaa') },
      uDark: { value: new THREE.Color('#555555') },
    },
  });
}

function makeGeometry(max: number) {
  const g = new THREE.InstancedBufferGeometry();
  const base = new THREE.PlaneGeometry(1, 1);
  g.index = base.index;
  g.setAttribute('position', base.getAttribute('position'));
  g.setAttribute('uv', base.getAttribute('uv'));
  const aPos = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
  const aData = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
  const aColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
  [aPos, aData, aColor].forEach((a) => a.setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('aPos', aPos);
  g.setAttribute('aData', aData);
  g.setAttribute('aColor', aColor);
  g.instanceCount = 0;
  return { geometry: g, aPos, aData, aColor };
}

/* ------------------------------------------------------------------ *
 *  Stateless emitters: every particle is a pure function of (time, index)
 *  => perfectly scrub-able timeline, no simulation state.
 * ------------------------------------------------------------------ */

interface LayerProps {
  emitters: EmitterSpec[];
  additive: boolean;
  main: FlightPlan;
  traffic: FlightPlan | null;
  atm: AtmosphereDef;
}

function EmitterLayer({ emitters, additive, main, traffic, atm }: LayerProps) {
  const total = useMemo(() => emitters.reduce((s, e) => s + e.count, 0), [emitters]);
  const data = useMemo(() => makeGeometry(Math.max(1, total)), [total]);
  const material = useMemo(() => makeMaterial(0, additive), [additive]);
  const pose = useMemo(() => makePose(), []);
  const tmp = useMemo(
    () => ({ base: new THREE.Vector3(), vel: new THREE.Vector3(), col: new THREE.Color() }),
    [],
  );

  useEffect(() => {
    material.uniforms.uFogColor.value.set(atm.fogColor);
    material.uniforms.uFogDensity.value = atm.fogDensity;
  }, [material, atm]);

  useFrame(() => {
    const t = simClock.t;
    const { base, vel, col } = tmp;
    const P = data.aPos.array as Float32Array;
    const D = data.aData.array as Float32Array;
    const Cc = data.aColor.array as Float32Array;
    let n = 0;
    for (const e of emitters) {
      const plan = e.plan === 'traffic' ? traffic : main;
      if (!plan) continue;
      if (t < e.from) continue;
      if (!e.burst && t > e.to + e.life) continue;
      if (e.burst && t > e.to + e.life) continue;
      for (let i = 0; i < e.count; i++) {
        let age: number;
        let birth: number;
        let k = 0;
        if (e.burst) {
          birth = e.from + hash1(e.seed + i * 1.91) * (e.to - e.from);
          age = t - birth;
        } else {
          const tt = t - (i / e.count) * e.life;
          if (tt < 0) continue;
          k = Math.floor(tt / e.life);
          age = tt - k * e.life;
          birth = t - age;
        }
        if (age < 0 || age > e.life || birth < e.from || birth > e.to) continue;
        const s = age / e.life;
        const ra = hash2(e.seed + i, k);
        const rb = hash2(e.seed + i + 0.37, k + 2.1);
        const rc = hash2(e.seed + i + 0.71, k + 4.3);
        const rd = hash2(e.seed + i + 0.13, k + 6.7);

        // emitter anchor at the moment of birth
        if (e.anchor === 'world') {
          base.copy(e.offset);
          vel.copy(e.vel);
        } else {
          plan.partPose(e.anchor, birth, pose);
          base.copy(e.offset).multiplyScalar(plan.scale).applyQuaternion(pose.quat).add(pose.pos);
          vel.copy(e.vel).applyQuaternion(pose.quat);
        }
        // random direction on a sphere (y squashed by `flat`)
        const th = ra * Math.PI * 2;
        const zz = rb * 2 - 1;
        const rr = Math.sqrt(1 - zz * zz);
        const dx = rr * Math.cos(th);
        const dy = zz * e.flat;
        const dz = rr * Math.sin(th);
        const sp = e.velRand * (0.35 + 0.65 * rc);
        vel.x += dx * sp; vel.y += dy * sp; vel.z += dz * sp;
        base.x += dx * e.spread * rd; base.y += dy * e.spread * rd; base.z += dz * e.spread * rd;

        const f = e.drag > 0 ? (1 - Math.exp(-e.drag * age)) / e.drag : age;
        let x = base.x + vel.x * f;
        let y = base.y + vel.y * f - 0.5 * e.gravity * age * age;
        const z = base.z + vel.z * f;
        if (e.gravity > 1 || e.burst) {
          const gh = groundHeight(main.terrain, x, z) + 0.06;
          if (y < gh) y = gh;
        }
        const size = lerp(e.size0, e.size1, Math.pow(s, 0.6));
        const alpha = lerp(e.a0, e.a1, s) * smoothstep(0, 0.06, s);
        col.copy(e.c0).lerp(e.c1, s);

        P[n * 3] = x; P[n * 3 + 1] = y; P[n * 3 + 2] = z;
        D[n * 4] = size; D[n * 4 + 1] = alpha; D[n * 4 + 2] = ra;
        D[n * 4 + 3] = ra * 6.28 + e.rot * age * (rb - 0.5) * 2;
        Cc[n * 3] = col.r; Cc[n * 3 + 1] = col.g; Cc[n * 3 + 2] = col.b;
        n++;
      }
    }
    data.geometry.instanceCount = n;
    data.aPos.needsUpdate = true;
    data.aData.needsUpdate = true;
    data.aColor.needsUpdate = true;
  });

  return <mesh geometry={data.geometry} material={material} frustumCulled={false} renderOrder={additive ? 12 : 10} />;
}

export function ParticleLayer({
  bundle, main, traffic, atm,
}: { bundle: EffectsBundle; main: FlightPlan; traffic: FlightPlan | null; atm: AtmosphereDef }) {
  const add = useMemo(() => bundle.emitters.filter((e) => e.blend === 'add'), [bundle]);
  const normal = useMemo(() => bundle.emitters.filter((e) => e.blend === 'normal'), [bundle]);
  return (
    <>
      <EmitterLayer emitters={normal} additive={false} main={main} traffic={traffic} atm={atm} />
      <EmitterLayer emitters={add} additive main={main} traffic={traffic} atm={atm} />
    </>
  );
}

/* ------------------------------------------------------------------ *
 *  Cloud banks
 * ------------------------------------------------------------------ */

export function CloudField({ atm, h0, lowFlight }: { atm: AtmosphereDef; h0: number; lowFlight: boolean }) {
  const { geometry, material } = useMemo(() => {
    const count = atm.cloudCount;
    const g = makeGeometry(count * 7);
    const P = g.aPos.array as Float32Array;
    const D = g.aData.array as Float32Array;
    const Cc = g.aColor.array as Float32Array;
    const light = new THREE.Color(atm.cloudLight);
    let n = 0;
    for (let c = 0; c < count; c++) {
      const cx = (hash1(c * 3.1) - 0.5) * 1500;
      const cz = -500 + hash1(c * 5.7 + 1) * 1700;
      const cy = lowFlight ? 85 + hash1(c * 7.3) * 90 : h0 * (0.25 + hash1(c * 7.3) * 0.95);
      const clusters = 7;
      for (let k = 0; k < clusters; k++) {
        const r1 = hash2(c, k), r2 = hash2(c + 9, k), r3 = hash2(c + 19, k), r4 = hash2(c + 29, k);
        P[n * 3] = cx + (r1 - 0.5) * 120;
        P[n * 3 + 1] = cy + (r2 - 0.5) * 22;
        P[n * 3 + 2] = cz + (r3 - 0.5) * 120;
        D[n * 4] = 55 + r4 * 85;
        D[n * 4 + 1] = 0.55 * atm.cloudOpacity;
        D[n * 4 + 2] = r1 * 10;
        D[n * 4 + 3] = 0;
        Cc[n * 3] = light.r; Cc[n * 3 + 1] = light.g; Cc[n * 3 + 2] = light.b;
        n++;
      }
    }
    g.geometry.instanceCount = n;
    const m = makeMaterial(1, false, 14);
    m.uniforms.uFogColor.value.set(atm.fogColor);
    m.uniforms.uFogDensity.value = atm.fogDensity * 0.8;
    m.uniforms.uDark.value.set(atm.cloudDark);
    return { geometry: g.geometry, material: m };
  }, [atm, h0, lowFlight]);
  return <mesh geometry={geometry} material={material} frustumCulled={false} renderOrder={5} />;
}

/* ------------------------------------------------------------------ *
 *  Ballistic debris shards (instanced boxes, deterministic)
 * ------------------------------------------------------------------ */

const MAX_SHARDS = 400;

export function DebrisLayer({ specs, main }: { specs: DebrisSpec[]; main: FlightPlan }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const shards = useMemo(() => {
    const list: {
      at: number; o: THREE.Vector3; v: THREE.Vector3; w: THREE.Vector3; size: THREE.Vector3; tc: number;
      pc: THREE.Vector3; color: THREE.Color;
    }[] = [];
    for (const s of specs) {
      for (let i = 0; i < s.count && list.length < MAX_SHARDS; i++) {
        const r = (k: number) => hash2(s.seed + i * 1.3, k);
        const th = r(1) * Math.PI * 2;
        const sp = s.speed * (0.25 + 0.75 * r(2));
        const v = new THREE.Vector3(Math.cos(th) * sp, s.up * (0.3 + r(3) * 1.1), Math.sin(th) * sp);
        const size = new THREE.Vector3(0.15 + r(4) * 0.55, 0.03 + r(5) * 0.12, 0.15 + r(6) * 0.45);
        const shade = 0.2 + r(7) * 0.7;
        const color = new THREE.Color(shade, shade * 0.97, shade * 0.95);
        if (r(8) > 0.82) color.set('#2a2523');
        // landing time on the (flat-ish) terrain below the origin
        const o = s.origin;
        let tc = 8;
        for (let tau = 0.05; tau < 8; tau += 0.04) {
          const x = o.x + v.x * tau, z = o.z + v.z * tau;
          const y = o.y + v.y * tau - 0.5 * GRAVITY * tau * tau;
          if (y <= groundHeight(main.terrain, x, z) + size.y) { tc = tau; break; }
        }
        const pc = new THREE.Vector3(o.x + v.x * tc, 0, o.z + v.z * tc);
        pc.y = groundHeight(main.terrain, pc.x, pc.z) + size.y * 0.5;
        const w = new THREE.Vector3(r(9) - 0.5, r(10) - 0.5, r(11) - 0.5).multiplyScalar(14);
        list.push({ at: s.at, o, v, w, size, tc, pc, color });
      }
    }
    return list;
  }, [specs, main]);

  const m = useMemo(() => new THREE.Matrix4(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const e = useMemo(() => new THREE.Euler(), []);
  const p = useMemo(() => new THREE.Vector3(), []);
  const hidden = useMemo(() => new THREE.Matrix4().makeScale(0, 0, 0), []);

  useEffect(() => {
    if (!ref.current) return;
    shards.forEach((s, i) => ref.current!.setColorAt(i, s.color));
    if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true;
  }, [shards]);

  useFrame(() => {
    const im = ref.current;
    if (!im) return;
    const t = simClock.t;
    shards.forEach((s, i) => {
      const tau = t - s.at;
      if (tau < 0) { im.setMatrixAt(i, hidden); return; }
      if (tau <= s.tc) {
        p.set(s.o.x + s.v.x * tau, s.o.y + s.v.y * tau - 0.5 * GRAVITY * tau * tau, s.o.z + s.v.z * tau);
        e.set(s.w.x * tau, s.w.y * tau, s.w.z * tau);
      } else {
        const d = tau - s.tc;
        const f = (1 - Math.exp(-3 * d)) / 3;
        p.set(s.pc.x + s.v.x * 0.35 * f, 0, s.pc.z + s.v.z * 0.35 * f);
        p.y = groundHeight(main.terrain, p.x, p.z) + s.size.y * 0.5;
        const spin = s.tc + (1 - Math.exp(-3 * d)) / 3 * 0.4;
        e.set(s.w.x * spin, s.w.y * spin, s.w.z * spin);
      }
      q.setFromEuler(e);
      m.compose(p, q, s.size);
      im.setMatrixAt(i, m);
    });
    im.instanceMatrix.needsUpdate = true;
  });

  if (!shards.length) return null;
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, shards.length]} frustumCulled={false} castShadow>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial roughness={0.55} metalness={0.55} />
    </instancedMesh>
  );
}

/* ------------------------------------------------------------------ *
 *  Fireball, shock ring, scorch mark, impact light
 * ------------------------------------------------------------------ */

function Shock({ spec, main }: { spec: ShockSpec; main: FlightPlan }) {
  const ring = useRef<THREE.Mesh>(null);
  const scorch = useRef<THREE.Mesh>(null);
  const light = useRef<THREE.PointLight>(null);
  const gy = useMemo(() => groundHeight(main.terrain, spec.pos.x, spec.pos.z), [main, spec]);
  const onGround = spec.pos.y - gy < 6;

  useFrame(() => {
    const tau = simClock.t - spec.at;
    const on = tau >= 0;
    if (ring.current) {
      const life = 2.2;
      const s = on && tau < life ? tau / life : 1;
      ring.current.visible = on && tau < life && onGround && spec.big;
      ring.current.scale.setScalar(1 + 55 * Math.pow(s, 0.6));
      (ring.current.material as THREE.MeshBasicMaterial).opacity = 0.16 * (1 - s) ** 2;
    }
    if (scorch.current) {
      scorch.current.visible = on && onGround && (spec.fireball || spec.big);
      scorch.current.scale.setScalar(2 + 7 * (1 - Math.exp(-Math.max(0, tau) * 1.2)));
    }
    if (light.current) {
      light.current.intensity = on && spec.fireball ? 2600 * Math.exp(-tau * 1.1) * (0.85 + 0.15 * Math.sin(tau * 40)) : 0;
    }
  });

  return (
    <group position={spec.pos}>
      <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} position={[0, gy - spec.pos.y + 0.25, 0]} visible={false}>
        <ringGeometry args={[0.965, 1, 64]} />
        <meshBasicMaterial color="#ffe2b8" transparent depthWrite={false} blending={THREE.AdditiveBlending} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
      <mesh ref={scorch} rotation={[-Math.PI / 2, 0, 0]} position={[0, gy - spec.pos.y + 0.09, 0]} visible={false}>
        <circleGeometry args={[1, 40]} />
        <meshBasicMaterial color="#050403" transparent opacity={0.72} depthWrite={false} polygonOffset polygonOffsetFactor={-4} polygonOffsetUnits={-4} />
      </mesh>
      <pointLight ref={light} color="#ff8a2a" intensity={0} distance={140} decay={1.6} />
    </group>
  );
}

export function ShockLayer({ specs, main }: { specs: ShockSpec[]; main: FlightPlan }) {
  return (
    <>
      {specs.map((s, i) => (
        <Shock key={i} spec={s} main={main} />
      ))}
    </>
  );
}
