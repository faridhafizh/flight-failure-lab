'use client';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { clamp } from '@/lib/rng';
import { simClock, useSim } from '@/lib/store';
import { makePose, PARTS, type FlightPlan } from '@/lib/flight';
import type { PartName } from '@/lib/scenarios';
import {
  createFinGeometry,
  createFuselageCap,
  createFuselageSegment,
  createLiveryTexture,
  createNacelleGeometry,
  createNacelleInnerGeometry,
  createStabGeometry,
  createWingGeometry,
  createWingletGeometry,
  fusRadius,
  wingLE,
  windowMatrix,
} from './aircraftGeometry';

const PLANE = new THREE.PlaneGeometry(1, 1);
const Z_AXIS = new THREE.Vector3(0, 0, 1);
const X_AXIS = new THREE.Vector3(1, 0, 0);

const SPLIT_FWD = 2.3;
const SPLIT_AFT = -2.4;

function Decals({ matrices, material }: { matrices: THREE.Matrix4[]; material: THREE.Material }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    matrices.forEach((mx, i) => m.setMatrixAt(i, mx));
    m.instanceMatrix.needsUpdate = true;
  }, [matrices]);
  return <instancedMesh ref={ref} args={[PLANE, material, matrices.length]} frustumCulled={false} />;
}

const alignQuat = (dir: THREE.Vector3) => new THREE.Quaternion().setFromUnitVectors(X_AXIS, dir.clone().normalize());

interface Props {
  plan: FlightPlan;
  accent: string;
  /** 0..1 how bright the cabin windows glow */
  cabin: number;
  /** nose crumples on ground impact */
  crumple?: boolean;
  main?: boolean;
}

export default function Airliner({ plan, accent, cabin, crumple = false, main = true }: Props) {
  /* ------------------------- geometry & materials ------------------------- */
  const geo = useMemo(
    () => ({
      fusAft: createFuselageSegment(-6.3, SPLIT_AFT),
      fusMid: createFuselageSegment(SPLIT_AFT, SPLIT_FWD),
      fusFwd: createFuselageSegment(SPLIT_FWD, 6.3),
      capFwdBack: createFuselageCap(SPLIT_FWD, -1),
      capMidFront: createFuselageCap(SPLIT_FWD, 1),
      capMidBack: createFuselageCap(SPLIT_AFT, -1),
      capAftFront: createFuselageCap(SPLIT_AFT, 1),
      wing: createWingGeometry(),
      winglet: createWingletGeometry(),
      stab: createStabGeometry(),
      fin: createFinGeometry(),
      nacelle: createNacelleGeometry(),
      nacelleInner: createNacelleInnerGeometry(),
      flame: (() => {
        const g = new THREE.ConeGeometry(0.34, 2.8, 14, 1, true);
        g.rotateX(-Math.PI / 2);
        g.translate(0, 0, -1.5 - 1.4);
        return g;
      })(),
      box: new THREE.BoxGeometry(1, 1, 1),
      cyl: new THREE.CylinderGeometry(1, 1, 1, 18),
      ring: new THREE.TorusGeometry(0.44, 0.07, 8, 28),
    }),
    [],
  );

  const mats = useMemo(() => {
    const livery = createLiveryTexture(accent);
    const fus = new THREE.MeshPhysicalMaterial({
      map: livery, roughness: 0.36, metalness: 0.1, clearcoat: 0.8, clearcoatRoughness: 0.22,
    });
    const skin = new THREE.MeshStandardMaterial({ color: '#e7eaef', roughness: 0.42, metalness: 0.15 });
    const fin = new THREE.MeshPhysicalMaterial({ color: accent, roughness: 0.35, metalness: 0.1, clearcoat: 0.6 });
    const nacelle = new THREE.MeshPhysicalMaterial({ color: '#eceff3', roughness: 0.3, metalness: 0.25, clearcoat: 0.6 });
    const dark = new THREE.MeshStandardMaterial({ color: '#14181f', roughness: 0.5, metalness: 0.7 });
    const metal = new THREE.MeshStandardMaterial({ color: '#9aa5b3', roughness: 0.3, metalness: 1 });
    const tire = new THREE.MeshStandardMaterial({ color: '#0e0f12', roughness: 0.9 });
    const cabinGlass = new THREE.MeshStandardMaterial({
      color: '#06090f', roughness: 0.1, metalness: 0.6, emissive: new THREE.Color('#ffd49a'), emissiveIntensity: 0,
    });
    const cockpitGlass = new THREE.MeshPhysicalMaterial({
      color: '#05080e', roughness: 0.05, metalness: 0.7, clearcoat: 1, clearcoatRoughness: 0.05,
    });
    const ice = new THREE.MeshStandardMaterial({ color: '#f2f8ff', roughness: 0.85, transparent: true, opacity: 0 });
    const flame = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ff8a1e').multiplyScalar(3), transparent: true, opacity: 0.85,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    });
    const nav = {
      red: new THREE.MeshBasicMaterial({ color: '#ff1a1a', toneMapped: false }),
      green: new THREE.MeshBasicMaterial({ color: '#19ff6a', toneMapped: false }),
      white: new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }),
      beacon: new THREE.MeshBasicMaterial({ color: '#ff2a1a', toneMapped: false }),
    };
    return { livery, fus, skin, fin, nacelle, dark, metal, tire, cabinGlass, cockpitGlass, ice, flame, nav };
  }, [accent]);

  /* ------------------------- window decals ------------------------- */
  const windows = useMemo(() => {
    const cab = { fwd: [] as THREE.Matrix4[], mid: [] as THREE.Matrix4[], aft: [] as THREE.Matrix4[] };
    for (let z = 3.75; z > -4.3; z -= 0.31) {
      const k = fusRadius(z) > 0.45 ? 1 : 0.8;
      for (const ang of [13, 167]) {
        const m = windowMatrix(z, ang, 0.15 * k, 0.21 * k);
        (z > SPLIT_FWD ? cab.fwd : z > SPLIT_AFT ? cab.mid : cab.aft).push(m);
      }
    }
    const cockpit = [
      windowMatrix(5.12, 74, 0.27, 0.2),
      windowMatrix(5.12, 106, 0.27, 0.2),
      windowMatrix(4.7, 44, 0.3, 0.2),
      windowMatrix(4.7, 136, 0.3, 0.2),
      windowMatrix(4.4, 22, 0.22, 0.18),
      windowMatrix(4.4, 158, 0.22, 0.18),
    ];
    return { cab, cockpit };
  }, []);

  /* ------------------------- refs ------------------------- */
  const partRefs = useRef<Partial<Record<PartName, THREE.Group | null>>>({});
  const crumpleRef = useRef<THREE.Group>(null);
  const fans = useRef<(THREE.Group | null)[]>([null, null]);
  const flames = useRef<(THREE.Mesh | null)[]>([null, null]);
  const ailerons = useRef<(THREE.Group | null)[]>([null, null]);
  const elevators = useRef<(THREE.Group | null)[]>([null, null]);
  const spoilers = useRef<(THREE.Group | null)[]>([null, null]);
  const rudder = useRef<THREE.Group>(null);
  const gearMain = useRef<(THREE.Group | null)[]>([null, null]);
  const gearNose = useRef<THREE.Group>(null);
  const ratGroup = useRef<THREE.Group>(null);
  const ratProp = useRef<THREE.Group>(null);
  const iceStrips = useRef<THREE.Group[]>([]);
  const iceRings = useRef<THREE.Mesh[]>([]);
  const strobes = useRef<THREE.Mesh[]>([]);
  const beacon = useRef<THREE.Mesh>(null);

  const pose = useMemo(() => makePose(), []);
  const rr = useMemo(() => ({ pitch: 0, roll: 0, yaw: 0 }), []);
  const tmpQ = useMemo(() => new THREE.Quaternion(), []);
  const cWhite = useMemo(() => new THREE.Color('#ffffff'), []);
  const cChar = useMemo(() => new THREE.Color('#2b2826'), []);
  const cIce = useMemo(() => new THREE.Color('#e4f0fb'), []);
  const baseNacelle = useMemo(() => new THREE.Color('#eceff3'), []);
  const baseSkin = useMemo(() => new THREE.Color('#e7eaef'), []);
  const offT = useMemo(() => {
    let m = plan.impactT ?? Infinity;
    for (const p of PARTS) m = Math.min(m, plan.detachT(p) ?? Infinity);
    return m;
  }, [plan]);

  useFrame((state, dt) => {
    const t = simClock.t;
    const clock = state.clock.elapsedTime;
    const idle = main && t < 0.001 && !useSim.getState().playing;

    /* ---- rigid transforms (separated sections follow their own ballistic arc) ---- */
    for (const part of PARTS) {
      const g = partRefs.current[part];
      if (!g) continue;
      plan.partPose(part, t, pose);
      g.position.copy(pose.pos);
      g.quaternion.copy(pose.quat);
      if (idle) {
        g.position.y += Math.sin(clock * 0.9) * 0.12;
        g.quaternion.multiply(tmpQ.setFromAxisAngle(Z_AXIS, Math.sin(clock * 0.7) * 0.03));
      }
      g.scale.setScalar(plan.scale);
    }

    /* ---- crash damage ---- */
    if (crumple && crumpleRef.current && plan.impactT != null) {
      const k = t > plan.impactT ? 1 - Math.exp(-(t - plan.impactT) * 14) : 0;
      crumpleRef.current.scale.set(1 + 0.1 * k, 1 + 0.08 * k, 1 - 0.3 * k);
    }

    /* ---- engines ---- */
    (['engL', 'engR'] as const).forEach((p, i) => {
      const spool = plan.engineSpool(p, t);
      const fan = fans.current[i];
      if (fan) fan.rotation.z += dt * spool * 26;
      const fl = flames.current[i];
      if (fl) {
        const w = plan.fireWindow(p);
        const on = !!w && t >= w[0] && t <= w[1] && (plan.detachT(p) == null || t < (plan.detachT(p) as number));
        fl.visible = on;
        if (on) {
          const f = 0.8 + 0.35 * Math.sin(clock * 38 + i) + 0.15 * Math.sin(clock * 71);
          fl.scale.set(0.9 + 0.2 * Math.sin(clock * 53), 0.9 + 0.2 * Math.cos(clock * 47), f);
        }
      }
    });

    /* ---- control surfaces follow the attitude rates ---- */
    plan.rates(t, rr);
    const ail = -clamp(rr.roll / 60, -1, 1) * 0.5;
    const ele = clamp(rr.pitch / 20, -1, 1) * 0.45;
    const rud = clamp(rr.yaw / 30, -1, 1) * 0.4;
    const spo = plan.spoilers(t) * 0.9;
    ailerons.current.forEach((a) => a && (a.rotation.x = ail));
    elevators.current.forEach((e) => e && (e.rotation.x = ele));
    spoilers.current.forEach((s) => s && (s.rotation.x = spo));
    if (rudder.current) rudder.current.rotation.y = rud;

    /* ---- landing gear ---- */
    const gr = plan.gear(t);
    gearMain.current.forEach((g, i) => {
      if (!g) return;
      g.visible = gr.main > 0.03;
      g.rotation.z = (i === 0 ? -1 : 1) * (1 - gr.main) * (Math.PI / 2);
    });
    if (gearNose.current) {
      gearNose.current.visible = gr.nose > 0.03;
      gearNose.current.rotation.x = (1 - gr.nose) * (Math.PI / 2);
    }

    /* ---- RAT ---- */
    const rat = plan.rat(t);
    if (ratGroup.current) {
      ratGroup.current.visible = rat > 0.02;
      ratGroup.current.scale.setScalar(Math.max(0.01, rat));
    }
    if (ratProp.current) ratProp.current.rotation.z += dt * 30;

    /* ---- surface condition: soot & ice ---- */
    const burn = plan.burn(t);
    const ice = plan.ice(t);
    mats.fus.color.copy(cWhite).lerp(cChar, burn).lerp(cIce, ice * 0.5);
    mats.skin.color.copy(baseSkin).lerp(cChar, burn).lerp(cIce, ice * 0.6);
    mats.nacelle.color.copy(baseNacelle).lerp(cChar, burn).lerp(cIce, ice * 0.6);
    mats.ice.opacity = ice * 0.95;
    iceStrips.current.forEach((s) => s && (s.scale.set(1, 0.4 + ice * 1.6, 0.4 + ice * 1.6), (s.visible = ice > 0.02)));
    iceRings.current.forEach((r) => r && (r.visible = ice > 0.02));

    /* ---- lights ---- */
    const off = t > offT ? Math.max(0, 1 - (t - offT) * 2.5) * (0.6 + 0.4 * Math.sin(t * 40)) : 1;
    mats.cabinGlass.emissiveIntensity = cabin * 2.2 * off;
    const sBlink = ((clock * 1.15) % 1) < 0.07 || (((clock * 1.15) % 1) > 0.17 && ((clock * 1.15) % 1) < 0.24) ? 9 : 0.15;
    strobes.current.forEach((s) => s && ((s.material as THREE.MeshBasicMaterial).color.setScalar(sBlink * off)));
    if (beacon.current) {
      const on = ((clock * 0.9) % 1) < 0.5 ? 5 : 0.1;
      (beacon.current.material as THREE.MeshBasicMaterial).color.setRGB(on * off, on * 0.1 * off, on * 0.05 * off);
    }
  });

  const setPart = (name: PartName) => (el: THREE.Group | null) => {
    partRefs.current[name] = el;
  };

  /* ------------------------- static layout helpers ------------------------- */
  const ailAxis = new THREE.Vector3(3.0, 0.26, -0.45);
  const elevAxis = new THREE.Vector3(2.3, 0.12, -0.22);
  const sweep = (x0: number, x1: number) => {
    const a = wingLE(x0);
    const b = wingLE(x1);
    const p0 = new THREE.Vector3(x0, a.y + 0.04, a.z + 0.05);
    const p1 = new THREE.Vector3(x1, b.y + 0.04, b.z + 0.05);
    const dir = p1.clone().sub(p0);
    return { mid: p0.clone().add(p1).multiplyScalar(0.5), len: dir.length(), q: alignQuat(dir) };
  };
  const leSegs = [sweep(0.6, 2.7), sweep(2.7, 5.65)];

  const renderWing = (side: 1 | -1, idx: number) => {
    const nav = side === 1 ? mats.nav.red : mats.nav.green;
    return (
      <group scale={[side, 1, 1]}>
        <mesh geometry={geo.wing} material={mats.skin} castShadow receiveShadow />
        <mesh geometry={geo.winglet} material={mats.skin} castShadow />
        {/* aileron */}
        <group position={[4.5, 0.064, -2.52]} quaternion={alignQuat(ailAxis)}>
          <group ref={(el) => { ailerons.current[idx] = el; }}>
            <mesh geometry={geo.box} material={mats.skin} position={[0, 0, -0.19]} scale={[1.6, 0.035, 0.38]} castShadow />
          </group>
        </group>
        {/* ground spoiler */}
        <group position={[2.5, 0.03, -1.13]}>
          <group ref={(el) => { spoilers.current[idx] = el; }}>
            <mesh geometry={geo.box} material={mats.skin} position={[0, 0, -0.35]} scale={[1.6, 0.03, 0.7]} />
          </group>
        </group>
        {/* wing-tip lights */}
        <mesh geometry={geo.box} material={nav} position={[5.78, 0.2, -2.25]} scale={0.09} />
        <mesh
          ref={(el) => { if (el) strobes.current[idx] = el; }}
          geometry={geo.box}
          material={mats.nav.white.clone()}
          position={[5.78, 0.2, -2.55]}
          scale={0.09}
        />
        {/* ice accretion */}
        {leSegs.map((s, i) => (
          <group
            key={i}
            ref={(el) => { if (el) iceStrips.current[idx * 2 + i] = el; }}
            position={s.mid}
            quaternion={s.q}
            visible={false}
          >
            <mesh geometry={geo.box} material={mats.ice} scale={[s.len, 0.1, 0.14]} />
          </group>
        ))}
      </group>
    );
  };

  const renderEngine = (side: 1 | -1, idx: number) => (
    <group position={[2.2 * side, -0.95, 0]}>
      <mesh geometry={geo.nacelle} material={mats.nacelle} castShadow receiveShadow />
      <mesh geometry={geo.nacelleInner} material={mats.dark} />
      <mesh geometry={geo.box} material={mats.nacelle} position={[0, 0.62, -0.1]} scale={[0.13, 0.42, 1.8]} castShadow />
      <group position={[0, 0, 0.85]} ref={(el) => { fans.current[idx] = el; }}>
        <mesh geometry={new THREE.CircleGeometry(0.38, 24)} material={mats.dark} />
        {Array.from({ length: 16 }).map((_, i) => (
          <group key={i} rotation={[0, 0, (i / 16) * Math.PI * 2]}>
            <mesh geometry={geo.box} material={mats.metal} position={[0, 0.22, 0.01]} rotation={[0, 0.4, 0]} scale={[0.07, 0.32, 0.012]} />
          </group>
        ))}
        <mesh position={[0, 0, 0.12]} rotation={[Math.PI / 2, 0, 0]}>
          <coneGeometry args={[0.11, 0.3, 16]} />
          <primitive object={mats.metal} attach="material" />
        </mesh>
      </group>
      <mesh position={[0, 0, -1.55]} rotation={[-Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.27, 0.75, 20]} />
        <primitive object={mats.dark} attach="material" />
      </mesh>
      <mesh geometry={geo.flame} material={mats.flame} ref={(el) => { flames.current[idx] = el; }} visible={false} />
      <mesh
        geometry={geo.ring}
        material={mats.ice}
        position={[0, 0, 1.43]}
        visible={false}
        ref={(el) => { if (el) iceRings.current[idx] = el; }}
      />
    </group>
  );

  const mainGear = (side: 1 | -1, idx: number) => (
    <group position={[1.35 * side, -0.5, -0.9]} ref={(el) => { gearMain.current[idx] = el; }}>
      <mesh geometry={geo.cyl} material={mats.metal} position={[0, -0.55, 0]} scale={[0.045, 1.07, 0.045]} castShadow />
      <group position={[0, -1.12, 0]}>
        {[-0.2, 0.2].map((zz) =>
          [-0.13, 0.13].map((xx) => (
            <mesh
              key={`${zz}${xx}`}
              geometry={geo.cyl}
              material={mats.tire}
              position={[xx, 0, zz]}
              rotation={[0, 0, Math.PI / 2]}
              scale={[0.27, 0.16, 0.27]}
              castShadow
            />
          )),
        )}
      </group>
    </group>
  );

  return (
    <group>
      {/* ============================ FORWARD ============================ */}
      <group ref={setPart('fwd')}>
        <group ref={crumpleRef} position={[0, 0, SPLIT_FWD]}>
          <group position={[0, 0, -SPLIT_FWD]}>
            <mesh geometry={geo.fusFwd} material={mats.fus} castShadow receiveShadow />
            <mesh geometry={geo.capFwdBack} material={mats.skin} />
            <Decals matrices={windows.cab.fwd} material={mats.cabinGlass} />
            <Decals matrices={windows.cockpit} material={mats.cockpitGlass} />
            <group position={[0, -0.55, 4.15]} ref={gearNose}>
              <mesh geometry={geo.cyl} material={mats.metal} position={[0, -0.57, 0]} scale={[0.04, 1.15, 0.04]} castShadow />
              {[-0.13, 0.13].map((xx) => (
                <mesh
                  key={xx}
                  geometry={geo.cyl}
                  material={mats.tire}
                  position={[xx, -1.15, 0]}
                  rotation={[0, 0, Math.PI / 2]}
                  scale={[0.2, 0.12, 0.2]}
                  castShadow
                />
              ))}
            </group>
          </group>
        </group>
      </group>

      {/* ============================ CENTRE ============================ */}
      <group ref={setPart('mid')}>
        <mesh geometry={geo.fusMid} material={mats.fus} castShadow receiveShadow />
        <mesh geometry={geo.capMidFront} material={mats.skin} />
        <mesh geometry={geo.capMidBack} material={mats.skin} />
        <Decals matrices={windows.cab.mid} material={mats.cabinGlass} />
        {/* wing-body fairing */}
        <mesh geometry={geo.box} material={mats.skin} position={[0, -0.5, -0.5]} scale={[1.55, 0.3, 2.9]} />
        {mainGear(1, 0)}
        {mainGear(-1, 1)}
        {/* ram-air turbine */}
        <group position={[-0.62, -0.55, 1.5]} ref={ratGroup} visible={false}>
          <mesh geometry={geo.box} material={mats.metal} position={[-0.15, -0.15, 0]} rotation={[0, 0, 0.6]} scale={[0.04, 0.4, 0.04]} />
          <group position={[-0.3, -0.3, 0.1]} ref={ratProp}>
            <mesh geometry={geo.box} material={mats.dark} scale={[0.75, 0.07, 0.02]} />
            <mesh geometry={geo.box} material={mats.dark} scale={[0.07, 0.75, 0.02]} />
          </group>
        </group>
        <mesh ref={beacon} geometry={geo.box} material={mats.nav.beacon.clone()} position={[0, 0.72, 0.6]} scale={0.1} />
      </group>

      {/* ============================== AFT ============================== */}
      <group ref={setPart('aft')}>
        <mesh geometry={geo.fusAft} material={mats.fus} castShadow receiveShadow />
        <mesh geometry={geo.capAftFront} material={mats.skin} />
        <Decals matrices={windows.cab.aft} material={mats.cabinGlass} />
        <mesh geometry={geo.fin} material={mats.fin} castShadow />
        <group position={[0, 1.7, -6.08]}>
          <group ref={rudder}>
            <mesh geometry={geo.box} material={mats.fin} position={[0, 0, -0.2]} scale={[0.04, 1.7, 0.4]} castShadow />
          </group>
        </group>
        {([1, -1] as const).map((side, i) => (
          <group key={side} scale={[side, 1, 1]}>
            <mesh geometry={geo.stab} material={mats.skin} castShadow />
            <group position={[1.6, 0.45, -6.02]} quaternion={alignQuat(elevAxis)}>
              <group ref={(el) => { elevators.current[i] = el; }}>
                <mesh geometry={geo.box} material={mats.skin} position={[0, 0, -0.15]} scale={[1.4, 0.03, 0.3]} />
              </group>
            </group>
          </group>
        ))}
        <mesh geometry={geo.box} material={mats.nav.white} position={[0, 1.45, -6.12]} scale={0.1} />
        <mesh
          ref={(el) => { if (el) strobes.current[2] = el; }}
          geometry={geo.box}
          material={mats.nav.white.clone()}
          position={[0, 0.55, -6.28]}
          scale={0.09}
        />
      </group>

      {/* ============================== WINGS ============================== */}
      <group ref={setPart('wingL')}>{renderWing(1, 0)}</group>
      <group ref={setPart('wingR')}>{renderWing(-1, 1)}</group>

      {/* ============================== ENGINES ============================== */}
      <group ref={setPart('engL')}>{renderEngine(1, 0)}</group>
      <group ref={setPart('engR')}>{renderEngine(-1, 1)}</group>
    </group>
  );
}
