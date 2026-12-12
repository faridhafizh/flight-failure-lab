export type Atmosphere = 'day' | 'dusk' | 'night' | 'storm' | 'fog' | 'ice';

export interface AtmosphereDef {
  label: string;
  skyTop: string;
  skyHorizon: string;
  skyBottom: string;
  sunDir: [number, number, number];
  sunColor: string;
  sunIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  fogColor: string;
  fogDensity: number;
  cloudLight: string;
  cloudDark: string;
  cloudOpacity: number;
  cloudCount: number;
  stars: boolean;
  precip: 'rain' | 'snow' | null;
  lightning: boolean;
  runwayLights: boolean;
  cabinLights: number;
  envIntensity: number;
  bloom: number;
  ground: { low: string; high: string; rock: string; snow: boolean };
  wetRunway: boolean;
}

export const ATMOSPHERES: Record<Atmosphere, AtmosphereDef> = {
  day: {
    label: 'CLEAR DAY',
    skyTop: '#2a64ad',
    skyHorizon: '#bcd8f0',
    skyBottom: '#9db8cf',
    sunDir: [0.45, 0.66, 0.35],
    sunColor: '#fff2dc',
    sunIntensity: 3.4,
    hemiSky: '#a9c9ee',
    hemiGround: '#5d7050',
    hemiIntensity: 1.1,
    fogColor: '#b5cde3',
    fogDensity: 0.00115,
    cloudLight: '#ffffff',
    cloudDark: '#aebfd4',
    cloudOpacity: 0.85,
    cloudCount: 70,
    stars: false,
    precip: null,
    lightning: false,
    runwayLights: false,
    cabinLights: 0,
    envIntensity: 1.0,
    bloom: 0.55,
    ground: { low: '#4f6b3a', high: '#7d8a55', rock: '#7b776f', snow: false },
    wetRunway: false,
  },
  dusk: {
    label: 'GOLDEN HOUR',
    skyTop: '#1d2b63',
    skyHorizon: '#ff9c5c',
    skyBottom: '#6e4458',
    sunDir: [0.75, 0.15, 0.6],
    sunColor: '#ffb070',
    sunIntensity: 3.2,
    hemiSky: '#7c8cc4',
    hemiGround: '#4a3340',
    hemiIntensity: 0.9,
    fogColor: '#dd9272',
    fogDensity: 0.0014,
    cloudLight: '#ffcfa6',
    cloudDark: '#7a5a7c',
    cloudOpacity: 0.85,
    cloudCount: 70,
    stars: false,
    precip: null,
    lightning: false,
    runwayLights: true,
    cabinLights: 0.55,
    envIntensity: 1.1,
    bloom: 0.8,
    ground: { low: '#4a5233', high: '#7a6a45', rock: '#6d6460', snow: false },
    wetRunway: false,
  },
  night: {
    label: 'NIGHT',
    skyTop: '#02050f',
    skyHorizon: '#0d1b3a',
    skyBottom: '#02040a',
    sunDir: [-0.4, 0.55, 0.35],
    sunColor: '#9fb8ff',
    sunIntensity: 1.1,
    hemiSky: '#22346b',
    hemiGround: '#06080f',
    hemiIntensity: 0.7,
    fogColor: '#0a1329',
    fogDensity: 0.002,
    cloudLight: '#27375e',
    cloudDark: '#0b1226',
    cloudOpacity: 0.6,
    cloudCount: 40,
    stars: true,
    precip: null,
    lightning: false,
    runwayLights: true,
    cabinLights: 1,
    envIntensity: 0.55,
    bloom: 1.0,
    ground: { low: '#1a2318', high: '#2a2d20', rock: '#2c2f36', snow: false },
    wetRunway: false,
  },
  storm: {
    label: 'THUNDERSTORM',
    skyTop: '#232a33',
    skyHorizon: '#59636f',
    skyBottom: '#3a424c',
    sunDir: [0.2, 0.5, 0.3],
    sunColor: '#c4d0de',
    sunIntensity: 1.2,
    hemiSky: '#8392a6',
    hemiGround: '#2c3138',
    hemiIntensity: 0.95,
    fogColor: '#5a6570',
    fogDensity: 0.0022,
    cloudLight: '#7d8793',
    cloudDark: '#2b3139',
    cloudOpacity: 0.95,
    cloudCount: 110,
    stars: false,
    precip: 'rain',
    lightning: true,
    runwayLights: true,
    cabinLights: 0.7,
    envIntensity: 0.7,
    bloom: 0.7,
    ground: { low: '#2f3a2c', high: '#4a5038', rock: '#555a60', snow: false },
    wetRunway: true,
  },
  fog: {
    label: 'NIGHT / IMC FOG',
    skyTop: '#0a0f16',
    skyHorizon: '#1d2833',
    skyBottom: '#0a0e14',
    sunDir: [-0.3, 0.45, 0.4],
    sunColor: '#8fa6c8',
    sunIntensity: 0.9,
    hemiSky: '#2c3b52',
    hemiGround: '#0b0f14',
    hemiIntensity: 0.8,
    fogColor: '#18222d',
    fogDensity: 0.0042,
    cloudLight: '#2e3b4a',
    cloudDark: '#10171f',
    cloudOpacity: 0.55,
    cloudCount: 50,
    stars: false,
    precip: null,
    lightning: false,
    runwayLights: true,
    cabinLights: 1,
    envIntensity: 0.5,
    bloom: 0.9,
    ground: { low: '#222b24', high: '#363b33', rock: '#3b4047', snow: false },
    wetRunway: false,
  },
  ice: {
    label: 'ICING / OVERCAST',
    skyTop: '#7694b2',
    skyHorizon: '#dbe7f1',
    skyBottom: '#aebfce',
    sunDir: [0.3, 0.38, 0.5],
    sunColor: '#eef6ff',
    sunIntensity: 1.8,
    hemiSky: '#cfe0f1',
    hemiGround: '#8c9eae',
    hemiIntensity: 1.2,
    fogColor: '#cddbe7',
    fogDensity: 0.0021,
    cloudLight: '#f4f9ff',
    cloudDark: '#9fb3c8',
    cloudOpacity: 0.92,
    cloudCount: 100,
    stars: false,
    precip: 'snow',
    lightning: false,
    runwayLights: false,
    cabinLights: 0.2,
    envIntensity: 1.0,
    bloom: 0.5,
    ground: { low: '#d8e2ea', high: '#eef4f9', rock: '#8e9aa6', snow: true },
    wetRunway: false,
  },
};
