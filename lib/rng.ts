export const D2R = Math.PI / 180;
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const fract = (x: number) => x - Math.floor(x);
/** Deterministic hash helpers (stateless, safe to call every frame). */
export const hash1 = (n: number) => fract(Math.sin(n * 127.1 + 311.7) * 43758.5453123);
export const hash2 = (a: number, b: number) => fract(Math.sin(a * 127.1 + b * 311.7) * 43758.5453123);
export const hash3 = (a: number, b: number, c: number) =>
  fract(Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453123);
