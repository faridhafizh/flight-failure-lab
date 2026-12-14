'use client';
import { useMemo, useRef, type RefObject } from 'react';
import * as THREE from 'three';
import { useSim } from '@/lib/store';
import { ATMOSPHERES } from '@/lib/atmosphere';
import { buildMainPlan, buildTrafficPlan } from '@/lib/flight';
import { buildEffects } from '@/lib/effects';
import type { CrashScenario } from '@/lib/scenarios';
import Airliner from './Airliner';
import Atmosphere from './Atmosphere';
import World from './World';
import { CloudField, DebrisLayer, ParticleLayer, ShockLayer } from './Particles';
import { CameraRig, FireLight, PostFX, SimDriver } from './Systems';

function SceneContent({ sc, flashRef, low }: { sc: CrashScenario; flashRef: RefObject<HTMLDivElement | null>; low: boolean }) {
  const atm = ATMOSPHERES[sc.flight.atmosphere];
  const target = useRef(new THREE.Vector3(0, 0, 0));
  const { main, traffic, fx } = useMemo(() => {
    const main = buildMainPlan(sc);
    const traffic = buildTrafficPlan(sc, main);
    return { main, traffic, fx: buildEffects(sc, main, traffic) };
  }, [sc]);

  return (
    <>
      <SimDriver plan={main} flashRef={flashRef} />
      <Atmosphere atm={atm} target={target} />
      <World kind={sc.flight.terrain} atm={atm} />
      <CloudField atm={atm} h0={sc.flight.h0} lowFlight={sc.flight.h0 < 45} />

      <Airliner plan={main} accent={sc.color} cabin={atm.cabinLights} crumple={sc.flight.outcome === 'crash'} />
      {traffic && sc.traffic && <Airliner plan={traffic} accent={sc.traffic.color} cabin={atm.cabinLights} main={false} />}

      <ParticleLayer bundle={fx} main={main} traffic={traffic} atm={atm} />
      <DebrisLayer specs={fx.debris} main={main} />
      <ShockLayer specs={fx.shocks} main={main} />
      <FireLight plan={main} />

      <CameraRig plan={main} target={target} />
      <PostFX bloom={atm.bloom} low={low} />
    </>
  );
}

export default function Scene({ flashRef, low = false }: { flashRef: RefObject<HTMLDivElement | null>; low?: boolean }) {
  const sc = useSim((s) => s.scenario);
  return <SceneContent key={sc.id} sc={sc} flashRef={flashRef} low={low} />;
}
