// Procedural island generation.
//  - FastNoiseLite: domain-warped FBm + ridged noise shape the island.
//  - meshoptimizer: the dense height grid is simplified into an adaptive
//    low-poly mesh that is used for rendering, Jolt collision and Recast input.
import FastNoiseLite from 'fastnoise-lite';
import { MeshoptSimplifier } from 'meshoptimizer';

export const WORLD_SIZE = 180;
const GRID_SEGMENTS = 200;

const smoothstep = (e0, e1, x) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

export function createHeightFunction(seed) {
  const base = new FastNoiseLite(seed);
  base.SetNoiseType(FastNoiseLite.NoiseType.OpenSimplex2);
  base.SetFractalType(FastNoiseLite.FractalType.FBm);
  base.SetFractalOctaves(5);
  base.SetFrequency(0.011);

  const ridge = new FastNoiseLite(seed + 101);
  ridge.SetNoiseType(FastNoiseLite.NoiseType.OpenSimplex2);
  ridge.SetFractalType(FastNoiseLite.FractalType.Ridged);
  ridge.SetFractalOctaves(4);
  ridge.SetFrequency(0.017);

  const warp = new FastNoiseLite(seed + 202);
  warp.SetDomainWarpType(FastNoiseLite.DomainWarpType.OpenSimplex2);
  warp.SetDomainWarpAmp(22);
  warp.SetFrequency(0.008);
  warp.SetFractalType(FastNoiseLite.FractalType.DomainWarpProgressive);
  warp.SetFractalOctaves(3);

  const half = WORLD_SIZE * 0.5;
  const p = { x: 0, y: 0 };

  return (x, z) => {
    p.x = x;
    p.y = z;
    warp.DomainWrap(p);
    const d = Math.hypot(p.x, p.y) / half;
    const land = 1 - smoothstep(0.42, 0.92, d);
    const b = base.GetNoise(p.x, p.y) * 0.5 + 0.5;
    const r = ridge.GetNoise(p.x, p.y) * 0.5 + 0.5;
    const mountains = Math.pow(r, 2.4) * smoothstep(0.35, 0.8, b) * 20;
    // gentle meadow in the middle so the spawn point is always friendly
    const meadow = 1 - smoothstep(6, 16, Math.hypot(x, z));
    let h = (1.6 + b * 5.5 + mountains) * land - 3.2 * (1 - land);
    h = h * (1 - meadow) + (2.2 + b * 1.2) * meadow;
    return h;
  };
}

export async function buildIsland(seed) {
  await MeshoptSimplifier.ready;
  const heightAt = createHeightFunction(seed);
  const n = GRID_SEGMENTS + 1;
  const step = WORLD_SIZE / GRID_SEGMENTS;
  const half = WORLD_SIZE * 0.5;

  const positions = new Float32Array(n * n * 3);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = -half + i * step;
      const z = -half + j * step;
      const o = (j * n + i) * 3;
      positions[o] = x;
      positions[o + 1] = heightAt(x, z);
      positions[o + 2] = z;
    }
  }

  const dense = new Uint32Array(GRID_SEGMENTS * GRID_SEGMENTS * 6);
  let k = 0;
  for (let j = 0; j < GRID_SEGMENTS; j++) {
    for (let i = 0; i < GRID_SEGMENTS; i++) {
      const a = j * n + i;
      const b = a + 1;
      const c = a + n;
      const d = c + 1;
      // counter-clockwise when seen from above (normal +Y)
      dense[k++] = a; dense[k++] = c; dense[k++] = b;
      dense[k++] = b; dense[k++] = c; dense[k++] = d;
    }
  }

  const [simplified] = MeshoptSimplifier.simplify(
    dense,
    positions,
    3,
    Math.floor(dense.length * 0.14 / 3) * 3,
    0.18,
    ['ErrorAbsolute', 'LockBorder'],
  );

  // keep winding consistent (normals up) after simplification
  const indices = new Uint32Array(simplified);
  for (let t = 0; t < indices.length; t += 3) {
    const ia = indices[t] * 3, ib = indices[t + 1] * 3, ic = indices[t + 2] * 3;
    const ux = positions[ib] - positions[ia], uz = positions[ib + 2] - positions[ia + 2];
    const vx = positions[ic] - positions[ia], vz = positions[ic + 2] - positions[ia + 2];
    const ny = uz * vx - ux * vz;
    if (ny < 0) {
      const tmp = indices[t + 1];
      indices[t + 1] = indices[t + 2];
      indices[t + 2] = tmp;
    }
  }

  return {
    heightAt,
    positions,
    indices,
    stats: { denseTriangles: dense.length / 3, triangles: indices.length / 3 },
  };
}

// Terrain palette, chosen by height and slope.
export function terrainColor(h, slopeUp, out, jitter) {
  let r, g, b;
  if (h < -0.4) { r = 0.78; g = 0.71; b = 0.52; }
  else if (h < 1.1) { r = 0.95; g = 0.86; b = 0.6; }
  else if (h < 7.5) {
    const t = smoothstep(1.1, 7.5, h);
    r = 0.42 - t * 0.18; g = 0.72 - t * 0.22; b = 0.3 - t * 0.1;
  } else if (h < 15) { r = 0.5; g = 0.47; b = 0.45; }
  else { r = 0.96; g = 0.97; b = 1.0; }
  if (h >= 1.1 && h < 15 && slopeUp < 0.78) { r = 0.55; g = 0.5; b = 0.46; }
  out[0] = r * jitter; out[1] = g * jitter; out[2] = b * jitter;
  return out;
}
