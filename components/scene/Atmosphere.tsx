'use client';
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer, Stars } from '@react-three/drei';
import * as THREE from 'three';
import { hash1, fract } from '@/lib/rng';
import type { AtmosphereDef } from '@/lib/atmosphere';

/** shared, mutable lightning state (read by sky + lights, no React re-render) */
export const weather = { flash: 0 };

/* ------------------------------------------------------------------ *
 *  Sky dome
 * ------------------------------------------------------------------ */

const SKY_V = /* glsl */ `
varying vec3 vDir;
void main(){
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const SKY_F = /* glsl */ `
uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uBottom;
uniform vec3 uSunDir; uniform vec3 uSunColor; uniform float uFlash;
varying vec3 vDir;
void main(){
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 col = h > 0.0 ? mix(uHorizon, uTop, pow(h, 0.5)) : mix(uHorizon, uBottom, pow(-h, 0.45));
  float sd = max(dot(d, normalize(uSunDir)), 0.0);
  col += uSunColor * (pow(sd, 700.0) * 7.0 + pow(sd, 40.0) * 0.55 + pow(sd, 6.0) * 0.18);
  col += vec3(0.8, 0.88, 1.0) * uFlash * (0.35 + 0.65 * smoothstep(-0.1, 0.6, h));
  gl_FragColor = vec4(col, 1.0);
}`;

function SkyDome({ atm }: { atm: AtmosphereDef }) {
  const mesh = useRef<THREE.Mesh>(null);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: SKY_V,
        fragmentShader: SKY_F,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          uTop: { value: new THREE.Color(atm.skyTop) },
          uHorizon: { value: new THREE.Color(atm.skyHorizon) },
          uBottom: { value: new THREE.Color(atm.skyBottom) },
          uSunDir: { value: new THREE.Vector3(...atm.sunDir).normalize() },
          uSunColor: { value: new THREE.Color(atm.sunColor) },
          uFlash: { value: 0 },
        },
      }),
    [atm],
  );
  useFrame(({ camera }) => {
    mesh.current?.position.copy(camera.position);
    material.uniforms.uFlash.value = weather.flash;
  });
  return (
    <mesh ref={mesh} material={material} renderOrder={-100} frustumCulled={false}>
      <sphereGeometry args={[4000, 32, 20]} />
    </mesh>
  );
}

/* ------------------------------------------------------------------ *
 *  Sun / moon with a shadow frustum that follows the aircraft
 * ------------------------------------------------------------------ */

function Lights({ atm, target }: { atm: AtmosphereDef; target: React.RefObject<THREE.Vector3> }) {
  const sun = useRef<THREE.DirectionalLight>(null);
  const hemi = useRef<THREE.HemisphereLight>(null);
  const dir = useMemo(() => new THREE.Vector3(...atm.sunDir).normalize(), [atm]);

  useFrame(({ clock }) => {
    const l = sun.current;
    if (!l || !target.current) return;
    if (atm.lightning) {
      // pseudo-random lightning strikes: a few flickers every ~3 s
      const x = clock.elapsedTime * 0.33;
      const k = Math.floor(x);
      const ph = fract(x);
      weather.flash = hash1(k * 1.7) > 0.4 ? Math.exp(-ph * 14) * (0.55 + 0.45 * Math.sin(ph * 130)) : 0;
    } else weather.flash = 0;
    l.position.copy(target.current).addScaledVector(dir, 180);
    l.target.position.copy(target.current);
    l.target.updateMatrixWorld();
    l.intensity = atm.sunIntensity + weather.flash * 4;
    if (hemi.current) hemi.current.intensity = atm.hemiIntensity + weather.flash * 2.5;
  });

  return (
    <>
      <directionalLight
        ref={sun}
        color={atm.sunColor}
        intensity={atm.sunIntensity}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-45}
        shadow-camera-right={45}
        shadow-camera-top={45}
        shadow-camera-bottom={-45}
        shadow-camera-near={1}
        shadow-camera-far={420}
        shadow-bias={-0.0004}
        shadow-normalBias={0.06}
      />
      <hemisphereLight ref={hemi} args={[atm.hemiSky, atm.hemiGround, atm.hemiIntensity]} />
    </>
  );
}

/* ------------------------------------------------------------------ *
 *  Procedural reflections (no network / HDR download needed)
 * ------------------------------------------------------------------ */

function Reflections({ atm }: { atm: AtmosphereDef }) {
  const sd = atm.sunDir;
  const sunPos: [number, number, number] = [sd[0] * 12, sd[1] * 12, sd[2] * 12];
  return (
    <Environment resolution={256} frames={1} environmentIntensity={atm.envIntensity}>
      <color attach="background" args={[atm.skyTop]} />
      <Lightformer form="rect" intensity={1.6} color={atm.skyTop} position={[0, 10, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[30, 30, 1]} />
      {[0, 1, 2, 3].map((i) => (
        <Lightformer
          key={i}
          form="rect"
          intensity={1.4}
          color={atm.skyHorizon}
          position={[Math.sin((i * Math.PI) / 2) * 12, 2, Math.cos((i * Math.PI) / 2) * 12]}
          rotation={[0, ((i + 2) * Math.PI) / 2, 0]}
          scale={[26, 6, 1]}
        />
      ))}
      <Lightformer form="circle" intensity={14 * Math.min(2, atm.sunIntensity / 2)} color={atm.sunColor} position={sunPos} scale={5} target={[0, 0, 0]} />
      <Lightformer form="rect" intensity={0.5} color={atm.hemiGround} position={[0, -10, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[40, 40, 1]} />
    </Environment>
  );
}

/* ------------------------------------------------------------------ *
 *  Rain / snow streaks that wrap around the camera
 * ------------------------------------------------------------------ */

const PRECIP_V = /* glsl */ `
attribute float aEnd;
attribute float aSeed;
uniform float uTime; uniform vec3 uCam; uniform float uSpeed; uniform float uLen; uniform vec2 uWind;
varying float vA;
void main(){
  vec3 p = position;
  float y = mod(p.y - uTime * uSpeed * (0.8 + aSeed * 0.4), 60.0);
  vec3 w = vec3(p.x + uWind.x * y * 0.05, y, p.z + uWind.y * y * 0.05);
  w.x = mod(w.x - uCam.x + 60.0, 120.0) - 60.0 + uCam.x;
  w.z = mod(w.z - uCam.z + 60.0, 120.0) - 60.0 + uCam.z;
  w.y += uCam.y - 30.0;
  w.y += aEnd * uLen;
  w.x -= aEnd * uWind.x * uLen * 0.05;
  w.z -= aEnd * uWind.y * uLen * 0.05;
  vA = 1.0 - aEnd * 0.9;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;
const PRECIP_F = /* glsl */ `
uniform vec3 uColor; uniform float uAlpha;
varying float vA;
void main(){ gl_FragColor = vec4(uColor, uAlpha * vA); }`;

function Precip({ kind }: { kind: 'rain' | 'snow' }) {
  const { geometry, material } = useMemo(() => {
    const N = kind === 'rain' ? 2600 : 1400;
    const pos = new Float32Array(N * 2 * 3);
    const end = new Float32Array(N * 2);
    const seed = new Float32Array(N * 2);
    for (let i = 0; i < N; i++) {
      const x = (hash1(i * 1.1) - 0.5) * 120;
      const y = hash1(i * 2.3 + 1) * 60;
      const z = (hash1(i * 3.7 + 2) - 0.5) * 120;
      const s = hash1(i * 5.9 + 3);
      for (let k = 0; k < 2; k++) {
        pos.set([x, y, z], (i * 2 + k) * 3);
        end[i * 2 + k] = k;
        seed[i * 2 + k] = s;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    const m = new THREE.ShaderMaterial({
      vertexShader: PRECIP_V,
      fragmentShader: PRECIP_F,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uCam: { value: new THREE.Vector3() },
        uSpeed: { value: kind === 'rain' ? 42 : 4 },
        uLen: { value: kind === 'rain' ? 1.8 : 0.12 },
        uWind: { value: new THREE.Vector2(kind === 'rain' ? -14 : -6, 4) },
        uColor: { value: new THREE.Color(kind === 'rain' ? '#bcd0e6' : '#ffffff') },
        uAlpha: { value: kind === 'rain' ? 0.32 : 0.8 },
      },
    });
    return { geometry: g, material: m };
  }, [kind]);

  useFrame(({ clock, camera }) => {
    material.uniforms.uTime.value = clock.elapsedTime;
    material.uniforms.uCam.value.copy(camera.position);
  });
  return <lineSegments geometry={geometry} material={material} frustumCulled={false} renderOrder={20} />;
}

/* ------------------------------------------------------------------ */

export default function Atmosphere({
  atm, target,
}: { atm: AtmosphereDef; target: React.RefObject<THREE.Vector3> }) {
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    scene.fog = new THREE.FogExp2(atm.fogColor, atm.fogDensity);
    return () => {
      scene.fog = null;
    };
  }, [scene, atm]);
  return (
    <>
      <SkyDome atm={atm} />
      {atm.stars && <Stars radius={1800} depth={60} count={5000} factor={7} saturation={0} fade speed={0.4} />}
      <Lights atm={atm} target={target} />
      <Reflections atm={atm} />
      {atm.precip && <Precip kind={atm.precip} />}
    </>
  );
}
