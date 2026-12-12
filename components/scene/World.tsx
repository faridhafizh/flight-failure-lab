'use client';
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { clamp, hash1, hash2, smoothstep } from '@/lib/rng';
import { EMAS, RUNWAY, fbm, groundHeight, type TerrainKind } from '@/lib/terrain';
import type { AtmosphereDef } from '@/lib/atmosphere';

/* ------------------------------------------------------------------ *
 *  Terrain mesh (same analytic height function as the physics)
 * ------------------------------------------------------------------ */

function groundTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const ctx = cv.getContext('2d')!;
  const img = ctx.createImageData(256, 256);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const v = 205 + hash2(x, y) * 40 + (hash2(x >> 2, y >> 2) - 0.5) * 30;
      const i = (y * 256 + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = clamp(v, 0, 255);
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(420, 420);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function Terrain({ kind, atm }: { kind: TerrainKind; atm: AtmosphereDef }) {
  const geometry = useMemo(() => {
    const size = 2600;
    const seg = 260;
    const g = new THREE.PlaneGeometry(size, size, seg, seg);
    g.rotateX(-Math.PI / 2);
    g.translate(0, 0, 450);
    const pos = g.getAttribute('position');
    for (let i = 0; i < pos.count; i++) pos.setY(i, groundHeight(kind, pos.getX(i), pos.getZ(i)));
    g.computeVertexNormals();
    const nor = g.getAttribute('normal');
    const colors = new Float32Array(pos.count * 3);
    const low = new THREE.Color(atm.ground.low);
    const high = new THREE.Color(atm.ground.high);
    const rock = new THREE.Color(atm.ground.rock);
    const snow = new THREE.Color('#eaf0f6');
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = pos.getY(i);
      const n = fbm(x * 0.02, z * 0.02, 3);
      c.copy(low).lerp(high, clamp(h / 60 + (n - 0.5) * 0.9));
      const slope = 1 - nor.getY(i);
      c.lerp(rock, smoothstep(0.12, 0.38, slope));
      if (kind === 'mountain') c.lerp(snow, smoothstep(78, 108, h + (n - 0.5) * 24) * (1 - smoothstep(0.3, 0.55, slope)));
      colors.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return g;
  }, [kind, atm]);
  const map = useMemo(() => groundTexture(), []);
  return (
    <mesh geometry={geometry} receiveShadow>
      <meshStandardMaterial vertexColors map={map} roughness={1} metalness={0} />
    </mesh>
  );
}

/* ------------------------------------------------------------------ *
 *  Trees (instanced cones) – give scale and speed cues
 * ------------------------------------------------------------------ */

function Trees({ kind, atm }: { kind: TerrainKind; atm: AtmosphereDef }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const items = useMemo(() => {
    const list: { p: THREE.Vector3; s: number; r: number }[] = [];
    for (let i = 0; i < 4500 && list.length < 1500; i++) {
      const x = (hash1(i * 1.7) - 0.5) * 1700;
      const z = -350 + hash1(i * 2.9 + 4) * 1500;
      if (kind === 'airport' && Math.abs(x) < 85 && z > -260 && z < 760) continue;
      if (kind === 'field' && Math.abs(x) < 38 && z > -300) continue;
      if (kind === 'mountain' && Math.abs(x) < 24 && z < 60) continue;
      const h = groundHeight(kind, x, z);
      if (h > 82) continue;
      if (fbm(x * 0.012 + 40, z * 0.012) < 0.46) continue; // clumps / forests
      list.push({ p: new THREE.Vector3(x, h, z), s: 3.5 + hash1(i * 7.1) * 5, r: hash1(i * 9.3) });
    }
    return list;
  }, [kind]);

  useLayoutEffect(() => {
    const im = ref.current;
    if (!im) return;
    const m = new THREE.Matrix4();
    const col = new THREE.Color();
    items.forEach((t, i) => {
      m.compose(t.p.clone().setY(t.p.y + t.s * 0.5), new THREE.Quaternion(), new THREE.Vector3(t.s * 0.45, t.s, t.s * 0.45));
      im.setMatrixAt(i, m);
      col.set(atm.ground.snow ? '#9fb7a6' : '#2f4a2c').offsetHSL(0, 0, (t.r - 0.5) * 0.06);
      im.setColorAt(i, col);
    });
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
  }, [items, atm]);

  return (
    <instancedMesh ref={ref} args={[undefined, undefined, items.length]} frustumCulled={false} castShadow receiveShadow>
      <coneGeometry args={[1, 1, 7]} />
      <meshStandardMaterial roughness={1} />
    </instancedMesh>
  );
}

/* ------------------------------------------------------------------ *
 *  Runway, EMAS, lights, buildings
 * ------------------------------------------------------------------ */

function runwayTexture() {
  const W = 256;
  const H = 2048;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = '#2b2e34';
  ctx.fillRect(0, 0, W, H);
  // tyre rubber / patchy asphalt
  for (let i = 0; i < 1800; i++) {
    ctx.fillStyle = `rgba(${hash1(i) > 0.5 ? 255 : 0},${hash1(i) > 0.5 ? 255 : 0},${hash1(i) > 0.5 ? 255 : 0},${0.02 + hash1(i * 3) * 0.04})`;
    ctx.fillRect(hash1(i * 5) * W, hash1(i * 7) * H, 6 + hash1(i * 11) * 40, 1 + hash1(i * 13) * 10);
  }
  ctx.fillStyle = 'rgba(8,8,10,0.22)';
  [W * 0.38, W * 0.62].forEach((x) => ctx.fillRect(x - 10, H * 0.12, 20, H * 0.12));
  const L = RUNWAY.z1 - RUNWAY.z0; // 700 units over 2048 px
  const py = (u: number) => (u / L) * H;
  ctx.fillStyle = '#e8e8e4';
  // edge lines
  ctx.fillRect(8, 0, 5, H);
  ctx.fillRect(W - 13, 0, 5, H);
  // centre dashes
  for (let u = 40; u < L - 40; u += 22) ctx.fillRect(W / 2 - 3, py(u), 6, py(11));
  // thresholds ("piano keys")
  const keys = (u0: number, dir: 1 | -1) => {
    for (let k = 0; k < 8; k++) {
      const x = 24 + k * 26 + (k >= 4 ? 18 : 0);
      ctx.fillRect(x, dir > 0 ? py(u0) : py(u0) - py(14), 14, py(14));
    }
  };
  keys(5, 1);
  keys(L - 5, -1);
  // touchdown zone & aiming-point marks
  [100, 170, 240, 310, 380, 450, 520].forEach((u, i) => {
    const w = i === 2 ? 28 : 16;
    const len = i === 2 ? 30 : 16;
    [W * 0.28, W * 0.72].forEach((cx) => {
      ctx.fillRect(cx - w / 2, py(u), w, py(len));
      if (i !== 2) ctx.fillRect(cx - w / 2 - 22, py(u), w, py(len));
    });
  });
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 16;
  return t;
}

function emasTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = '#c9ced1';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(70,78,84,0.55)';
  ctx.lineWidth = 3;
  ctx.strokeRect(1, 1, 126, 126);
  for (let i = 0; i < 500; i++) {
    ctx.fillStyle = `rgba(${hash1(i) > 0.5 ? 255 : 60},${hash1(i) > 0.5 ? 255 : 60},${hash1(i) > 0.5 ? 255 : 60},0.12)`;
    ctx.fillRect(hash1(i * 5) * 128, hash1(i * 7) * 128, 3, 3);
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(4, 16);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function RunwayLights({ bright }: { bright: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const lights = useMemo(() => {
    const out: { p: [number, number, number]; c: string; k: number }[] = [];
    const L = RUNWAY.z1 - RUNWAY.z0;
    for (let u = 0; u <= L; u += 18) {
      const z = RUNWAY.z0 + u;
      const end = u < 1 || u > L - 19;
      out.push({ p: [-8.6, 0.2, z], c: end ? (u < 1 ? '#27ff6a' : '#ff2a2a') : '#fff4dd', k: 4 });
      out.push({ p: [8.6, 0.2, z], c: end ? (u < 1 ? '#27ff6a' : '#ff2a2a') : '#fff4dd', k: 4 });
      if (u % 36 === 0) out.push({ p: [0, 0.12, z], c: '#fff4dd', k: 2 });
    }
    // approach lights
    for (let i = 1; i <= 10; i++) out.push({ p: [0, 0.4, RUNWAY.z0 - i * 14], c: '#ffffff', k: 3 });
    for (let i = -4; i <= 4; i++) out.push({ p: [i * 1.8, 0.3, RUNWAY.z0 - 50], c: '#ffffff', k: 3 });
    return out;
  }, []);
  useLayoutEffect(() => {
    const im = ref.current;
    if (!im) return;
    const m = new THREE.Matrix4();
    const c = new THREE.Color();
    lights.forEach((l, i) => {
      m.makeTranslation(...l.p);
      im.setMatrixAt(i, m);
      c.set(l.c).multiplyScalar(bright ? l.k * 0.7 : 0.6);
      im.setColorAt(i, c);
    });
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
  }, [lights, bright]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, lights.length]} frustumCulled={false}>
      <sphereGeometry args={[0.2, 8, 6]} />
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  );
}

function Airport({ atm }: { atm: AtmosphereDef }) {
  const rwTex = useMemo(() => runwayTexture(), []);
  const emTex = useMemo(() => emasTexture(), []);
  const len = RUNWAY.z1 - RUNWAY.z0;
  const night = atm.runwayLights;
  const glow = useMemo(() => new THREE.Color('#ffd9a0').multiplyScalar(night ? 2.2 : 0.2), [night]);
  return (
    <group>
      {/* runway */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, RUNWAY.z0 + len / 2]} receiveShadow>
        <planeGeometry args={[RUNWAY.halfWidth * 2, len]} />
        <meshStandardMaterial
          map={rwTex}
          roughness={atm.wetRunway ? 0.18 : 0.88}
          metalness={atm.wetRunway ? 0.35 : 0.0}
          polygonOffset
          polygonOffsetFactor={-2}
          polygonOffsetUnits={-2}
        />
      </mesh>
      {/* shoulders / stopway */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, RUNWAY.z0 + len / 2]} receiveShadow>
        <planeGeometry args={[RUNWAY.halfWidth * 2 + 14, len + 24]} />
        <meshStandardMaterial color="#4a4d52" roughness={0.95} polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-1} />
      </mesh>
      {/* EMAS arrestor bed */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.06, EMAS.z0 + EMAS.length / 2]} receiveShadow>
        <planeGeometry args={[EMAS.halfWidth * 2, EMAS.length]} />
        <meshStandardMaterial map={emTex} roughness={1} polygonOffset polygonOffsetFactor={-3} polygonOffsetUnits={-3} />
      </mesh>
      <RunwayLights bright={night} />

      {/* apron + terminal + tower */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-62, 0.04, 210]} receiveShadow>
        <planeGeometry args={[70, 260]} />
        <meshStandardMaterial color="#6b6f75" roughness={0.95} polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-1} />
      </mesh>
      <mesh position={[-102, 6, 210]} castShadow receiveShadow>
        <boxGeometry args={[22, 12, 150]} />
        <meshStandardMaterial color="#aeb6bf" roughness={0.6} metalness={0.2} />
      </mesh>
      <mesh position={[-90.6, 5, 210]}>
        <boxGeometry args={[0.4, 3, 140]} />
        <meshBasicMaterial color={glow} toneMapped={false} />
      </mesh>
      <group position={[-100, 0, 100]}>
        <mesh position={[0, 14, 0]} castShadow>
          <cylinderGeometry args={[2, 3, 28, 12]} />
          <meshStandardMaterial color="#c4cad1" roughness={0.6} />
        </mesh>
        <mesh position={[0, 30, 0]} castShadow>
          <cylinderGeometry args={[6, 4.5, 6, 14]} />
          <meshStandardMaterial color="#1b2530" roughness={0.2} metalness={0.7} emissive={night ? '#ffcf8a' : '#000000'} emissiveIntensity={night ? 0.8 : 0} />
        </mesh>
        <mesh position={[0, 34.5, 0]}>
          <coneGeometry args={[6.2, 3, 14]} />
          <meshStandardMaterial color="#8a929b" />
        </mesh>
      </group>
      {[0, 1, 2].map((i) => (
        <mesh key={i} position={[96, 5, 60 + i * 70]} castShadow receiveShadow>
          <boxGeometry args={[36, 10, 46]} />
          <meshStandardMaterial color="#9aa2aa" roughness={0.7} metalness={0.2} />
        </mesh>
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ */

export default function World({ kind, atm }: { kind: TerrainKind; atm: AtmosphereDef }) {
  return (
    <>
      <Terrain kind={kind} atm={atm} />
      <Trees kind={kind} atm={atm} />
      {kind === 'airport' && <Airport atm={atm} />}
    </>
  );
}
