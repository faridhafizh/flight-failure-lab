'use client';
import { useLayoutEffect, useMemo, useRef, type RefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { EffectComposer, Bloom, ChromaticAberration, Noise, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing';
import { BlendFunction, ToneMappingMode } from 'postprocessing';
import { damp3 } from 'maath/easing';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { simClock, useSim } from '@/lib/store';
import { groundHeight } from '@/lib/terrain';
import { lerp, smoothstep } from '@/lib/rng';
import { PARTS, makeMetrics, makePose, type FlightPlan } from '@/lib/flight';

/** values shared between camera rig and post-processing (no re-render needed) */
export const fx = { shake: 0 };

/* ------------------------------------------------------------------ *
 *  Clock + telemetry
 * ------------------------------------------------------------------ */

export function SimDriver({ plan, flashRef }: { plan: FlightPlan; flashRef: RefObject<HTMLDivElement | null> }) {
  const acc = useRef(0);
  const met = useMemo(() => makeMetrics(), []);
  useFrame((_, dt) => {
    const s = useSim.getState();
    if (s.playing) {
      simClock.t += Math.min(dt, 0.1) * s.speed;
      if (simClock.t >= plan.duration) {
        simClock.t = plan.duration;
        useSim.setState({ playing: false });
      }
    }
    acc.current += dt;
    if (acc.current > 0.05) {
      acc.current = 0;
      plan.metrics(simClock.t, met);
      s.setTel({ t: simClock.t, ...met });
    }
    if (flashRef.current) flashRef.current.style.opacity = String(Math.min(0.9, plan.flash(simClock.t)));
  });
  return null;
}

/* ------------------------------------------------------------------ *
 *  Cameras
 * ------------------------------------------------------------------ */

const FLIP_Y = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);

export function CameraRig({ plan, target }: { plan: FlightPlan; target: RefObject<THREE.Vector3> }) {
  const view = useSim((s) => s.view);
  const controls = useRef<OrbitControlsImpl>(null);
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const m = useMemo(
    () => ({
      pose: makePose(),
      vel: new THREE.Vector3(),
      velDir: new THREE.Vector3(0, 0, 1),
      base: new THREE.Vector3(),
      desired: new THREE.Vector3(),
      look: new THREE.Vector3(),
      delta: new THREE.Vector3(),
      prev: 'orbit' as string,
    }),
    [],
  );

  useLayoutEffect(() => {
    plan.planePose(simClock.t, m.pose);
    camera.position.copy(m.pose.pos).add(new THREE.Vector3(-15, 5.5, 19));
    m.base.copy(camera.position);
    controls.current?.target.copy(m.pose.pos);
    controls.current?.update();
  }, [plan, camera, m]);

  useFrame((state, dt) => {
    const t = simClock.t;
    const { pose, vel, velDir, base, desired, look, delta } = m;
    plan.planePose(t, pose);
    target.current?.copy(pose.pos);
    plan.velocity(t, vel);
    if (Math.hypot(vel.x, vel.z) > 1) {
      look.set(vel.x, 0, vel.z).normalize();
      velDir.lerp(look, 1 - Math.exp(-dt * 3)).normalize();
    }
    const shake = plan.shake(t);
    fx.shake = shake;
    const clock = state.clock.elapsedTime;
    const switched = m.prev !== view;
    const c = controls.current;
    let fov = 42;

    if (view === 'orbit') {
      if (c) {
        c.enabled = true;
        if (switched) {
          c.target.copy(pose.pos);
          camera.position.copy(pose.pos).add(look.set(-15, 5.5, 19));
        }
        delta.copy(pose.pos).sub(c.target);
        camera.position.add(delta);
        c.target.copy(pose.pos);
        c.autoRotate = t < 0.001 && !useSim.getState().playing;
        c.autoRotateSpeed = 0.9;
        c.update();
      }
    } else {
      if (c) c.enabled = false;
      if (view === 'chase') {
        fov = 55;
        desired.copy(pose.pos).addScaledVector(velDir, -26);
        desired.y += 7.5;
        if (switched) base.copy(desired);
        else damp3(base, desired, 0.22, dt);
        look.copy(pose.pos).addScaledVector(velDir, 9);
      } else if (view === 'cinema') {
        fov = 36;
        const ang = 0.8 + clock * 0.14;
        let dist = 38 + 7 * Math.sin(clock * 0.21);
        let h = 8;
        if (plan.impactT != null && t > plan.impactT) {
          const w = smoothstep(0.2, 2.2, t - plan.impactT);
          dist = lerp(dist, 85, w);
          h = lerp(h, 20, w);
        }
        desired.set(pose.pos.x + Math.sin(ang) * dist, pose.pos.y + h, pose.pos.z + Math.cos(ang) * dist);
        if (switched) base.copy(desired);
        else damp3(base, desired, 0.45, dt);
        look.copy(pose.pos).setY(pose.pos.y + 1);
      }
      if (view === 'cockpit') {
        fov = 78;
        base.set(0, 0.42, 4.75).applyQuaternion(pose.quat).add(pose.pos);
        camera.position.copy(base);
        camera.quaternion.copy(pose.quat).multiply(FLIP_Y);
      } else {
        const gh = groundHeight(plan.terrain, base.x, base.z) + 2.5;
        if (base.y < gh) base.y = gh;
        camera.position.copy(base);
        camera.lookAt(look);
      }
      const a = shake * (view === 'cockpit' ? 0.12 : 0.28);
      if (a > 0.001) {
        camera.position.x += (Math.sin(clock * 53.1) + Math.sin(clock * 37.7)) * 0.5 * a;
        camera.position.y += (Math.sin(clock * 47.3) + Math.sin(clock * 29.9)) * 0.5 * a;
        camera.position.z += Math.sin(clock * 41.9) * 0.4 * a;
        camera.rotateZ(Math.sin(clock * 43.3) * a * 0.025);
      }
    }
    m.prev = view;
    // Tall/narrow viewports crop the aircraft horizontally. Widen the vertical
    // FOV so the horizontal framing matches the desktop view (cockpit keeps its
    // authored FOV because the camera sits inside the airframe).
    const aspect = state.size.width / Math.max(1, state.size.height);
    let targetFov = fov;
    if (view !== 'cockpit' && aspect < 1) {
      const half = Math.tan((fov * Math.PI) / 360) / aspect;
      targetFov = (2 * Math.atan(half) * 180) / Math.PI;
    }
    camera.fov = lerp(camera.fov, targetFov, 1 - Math.exp(-dt * 4));
    camera.updateProjectionMatrix();
  });

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      minDistance={6}
      maxDistance={260}
      maxPolarAngle={Math.PI * 0.55}
      enablePan={false}
    />
  );
}

/* ------------------------------------------------------------------ *
 *  Dynamic light cast by burning sections
 * ------------------------------------------------------------------ */

export function FireLight({ plan }: { plan: FlightPlan }) {
  const ref = useRef<THREE.PointLight>(null);
  const pose = useMemo(() => makePose(), []);
  const sum = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ clock }) => {
    const l = ref.current;
    if (!l) return;
    const t = simClock.t;
    let n = 0;
    sum.set(0, 0, 0);
    for (const p of PARTS) {
      const w = plan.fireWindow(p);
      if (!w || t < w[0] || t > w[1]) continue;
      plan.partPose(p, t, pose);
      sum.add(pose.pos);
      n++;
    }
    if (!n) {
      l.intensity = 0;
      return;
    }
    l.position.copy(sum).divideScalar(n).add(new THREE.Vector3(0, 1.2, 0));
    l.intensity = (140 + 90 * Math.sqrt(n)) * (0.8 + 0.2 * Math.sin(clock.elapsedTime * 31) + 0.1 * Math.sin(clock.elapsedTime * 57));
  });
  return <pointLight ref={ref} color="#ff7a24" intensity={0} distance={70} decay={1.6} />;
}

/* ------------------------------------------------------------------ *
 *  Post-processing chain
 * ------------------------------------------------------------------ */

export function PostFX({ bloom, low = false }: { bloom: number; low?: boolean }) {
  const ca = useRef<{ offset: THREE.Vector2 } | null>(null);
  const offset = useMemo(() => new THREE.Vector2(0.0004, 0.0004), []);
  useFrame(() => {
    const k = 0.0004 + fx.shake * 0.0008;
    offset.set(k, k);
  });
  return (
    <EffectComposer multisampling={0} enableNormalPass={false}>
      <Bloom intensity={bloom} luminanceThreshold={0.92} luminanceSmoothing={0.25} mipmapBlur radius={low ? 0.55 : 0.72} />
      {!low && (
        <ChromaticAberration ref={ca as never} offset={offset} radialModulation={false} modulationOffset={0} blendFunction={BlendFunction.NORMAL} />
      )}
      {!low && <Noise opacity={0.04} blendFunction={BlendFunction.SOFT_LIGHT} />}
      <Vignette eskil={false} offset={0.22} darkness={0.7} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      {!low && <SMAA />}
    </EffectComposer>
  );
}
