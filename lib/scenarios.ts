import type { Atmosphere } from './atmosphere';
import type { TerrainKind } from './terrain';

export type ScenarioId =
  | 'engine-failure'
  | 'stall'
  | 'turbulence'
  | 'bird-strike'
  | 'gear-failure'
  | 'runway-overrun'
  | 'cfit'
  | 'midair'
  | 'icing'
  | 'fuel';

/** Airframe sections that can separate in flight. +X is the aircraft's LEFT side, nose points to +Z. */
export type PartName = 'fwd' | 'mid' | 'aft' | 'wingL' | 'wingR' | 'engL' | 'engR';
export type Vec3 = [number, number, number];
/** number = normalized timeline position (0..1) */
export type When = number | 'impact' | 'end';
export type PlanId = 'main' | 'traffic';
export type Maneuver = 'glide' | 'approach' | 'stall' | 'shake' | 'dive' | 'roll' | 'flutter';
export type Outcome = 'airborne' | 'crash' | 'belly' | 'overrun';

export interface FlightDef {
  terrain: TerrainKind;
  atmosphere: Atmosphere;
  /** playback length in seconds at 1x */
  duration: number;
  /** how long the real event lasted; used to convert the compressed playback into realistic rates (V/S) */
  realSeconds: number;
  /** values shown on the HUD at t = 0 */
  startAltFt: number;
  startSpeedKts: number;
  /** scene height at t = 0 (scene units, 1 unit ≈ 3.3 m) */
  h0: number;
  startX?: number;
  startZ: number;
  /** forward distance flown before impact / end of the sequence */
  travel: number;
  lateral?: number;
  sway?: number;
  /** sideways drift while sliding */
  veer?: number;
  /** nominal ground contact (0..1). null = never touches the ground */
  impactAt: number | null;
  outcome: Outcome;
  /** distance travelled after ground contact */
  slide: number;
  /** descent shape: 1 = linear, 2 = accelerating late */
  curve: number;
  maneuver: Maneuver;
  /** when the maneuver "breaks" (stall break, breakup, collision...) */
  onset?: number;
  spinTurns?: number;
  flare?: number;
  approachPitch?: number;
  gear: 'up' | 'down' | 'collapse';
  rest?: { pitch: number; roll: number; yaw: number };
  settle?: number;
}

export interface PartBreak {
  part: PartName;
  at: When;
  /** local-space impulse (units/s) */
  vel?: Vec3;
  /** angular velocity (rad/s) */
  spin?: Vec3;
}

export type EffectDef =
  | { kind: 'fire'; part: PartName; offset?: Vec3; from: When; to?: When; size?: number; plan?: PlanId }
  | { kind: 'smoke'; part: PartName; offset?: Vec3; from: When; to?: When; size?: number; dark?: number; plan?: PlanId }
  | { kind: 'sparks'; part: PartName; offset?: Vec3; from: When; to?: When }
  | { kind: 'spray'; part: PartName; offset?: Vec3; from: When; to?: When; tone: 'water' | 'dust' | 'snow' }
  | {
      kind: 'burst';
      at: When;
      part?: PartName;
      offset?: Vec3;
      plan?: PlanId;
      fireball?: boolean;
      dust?: 'dust' | 'snow' | 'smoke';
      vapor?: boolean;
      feathers?: boolean;
      debris?: number;
      shock?: boolean;
      flash?: number;
    };

export interface Callout {
  at: number;
  text: string;
  level: 'info' | 'caution' | 'warning';
}

export interface TrafficDef {
  color: string;
  collideAt: number;
  offset: Vec3;
  speed: number;
  scale: number;
  breaks: PartBreak[];
}

export interface CrashScenario {
  id: ScenarioId;
  title: string;
  code: string;
  severity: 'LOW' | 'MED' | 'HIGH' | 'CATASTROPHIC';
  phase: string;
  description: string;
  causes: string[];
  lesson: string;
  physics: {
    roll: number;
    pitch: number;
    yaw: number;
    altitudeDrop: number;
    speedLoss: number;
    fire: boolean;
    smoke: boolean;
    breakup: boolean;
  };
  color: string;
  flight: FlightDef;
  engineOut?: { engL?: number; engR?: number };
  rat?: number;
  ice?: [number, number];
  breaks: PartBreak[];
  effects: EffectDef[];
  traffic?: TrafficDef;
  callouts: Callout[];
}

export const scenarios: CrashScenario[] = [
  {
    id: 'engine-failure',
    title: 'Dual Engine Failure',
    code: 'EF-01',
    severity: 'HIGH',
    phase: 'Cruise',
    description: 'Complete loss of thrust at FL350. Ram air turbine deployed. Forced glide attempt.',
    causes: ['Fuel contamination', 'Volcanic ash', 'Mechanical fatigue'],
    lesson: 'Fly best-glide speed, run the engine restart checklist, deploy the RAT for hydraulics and pick a landing site early.',
    physics: { roll: 15, pitch: -12, yaw: 8, altitudeDrop: 80, speedLoss: 60, fire: false, smoke: true, breakup: false },
    color: '#f59e0b',
    flight: {
      terrain: 'field', atmosphere: 'dusk', duration: 16, realSeconds: 660,
      startAltFt: 35000, startSpeedKts: 480, h0: 90, startZ: -60, travel: 380,
      lateral: 14, sway: 1.2, impactAt: null, outcome: 'airborne', slide: 0, curve: 1.1,
      maneuver: 'glide', gear: 'up',
    },
    engineOut: { engL: 0.05, engR: 0.1 },
    rat: 0.14,
    breaks: [],
    effects: [
      { kind: 'smoke', part: 'engL', offset: [0, -0.1, -1.4], from: 0.06, size: 0.9, dark: 0.35 },
      { kind: 'smoke', part: 'engR', offset: [0, -0.1, -1.4], from: 0.1, size: 0.9, dark: 0.35 },
    ],
    callouts: [
      { at: 0.03, text: 'ENG 1 FLAMEOUT', level: 'caution' },
      { at: 0.09, text: 'ENG 2 FLAMEOUT', level: 'warning' },
      { at: 0.15, text: 'RAT DEPLOYED', level: 'info' },
      { at: 0.28, text: 'BEST GLIDE 250 KT', level: 'info' },
      { at: 0.55, text: 'RESTART FAILED', level: 'caution' },
      { at: 0.85, text: 'MAYDAY — SINK RATE', level: 'warning' },
    ],
  },
  {
    id: 'stall',
    title: 'Aerodynamic Stall',
    code: 'ST-02',
    severity: 'CATASTROPHIC',
    phase: 'Climb / Approach',
    description: 'AOA exceeds critical angle. Lift collapses, aircraft enters spin. TOGA insufficient.',
    causes: ['Pilot error', 'Ice on wings', 'Incorrect load'],
    lesson: 'Recognise the stall warning, lower the nose to reduce angle of attack, add power and level the wings: upset prevention & recovery training.',
    physics: { roll: 62, pitch: -38, yaw: 30, altitudeDrop: 100, speedLoss: 85, fire: false, smoke: false, breakup: false },
    color: '#ef4444',
    flight: {
      terrain: 'field', atmosphere: 'day', duration: 14, realSeconds: 70,
      startAltFt: 14000, startSpeedKts: 190, h0: 62, startZ: -80, travel: 70,
      lateral: 14, impactAt: 0.82, outcome: 'crash', slide: 16, curve: 1.5,
      maneuver: 'stall', spinTurns: 2.2, gear: 'up', rest: { pitch: -12, roll: 25, yaw: 0 }, settle: 8,
    },
    breaks: [
      { part: 'engL', at: 'impact', vel: [5, 3, 5], spin: [2, 1, 3] },
      { part: 'engR', at: 'impact', vel: [-5, 3, 5], spin: [-2, 1, -3] },
    ],
    effects: [
      { kind: 'burst', at: 'impact', part: 'fwd', offset: [0, -0.5, 1.5], dust: 'dust', debris: 46, shock: true, flash: 0.35 },
      { kind: 'smoke', part: 'mid', offset: [0, 0.5, 0], from: 'impact', size: 1.2, dark: 0.6 },
    ],
    callouts: [
      { at: 0.1, text: 'STALL WARNING', level: 'warning' },
      { at: 0.24, text: 'STICK SHAKER', level: 'warning' },
      { at: 0.42, text: 'WING DROP', level: 'warning' },
      { at: 0.6, text: 'SPIN — RECOVERY FAILED', level: 'warning' },
      { at: 0.76, text: 'PULL UP', level: 'warning' },
    ],
  },
  {
    id: 'turbulence',
    title: 'Severe Turbulence Breakup',
    code: 'TB-03',
    severity: 'CATASTROPHIC',
    phase: 'Cruise',
    description: 'Extreme clear-air turbulence exceeds airframe limits. Structural failure initiates.',
    causes: ['Jet stream shear', 'Thunderstorm CB', 'Mountain wave'],
    lesson: 'Seat belts on, slow to turbulence penetration speed, use weather radar to avoid convective cells and monitor SIGMET/PIREP reports.',
    physics: { roll: 100, pitch: -30, yaw: 45, altitudeDrop: 100, speedLoss: 40, fire: false, smoke: false, breakup: true },
    color: '#8b5cf6',
    flight: {
      terrain: 'field', atmosphere: 'storm', duration: 15, realSeconds: 140,
      startAltFt: 38000, startSpeedKts: 460, h0: 105, startZ: -80, travel: 260,
      lateral: 20, impactAt: 0.93, outcome: 'crash', slide: 20, curve: 2.2,
      maneuver: 'shake', onset: 0.36, gear: 'up', rest: { pitch: -6, roll: 80, yaw: 0 }, settle: 6,
    },
    breaks: [
      { part: 'wingL', at: 0.36, vel: [5, 3, -1], spin: [1.2, 0.4, 3.5] },
      { part: 'engL', at: 0.36, vel: [3, -1, 3], spin: [2, 1, 1] },
      { part: 'wingR', at: 0.385, vel: [-6, 3, -1], spin: [-1, 0.3, -3.2] },
      { part: 'engR', at: 0.4, vel: [-3, -1, 3], spin: [-2, 1, -1] },
      { part: 'aft', at: 0.43, vel: [0, 3, -6], spin: [2.5, 0.6, 1] },
    ],
    effects: [
      { kind: 'burst', at: 0.36, part: 'mid', offset: [0, 0.2, 0], vapor: true, debris: 36, flash: 0.45 },
      { kind: 'smoke', part: 'mid', offset: [0, 0, -1], from: 0.43, size: 1.3, dark: 0.2 },
      { kind: 'burst', at: 'impact', part: 'mid', offset: [0, 0, 0], dust: 'dust', debris: 70, shock: true, flash: 0.35 },
    ],
    callouts: [
      { at: 0.08, text: 'SEAT BELT SIGN ON', level: 'info' },
      { at: 0.2, text: 'SEVERE TURBULENCE', level: 'caution' },
      { at: 0.32, text: 'OVERSPEED / G-LOAD', level: 'warning' },
      { at: 0.36, text: 'STRUCTURAL FAILURE', level: 'warning' },
      { at: 0.6, text: 'MAYDAY MAYDAY', level: 'warning' },
    ],
  },
  {
    id: 'bird-strike',
    title: 'Multiple Bird Strike',
    code: 'BS-04',
    severity: 'MED',
    phase: 'Takeoff',
    description: 'Flock ingestion at V1. Windshield penetration, engine surge, hydraulics compromised.',
    causes: ['Migration season', 'Airport wildlife control fail'],
    lesson: 'Below V1 reject the takeoff; above V1 continue, fly the aircraft, run the fire checklist and return. Airports run wildlife-control programs.',
    physics: { roll: 10, pitch: -5, yaw: 15, altitudeDrop: 30, speedLoss: 35, fire: true, smoke: true, breakup: false },
    color: '#06b6d4',
    flight: {
      terrain: 'airport', atmosphere: 'day', duration: 14, realSeconds: 70,
      startAltFt: 900, startSpeedKts: 170, h0: 20, startZ: -100, travel: 330,
      lateral: 10, sway: 0.8, impactAt: null, outcome: 'airborne', slide: 0, curve: 1.0,
      maneuver: 'glide', gear: 'up',
    },
    engineOut: { engL: 0.12 },
    breaks: [],
    effects: [
      { kind: 'burst', at: 0.1, part: 'fwd', offset: [0.9, 0.2, 2.2], feathers: true, flash: 0.2 },
      { kind: 'burst', at: 0.1, part: 'engL', offset: [0, 0, 1.2], feathers: true },
      { kind: 'fire', part: 'engL', offset: [0, 0, -1.2], from: 0.16, size: 1.0 },
      { kind: 'smoke', part: 'engL', offset: [0, 0, -1.3], from: 0.12, size: 1.1, dark: 0.7 },
      { kind: 'smoke', part: 'engR', offset: [0, 0, -1.3], from: 0.22, to: 0.5, size: 0.8, dark: 0.3 },
    ],
    callouts: [
      { at: 0.07, text: 'BIRD STRIKE', level: 'warning' },
      { at: 0.12, text: 'ENG 1 SURGE', level: 'caution' },
      { at: 0.18, text: 'ENG 1 FIRE', level: 'warning' },
      { at: 0.3, text: 'FIRE BOTTLE DISCHARGED', level: 'info' },
      { at: 0.55, text: 'RETURN TO FIELD', level: 'info' },
    ],
  },
  {
    id: 'gear-failure',
    title: 'Landing Gear Collapse',
    code: 'LG-05',
    severity: 'HIGH',
    phase: 'Landing',
    description: 'Main gear fails to lock. Belly landing with sparks, fuselage friction fire.',
    causes: ['Hydraulic leak', 'Sensor fault', 'Hard landing damage'],
    lesson: 'Try alternate extension, request a fly-by inspection, foam the runway and brief an evacuation. Touch down slowly and keep the wings level.',
    physics: { roll: 5, pitch: 8, yaw: 5, altitudeDrop: 100, speedLoss: 90, fire: true, smoke: true, breakup: false },
    color: '#f97316',
    flight: {
      terrain: 'airport', atmosphere: 'dusk', duration: 15, realSeconds: 14,
      startAltFt: 150, startSpeedKts: 140, h0: 7.5, startZ: -190, travel: 235,
      impactAt: 0.3, outcome: 'belly', slide: 190, curve: 1.2, veer: 3,
      maneuver: 'approach', approachPitch: -2, flare: 6, gear: 'collapse',
      rest: { pitch: 1, roll: 3, yaw: 0 }, settle: 6,
    },
    breaks: [],
    effects: [
      { kind: 'sparks', part: 'engL', offset: [0, -0.55, 0.2], from: 'impact', to: 0.85 },
      { kind: 'sparks', part: 'engR', offset: [0, -0.55, 0.2], from: 'impact', to: 0.85 },
      { kind: 'sparks', part: 'mid', offset: [0, -0.7, -1.4], from: 'impact', to: 0.75 },
      { kind: 'spray', part: 'mid', offset: [0, -1.4, -2.5], from: 'impact', to: 'end', tone: 'dust' },
      { kind: 'burst', at: 'impact', part: 'mid', offset: [0, -1.4, -0.5], dust: 'dust', flash: 0.15 },
      { kind: 'fire', part: 'engL', offset: [0, -0.2, -0.4], from: 0.38, size: 0.9 },
      { kind: 'smoke', part: 'engL', offset: [0, 0.1, -0.4], from: 0.36, size: 1.2, dark: 0.7 },
      { kind: 'smoke', part: 'mid', offset: [0, 0.9, 0], from: 0.5, size: 1.4, dark: 0.8 },
    ],
    callouts: [
      { at: 0.04, text: 'GEAR UNSAFE', level: 'warning' },
      { at: 0.1, text: 'ALTN GEAR EXTEND — FAIL', level: 'caution' },
      { at: 0.2, text: 'BRACE BRACE', level: 'warning' },
      { at: 0.3, text: 'TOUCHDOWN — GEAR COLLAPSE', level: 'warning' },
      { at: 0.55, text: 'EVACUATE', level: 'warning' },
    ],
  },
  {
    id: 'runway-overrun',
    title: 'Runway Overrun',
    code: 'RO-06',
    severity: 'HIGH',
    phase: 'Landing',
    description: 'Wet runway, late touchdown, brake fade. Aircraft exits at 80kts into EMAS.',
    causes: ['Aquaplaning', 'Tailwind', 'Brake overheat'],
    lesson: 'Fly a stabilized approach, touch down in the zone, use max braking and reverse early, and go around if the landing looks long. EMAS beds arrest overruns.',
    physics: { roll: 0, pitch: 3, yaw: 12, altitudeDrop: 100, speedLoss: 85, fire: false, smoke: true, breakup: false },
    color: '#eab308',
    flight: {
      terrain: 'airport', atmosphere: 'storm', duration: 17, realSeconds: 30,
      startAltFt: 120, startSpeedKts: 150, h0: 7.5, startZ: -90, travel: 240,
      impactAt: 0.22, outcome: 'overrun', slide: 440, curve: 1.1, veer: 8,
      maneuver: 'approach', approachPitch: -3, flare: 3, gear: 'down',
      rest: { pitch: -3, roll: 0, yaw: 14 }, settle: 3,
    },
    breaks: [],
    effects: [
      { kind: 'burst', at: 'impact', part: 'mid', offset: [0, -1.7, -0.8], dust: 'smoke', flash: 0.1 },
      { kind: 'spray', part: 'mid', offset: [1.2, -1.7, -1.4], from: 'impact', to: 0.96, tone: 'water' },
      { kind: 'spray', part: 'mid', offset: [-1.2, -1.7, -1.4], from: 'impact', to: 0.96, tone: 'water' },
      { kind: 'smoke', part: 'mid', offset: [0, -1.5, -0.8], from: 0.5, to: 'end', size: 0.9, dark: 0.1 },
      { kind: 'burst', at: 'end', part: 'fwd', offset: [0, -1.2, 1.5], dust: 'dust', flash: 0.1 },
    ],
    callouts: [
      { at: 0.08, text: 'RUNWAY WET — LONG LANDING', level: 'caution' },
      { at: 0.22, text: 'TOUCHDOWN +1,200 M', level: 'warning' },
      { at: 0.32, text: 'BRAKE FADE', level: 'warning' },
      { at: 0.55, text: 'RUNWAY END AHEAD', level: 'warning' },
      { at: 0.82, text: 'EMAS ARREST', level: 'info' },
    ],
  },
  {
    id: 'cfit',
    title: 'CFIT - Terrain Impact',
    code: 'CF-07',
    severity: 'CATASTROPHIC',
    phase: 'Descent',
    description: 'Controlled Flight Into Terrain due to spatial disorientation in IMC. TAWS ignored.',
    causes: ['Fog', 'Night IMC', 'Altimeter mis-set'],
    lesson: 'Respond to a TAWS PULL UP immediately with full thrust and max climb. Verify altimeter settings and minimum safe altitudes.',
    physics: { roll: 25, pitch: -12, yaw: 0, altitudeDrop: 100, speedLoss: 20, fire: true, smoke: true, breakup: true },
    color: '#dc2626',
    flight: {
      terrain: 'mountain', atmosphere: 'fog', duration: 15, realSeconds: 90,
      startAltFt: 7500, startSpeedKts: 210, h0: 88, startZ: -200, travel: 600,
      impactAt: 0.88, outcome: 'crash', slide: 10, curve: 1.0,
      maneuver: 'dive', gear: 'up', rest: { pitch: -5, roll: 20, yaw: 0 }, settle: 9,
    },
    breaks: [
      { part: 'wingL', at: 'impact', vel: [6, 5, 7], spin: [2, 1, 3.5] },
      { part: 'wingR', at: 'impact', vel: [-6, 5, 7], spin: [-2, 1, -3.5] },
      { part: 'engL', at: 'impact', vel: [4, 6, 9], spin: [3, 1, 1] },
      { part: 'engR', at: 'impact', vel: [-4, 6, 9], spin: [-3, 1, -1] },
      { part: 'aft', at: 'impact', vel: [0, 2, -3], spin: [1, 0.5, 0.6] },
    ],
    effects: [
      { kind: 'burst', at: 'impact', part: 'fwd', offset: [0, 0, 1.5], fireball: true, dust: 'dust', debris: 95, shock: true, flash: 1 },
      { kind: 'fire', part: 'mid', offset: [0, 0.3, 0], from: 'impact', size: 1.5 },
      { kind: 'fire', part: 'fwd', offset: [0, 0.2, 1], from: 'impact', size: 1.3 },
      { kind: 'fire', part: 'aft', offset: [0, 0.3, -1], from: 'impact', size: 1.1 },
      { kind: 'smoke', part: 'mid', offset: [0, 1, 0], from: 'impact', size: 2.2, dark: 0.95 },
      { kind: 'smoke', part: 'aft', offset: [0, 0.8, -1], from: 'impact', size: 1.8, dark: 0.9 },
    ],
    callouts: [
      { at: 0.2, text: 'MSA ALERT', level: 'caution' },
      { at: 0.45, text: 'TERRAIN AHEAD', level: 'warning' },
      { at: 0.62, text: 'PULL UP', level: 'warning' },
      { at: 0.76, text: 'PULL UP — TERRAIN TERRAIN', level: 'warning' },
    ],
  },
  {
    id: 'midair',
    title: 'Mid-Air Near Miss / Collision',
    code: 'MA-08',
    severity: 'CATASTROPHIC',
    phase: 'Cruise',
    description: 'TCAS failure, visual separation lost. Wingtip clipping, explosive decompression.',
    causes: ['ATC error', 'Transponder off', 'Military incursion'],
    lesson: 'Follow a TCAS resolution advisory over any ATC instruction, keep the transponder on, and maintain a visual lookout.',
    physics: { roll: -200, pitch: -35, yaw: 60, altitudeDrop: 100, speedLoss: 50, fire: true, smoke: true, breakup: true },
    color: '#be123c',
    flight: {
      terrain: 'field', atmosphere: 'day', duration: 16, realSeconds: 150,
      startAltFt: 36000, startSpeedKts: 470, h0: 100, startZ: -80, travel: 340,
      lateral: 12, impactAt: 0.9, outcome: 'crash', slide: 18, curve: 2.0,
      maneuver: 'roll', onset: 0.3, gear: 'up', rest: { pitch: -10, roll: 30, yaw: 0 }, settle: 7,
    },
    breaks: [
      { part: 'wingL', at: 0.3, vel: [5, 3, 1], spin: [1.5, 0.5, 3.8] },
      { part: 'engL', at: 0.3, vel: [4, -1, 3], spin: [2, 1, 1.2] },
      { part: 'aft', at: 0.34, vel: [0, 3, -5], spin: [2, 0.4, 1.2] },
    ],
    traffic: {
      color: '#38bdf8', collideAt: 0.3, offset: [6.2, 0.4, 0.8], speed: 54, scale: 0.8,
      breaks: [
        { part: 'fwd', at: 0.3, vel: [-9, 3, 2], spin: [1.2, 2.2, 0.6] },
        { part: 'mid', at: 0.3, vel: [2, 4, 0], spin: [0.5, 0.9, 1.6] },
        { part: 'aft', at: 0.3, vel: [10, 2, 1], spin: [1.4, -1.6, 1] },
        { part: 'wingL', at: 0.3, vel: [3, 6, 5], spin: [2, 1, 3] },
        { part: 'wingR', at: 0.3, vel: [-3, 5, -4], spin: [-2, 1, -3] },
        { part: 'engL', at: 0.3, vel: [3, 3, 7], spin: [3, 1, 1] },
        { part: 'engR', at: 0.3, vel: [-3, 3, -7], spin: [-3, 1, -1] },
      ],
    },
    effects: [
      { kind: 'burst', at: 0.3, part: 'wingL', offset: [4.6, 0.2, 0], fireball: true, vapor: true, debris: 38, flash: 0.9 },
      { kind: 'fire', part: 'mid', offset: [1.4, -0.2, 0], from: 0.3, size: 1.2 },
      { kind: 'smoke', part: 'mid', offset: [1.4, 0, 0], from: 0.3, size: 1.6, dark: 0.85 },
      { kind: 'fire', part: 'aft', offset: [0, 0.2, 0], from: 0.34, size: 1.0 },
      { kind: 'smoke', part: 'aft', offset: [0, 0.2, 0], from: 0.34, size: 1.4, dark: 0.8 },
      { kind: 'fire', part: 'fwd', offset: [0, 0, -1], from: 0.3, size: 1.2, plan: 'traffic' },
      { kind: 'smoke', part: 'fwd', offset: [0, 0, -1], from: 0.3, size: 1.5, dark: 0.9, plan: 'traffic' },
      { kind: 'fire', part: 'mid', offset: [0, 0, 0], from: 0.3, size: 1.2, plan: 'traffic' },
      { kind: 'smoke', part: 'aft', offset: [0, 0, 0], from: 0.3, size: 1.3, dark: 0.8, plan: 'traffic' },
      { kind: 'burst', at: 'impact', part: 'mid', offset: [0, 0, 0], fireball: true, dust: 'dust', debris: 80, shock: true, flash: 0.8 },
      { kind: 'fire', part: 'mid', offset: [0, 0.3, 0], from: 'impact', size: 1.5 },
    ],
    callouts: [
      { at: 0.1, text: 'TCAS: TRAFFIC', level: 'caution' },
      { at: 0.2, text: 'TCAS RA: CLIMB CLIMB', level: 'warning' },
      { at: 0.3, text: 'COLLISION', level: 'warning' },
      { at: 0.4, text: 'RAPID DECOMPRESSION', level: 'warning' },
      { at: 0.6, text: 'MAYDAY — UNCONTROLLED', level: 'warning' },
    ],
  },
  {
    id: 'icing',
    title: 'Severe Icing',
    code: 'IC-09',
    severity: 'HIGH',
    phase: 'Cruise / Holding',
    description: 'Supercooled droplets freeze on leading edges. Weight increases 15%, drag +40%.',
    causes: ['SLD conditions', 'De-ice boot failure', 'Holding in icing'],
    lesson: 'Use anti-ice early, leave icing conditions, keep extra speed margin and avoid holding in known icing layers.',
    physics: { roll: 35, pitch: -18, yaw: 10, altitudeDrop: 100, speedLoss: 65, fire: false, smoke: false, breakup: false },
    color: '#0ea5e9',
    flight: {
      terrain: 'field', atmosphere: 'ice', duration: 15, realSeconds: 120,
      startAltFt: 16000, startSpeedKts: 240, h0: 78, startZ: -60, travel: 250,
      lateral: -10, impactAt: 0.94, outcome: 'crash', slide: 20, curve: 2.0,
      maneuver: 'flutter', onset: 0.62, gear: 'up', rest: { pitch: -6, roll: 15, yaw: 0 }, settle: 7,
    },
    ice: [0.04, 0.6],
    breaks: [{ part: 'engL', at: 'impact', vel: [4, 3, 4], spin: [2, 1, 2] }],
    effects: [
      { kind: 'burst', at: 'impact', part: 'fwd', offset: [0, -0.4, 1], dust: 'snow', debris: 40, shock: true, flash: 0.25 },
      { kind: 'smoke', part: 'mid', offset: [0, 0.6, 0], from: 'impact', size: 1.0, dark: 0.5 },
    ],
    callouts: [
      { at: 0.05, text: 'ICE DETECTED', level: 'caution' },
      { at: 0.2, text: 'ANTI-ICE ON', level: 'info' },
      { at: 0.38, text: 'AIRSPEED DECAY', level: 'caution' },
      { at: 0.58, text: 'STALL WARNING', level: 'warning' },
      { at: 0.74, text: 'AUTOPILOT DISCONNECT', level: 'warning' },
      { at: 0.88, text: 'SINK RATE — PULL UP', level: 'warning' },
    ],
  },
  {
    id: 'fuel',
    title: 'Fuel Exhaustion',
    code: 'FE-10',
    severity: 'HIGH',
    phase: 'Cruise / Diversion',
    description: 'Fuel miscalculation, leak, or diversion without refuel. All engines flame out.',
    causes: ['Leak', 'FMS error', 'Weather diversion'],
    lesson: 'Plan reserves, declare a fuel emergency early (MAYDAY FUEL) and divert while you still have options. Fly best glide to a suitable field.',
    physics: { roll: 12, pitch: -10, yaw: 6, altitudeDrop: 100, speedLoss: 70, fire: false, smoke: false, breakup: false },
    color: '#a3a3a3',
    flight: {
      terrain: 'field', atmosphere: 'dusk', duration: 17, realSeconds: 420,
      startAltFt: 33000, startSpeedKts: 460, h0: 85, startZ: -80, travel: 430,
      lateral: -6, sway: 1.0, impactAt: 0.88, outcome: 'belly', slide: 85, curve: 1.15, veer: -2,
      maneuver: 'approach', approachPitch: -10, flare: 7, gear: 'up',
      rest: { pitch: 1, roll: 0, yaw: 0 }, settle: 5,
    },
    engineOut: { engL: 0.18, engR: 0.2 },
    rat: 0.24,
    breaks: [],
    effects: [
      { kind: 'smoke', part: 'engL', offset: [0, 0, -1.4], from: 0.18, to: 0.3, size: 0.6, dark: 0.15 },
      { kind: 'burst', at: 'impact', part: 'mid', offset: [0, -1.2, -0.5], dust: 'dust', flash: 0.15 },
      { kind: 'sparks', part: 'engL', offset: [0, -0.55, 0.2], from: 'impact', to: 0.97 },
      { kind: 'sparks', part: 'engR', offset: [0, -0.55, 0.2], from: 'impact', to: 0.97 },
      { kind: 'spray', part: 'mid', offset: [0, -1.2, -2.5], from: 'impact', to: 'end', tone: 'dust' },
    ],
    callouts: [
      { at: 0.05, text: 'FUEL LOW', level: 'caution' },
      { at: 0.15, text: 'FUEL EMPTY', level: 'warning' },
      { at: 0.19, text: 'ENG 1+2 FLAMEOUT', level: 'warning' },
      { at: 0.25, text: 'RAT DEPLOYED', level: 'info' },
      { at: 0.5, text: 'MAYDAY MAYDAY — FUEL', level: 'warning' },
      { at: 0.8, text: 'FORCED LANDING', level: 'caution' },
    ],
  },
];
