import * as THREE from 'three';
import { clamp } from '@/lib/rng';

/* ------------------------------------------------------------------ *
 *  Fuselage – surface of revolution with analytic normals
 *  Nose points to +Z, the seam of the livery texture runs along the belly.
 * ------------------------------------------------------------------ */

export const FUS = { zNose: 6.3, zTail: -6.3, R: 0.7, noseLen: 2.3, tailLen: 4.4 };

export function fusRadius(z: number): number {
  const { zNose, zTail, R, noseLen, tailLen } = FUS;
  const zn = zNose - noseLen;
  const zt = zTail + tailLen;
  if (z > zn) {
    const s = clamp((z - zn) / noseLen);
    return R * Math.pow(Math.max(0, 1 - Math.pow(s, 2.1)), 0.5);
  }
  if (z < zt) {
    const s = clamp((zt - z) / tailLen);
    return R * (1 - 0.88 * Math.pow(s, 1.75));
  }
  return R;
}

/** centre line: nose droops slightly, tail cone is up-swept */
export function fusCenterY(z: number): number {
  const { zNose, zTail, noseLen, tailLen } = FUS;
  const zn = zNose - noseLen;
  const zt = zTail + tailLen;
  if (z > zn) return -0.09 * Math.pow(clamp((z - zn) / noseLen), 2);
  if (z < zt) return 0.46 * Math.pow(clamp((zt - z) / tailLen), 2.1);
  return 0;
}

/** surface position + outward normal + circumferential tangent at (z, angle) */
export function fusSurface(z: number, a: number) {
  const e = 0.02;
  const R = fusRadius(z);
  const dR = (fusRadius(z + e) - fusRadius(z - e)) / (2 * e);
  const dC = (fusCenterY(z + e) - fusCenterY(z - e)) / (2 * e);
  const c = Math.cos(a);
  const s = Math.sin(a);
  const pos = new THREE.Vector3(R * c, R * s + fusCenterY(z), z);
  const normal = new THREE.Vector3(c, s, -dR - s * dC).normalize();
  const tangent = new THREE.Vector3(-s, c, 0);
  return { pos, normal, tangent };
}

export function createFuselageSegment(z0: number, z1: number, segs = 48): THREE.BufferGeometry {
  const len = z1 - z0;
  const rings = Math.max(4, Math.ceil(len * 9));
  const L = FUS.zNose - FUS.zTail;
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];

  for (let i = 0; i <= rings; i++) {
    const z = z0 + (len * i) / rings;
    for (let j = 0; j <= segs; j++) {
      const a = -Math.PI / 2 + (j / segs) * Math.PI * 2;
      const { pos, normal } = fusSurface(z, a);
      positions.push(pos.x, pos.y, pos.z);
      normals.push(normal.x, normal.y, normal.z);
      uvs.push(j / segs, (z - FUS.zTail) / L);
    }
  }
  const row = segs + 1;
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < segs; j++) {
      const a = i * row + j;
      const b = (i + 1) * row + j;
      index.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(index);
  g.computeBoundingSphere();
  return g;
}

/** flat disc closing a cut fuselage section (used when sections separate) */
export function createFuselageCap(z: number, facing: 1 | -1, segs = 40): THREE.BufferGeometry {
  const R = fusRadius(z);
  const cy = fusCenterY(z);
  const g = new THREE.CircleGeometry(R, segs);
  if (facing < 0) g.rotateY(Math.PI);
  g.translate(0, cy, z);
  return g;
}

/* ------------------------------------------------------------------ *
 *  Lofted lifting surfaces (wing, stabiliser, fin) with real airfoil sections
 * ------------------------------------------------------------------ */

export interface Section {
  le: [number, number, number];
  chord: number;
  /** thickness ratio (0.12 = 12 %) */
  thick: number;
}

function airfoilLoop(n: number, camber: number) {
  const pts: { c: number; t: number }[] = [];
  const yt = (c: number) =>
    5 * (0.2969 * Math.sqrt(c) - 0.126 * c - 0.3516 * c * c + 0.2843 * c ** 3 - 0.1036 * c ** 4);
  const cos = (k: number) => 0.5 * (1 - Math.cos((Math.PI * k) / (n - 1)));
  for (let k = n - 1; k >= 0; k--) {
    const c = cos(k);
    pts.push({ c, t: yt(c) + camber * 4 * c * (1 - c) });
  }
  for (let k = 1; k < n; k++) {
    const c = cos(k);
    pts.push({ c, t: -yt(c) + camber * 4 * c * (1 - c) });
  }
  return pts;
}

export function loftSurface(
  sections: Section[],
  opts: { thickAxis: 'y' | 'x'; camber?: number; cap?: boolean } = { thickAxis: 'y' },
): THREE.BufferGeometry {
  const loop = airfoilLoop(13, opts.camber ?? 0.015);
  const M = loop.length;
  const verts: THREE.Vector3[][] = sections.map((s) =>
    loop.map((p) => {
      const v = new THREE.Vector3(s.le[0], s.le[1], s.le[2]);
      v.z -= p.c * s.chord;
      if (opts.thickAxis === 'y') v.y += p.t * s.chord * s.thick * 2;
      else v.x += p.t * s.chord * s.thick * 2;
      return v;
    }),
  );
  const centroids = verts.map((ring) => {
    const c = new THREE.Vector3();
    ring.forEach((v) => c.add(v));
    return c.divideScalar(ring.length);
  });

  const positions: number[] = [];
  const index: number[] = [];
  const push = (v: THREE.Vector3) => {
    positions.push(v.x, v.y, v.z);
    return positions.length / 3 - 1;
  };

  const ids = verts.map((ring) => ring.map(push));
  const tri = (a: number, b: number, c: number, outward: THREE.Vector3) => {
    const A = new THREE.Vector3(positions[a * 3], positions[a * 3 + 1], positions[a * 3 + 2]);
    const B = new THREE.Vector3(positions[b * 3], positions[b * 3 + 1], positions[b * 3 + 2]);
    const C = new THREE.Vector3(positions[c * 3], positions[c * 3 + 1], positions[c * 3 + 2]);
    const n = new THREE.Vector3().subVectors(B, A).cross(new THREE.Vector3().subVectors(C, A));
    if (n.dot(outward) < 0) index.push(a, c, b);
    else index.push(a, b, c);
  };

  for (let i = 0; i < sections.length - 1; i++) {
    for (let k = 0; k < M; k++) {
      const k2 = (k + 1) % M;
      const a = ids[i][k];
      const b = ids[i][k2];
      const c = ids[i + 1][k];
      const d = ids[i + 1][k2];
      const mid = new THREE.Vector3(
        (positions[a * 3] + positions[d * 3]) / 2,
        (positions[a * 3 + 1] + positions[d * 3 + 1]) / 2,
        (positions[a * 3 + 2] + positions[d * 3 + 2]) / 2,
      );
      const out = mid.sub(centroids[i].clone().lerp(centroids[i + 1], 0.5));
      tri(a, b, c, out);
      tri(b, d, c, out);
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(index);
  g.computeVertexNormals();

  if (opts.cap !== false) {
    // flat tip cap (separate vertices => hard edge)
    const last = sections.length - 1;
    const span = centroids[last].clone().sub(centroids[last - 1]).normalize();
    const capPos: number[] = [];
    const capIdx: number[] = [];
    verts[last].forEach((v) => capPos.push(v.x, v.y, v.z));
    capPos.push(centroids[last].x, centroids[last].y, centroids[last].z);
    const cIdx = verts[last].length;
    for (let k = 0; k < M; k++) {
      const k2 = (k + 1) % M;
      const A = verts[last][k];
      const B = verts[last][k2];
      const C = centroids[last];
      const n = new THREE.Vector3().subVectors(B, A).cross(new THREE.Vector3().subVectors(C, A));
      if (n.dot(span) < 0) capIdx.push(k, cIdx, k2);
      else capIdx.push(k, k2, cIdx);
    }
    const capGeo = new THREE.BufferGeometry();
    capGeo.setAttribute('position', new THREE.Float32BufferAttribute(capPos, 3));
    capGeo.setIndex(capIdx);
    capGeo.computeVertexNormals();
    return mergeGeos([g, capGeo]);
  }
  return g;
}

function mergeGeos(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const idx: number[] = [];
  let offset = 0;
  for (const g of list) {
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      nor.push(n.getX(i), n.getY(i), n.getZ(i));
    }
    const ix = g.getIndex()!;
    for (let i = 0; i < ix.count; i++) idx.push(ix.getX(i) + offset);
    offset += p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setIndex(idx);
  out.computeBoundingSphere();
  return out;
}

/* ------------------------------------------------------------------ *
 *  Concrete airliner parts (left side = +X, right side is mirrored in the scene graph)
 * ------------------------------------------------------------------ */

export const WING_SECTIONS: Section[] = [
  { le: [0.45, -0.3, 0.95], chord: 3.3, thick: 0.13 },
  { le: [2.7, -0.1, -0.25], chord: 2.0, thick: 0.115 },
  { le: [5.7, 0.17, -1.85], chord: 0.85, thick: 0.1 },
];
export const WINGLET_SECTIONS: Section[] = [
  { le: [5.7, 0.17, -1.85], chord: 0.85, thick: 0.1 },
  { le: [6.1, 1.15, -2.35], chord: 0.38, thick: 0.1 },
];
export const STAB_SECTIONS: Section[] = [
  { le: [0.3, 0.38, -4.35], chord: 1.55, thick: 0.1 },
  { le: [2.6, 0.5, -5.5], chord: 0.62, thick: 0.09 },
];
export const FIN_SECTIONS: Section[] = [
  { le: [0, 0.5, -3.1], chord: 3.0, thick: 0.1 },
  { le: [0, 2.85, -5.0], chord: 1.1, thick: 0.085 },
];

export function createWingGeometry() {
  return loftSurface(WING_SECTIONS, { thickAxis: 'y', camber: 0.02 });
}
export function createWingletGeometry() {
  return loftSurface(WINGLET_SECTIONS, { thickAxis: 'x', camber: 0 });
}
export function createStabGeometry() {
  return loftSurface(STAB_SECTIONS, { thickAxis: 'y', camber: 0 });
}
export function createFinGeometry() {
  return loftSurface(FIN_SECTIONS, { thickAxis: 'x', camber: 0, cap: true });
}

/** wing leading edge height at x, used to place control surfaces and pylons */
export function wingLE(x: number): { y: number; z: number; chord: number } {
  const [a, b, c] = WING_SECTIONS;
  const seg = x < b.le[0] ? [a, b] : [b, c];
  const t = clamp((x - seg[0].le[0]) / (seg[1].le[0] - seg[0].le[0]));
  return {
    y: seg[0].le[1] + (seg[1].le[1] - seg[0].le[1]) * t,
    z: seg[0].le[2] + (seg[1].le[2] - seg[0].le[2]) * t,
    chord: seg[0].chord + (seg[1].chord - seg[0].chord) * t,
  };
}

export function createNacelleGeometry() {
  const pts = [
    [0.4, 1.45], [0.455, 1.43], [0.52, 1.34], [0.555, 1.15], [0.565, 0.6], [0.55, -0.2],
    [0.5, -0.85], [0.42, -1.25], [0.34, -1.45],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const g = new THREE.LatheGeometry(pts, 40);
  g.rotateX(Math.PI / 2);
  return g;
}
export function createNacelleInnerGeometry() {
  const pts = [[0.395, 1.45], [0.385, 1.1], [0.375, 0.85]].map(([r, y]) => new THREE.Vector2(r, y));
  const g = new THREE.LatheGeometry(pts, 32);
  g.rotateX(Math.PI / 2);
  return g;
}

/** builds transform matrices for flat decals (windows) hugging the fuselage */
export function windowMatrix(z: number, angleDeg: number, w: number, h: number) {
  const a = (angleDeg * Math.PI) / 180;
  const { pos, normal, tangent } = fusSurface(z, a);
  const xAxis = new THREE.Vector3().crossVectors(tangent, normal).normalize();
  const m = new THREE.Matrix4().makeBasis(xAxis.multiplyScalar(w), tangent.clone().multiplyScalar(h), normal);
  m.setPosition(pos.add(normal.clone().multiplyScalar(0.006)));
  return m;
}

/* ------------------------------------------------------------------ *
 *  Livery texture (painted on a canvas, wrapped around the fuselage)
 * ------------------------------------------------------------------ */

export function createLiveryTexture(accent: string): THREE.CanvasTexture {
  const W = 1024;
  const H = 2048;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d')!;

  ctx.fillStyle = '#f3f5f8';
  ctx.fillRect(0, 0, W, H);

  // belly shading (u = 0 / 1 is the underside)
  const belly = ctx.createLinearGradient(0, 0, W * 0.2, 0);
  belly.addColorStop(0, '#9aa3ad');
  belly.addColorStop(1, 'rgba(243,245,248,0)');
  ctx.fillStyle = belly;
  ctx.fillRect(0, 0, W * 0.2, H);
  const belly2 = ctx.createLinearGradient(W, 0, W * 0.8, 0);
  belly2.addColorStop(0, '#9aa3ad');
  belly2.addColorStop(1, 'rgba(243,245,248,0)');
  ctx.fillStyle = belly2;
  ctx.fillRect(W * 0.8, 0, W * 0.2, H);

  // crown shading
  const crown = ctx.createLinearGradient(W * 0.42, 0, W * 0.58, 0);
  crown.addColorStop(0, 'rgba(210,216,224,0)');
  crown.addColorStop(0.5, 'rgba(210,216,224,0.55)');
  crown.addColorStop(1, 'rgba(210,216,224,0)');
  ctx.fillStyle = crown;
  ctx.fillRect(W * 0.42, 0, W * 0.16, H);

  // cheat-line + pin-stripe (both flanks)
  const stripe = (u0: number, u1: number, col: string, a = 1) => {
    ctx.globalAlpha = a;
    ctx.fillStyle = col;
    ctx.fillRect(u0 * W, 0, (u1 - u0) * W, H);
    ctx.fillRect((1 - u1) * W, 0, (u1 - u0) * W, H);
    ctx.globalAlpha = 1;
  };
  stripe(0.186, 0.226, accent);
  stripe(0.236, 0.246, '#1b2433');

  // nose paint
  const nose = ctx.createLinearGradient(0, 0, 0, H * 0.1);
  nose.addColorStop(0, '#cdd3da');
  nose.addColorStop(1, 'rgba(243,245,248,0)');
  ctx.fillStyle = nose;
  ctx.fillRect(0, 0, W, H * 0.1);

  // titles
  ctx.fillStyle = '#17202e';
  ctx.font = '700 62px Inter, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.save();
  ctx.translate(0.332 * W, H * 0.46);
  ctx.rotate(Math.PI / 2);
  ctx.fillText('FLIGHT FAILURE LAB', 0, 0);
  ctx.restore();
  ctx.save();
  ctx.translate((1 - 0.332) * W, H * 0.46);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText('FLIGHT FAILURE LAB', 0, 0);
  ctx.restore();

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.wrapS = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}
