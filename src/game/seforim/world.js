// Visual building blocks for "מסע הספרים": terrain, characters, books, buildings.
import * as THREE from 'three';
import FastNoiseLite from 'fastnoise-lite';
import { MeshoptSimplifier } from 'meshoptimizer';

const smoothstep = (e0, e1, x) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

export function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// ---------------------------------------------------------------- terrain
// FastNoiseLite heights → dense grid → meshoptimizer simplification →
// flat-shaded, vertex-coloured triangle soup (shared by render, Jolt, Recast).
export async function buildTerrain(seed, { size = 120, amp = 3, freq = 0.02, flatRadius = 0, flatAt = null, palette = 'summer' } = {}) {
  await MeshoptSimplifier.ready;
  const noise = new FastNoiseLite(seed);
  noise.SetNoiseType(FastNoiseLite.NoiseType.OpenSimplex2);
  noise.SetFractalType(FastNoiseLite.FractalType.FBm);
  noise.SetFractalOctaves(4);
  noise.SetFrequency(freq);
  const detail = new FastNoiseLite(seed + 7);
  detail.SetFrequency(freq * 4);

  const half = size / 2;
  const heightAt = (x, z) => {
    let h = (noise.GetNoise(x, z) * 0.5 + 0.5) * amp + detail.GetNoise(x, z) * 0.15;
    // raise a soft rim near the border so the world feels enclosed
    const edge = Math.max(Math.abs(x), Math.abs(z)) / half;
    h += smoothstep(0.82, 1, edge) * amp * 2.5;
    if (flatRadius > 0) {
      const fx = flatAt ? flatAt.x : 0, fz = flatAt ? flatAt.z : 0;
      const f = 1 - smoothstep(flatRadius * 0.6, flatRadius, Math.hypot(x - fx, z - fz));
      h = h * (1 - f) + (flatAt ? flatAt.y : 0.5) * f;
    }
    return h;
  };

  const seg = 120;
  const n = seg + 1;
  const step = size / seg;
  const pos = new Float32Array(n * n * 3);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = -half + i * step, z = -half + j * step, o = (j * n + i) * 3;
      pos[o] = x; pos[o + 1] = heightAt(x, z); pos[o + 2] = z;
    }
  }
  const idx = new Uint32Array(seg * seg * 6);
  let k = 0;
  for (let j = 0; j < seg; j++) {
    for (let i = 0; i < seg; i++) {
      const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
      idx[k++] = a; idx[k++] = c; idx[k++] = b;
      idx[k++] = b; idx[k++] = c; idx[k++] = d;
    }
  }
  const [simp] = MeshoptSimplifier.simplify(idx, pos, 3, Math.floor(idx.length * 0.2 / 3) * 3, 0.06, ['ErrorAbsolute', 'LockBorder']);

  const triCount = simp.length / 3;
  const soup = new Float32Array(triCount * 9);
  const col = new Float32Array(triCount * 9);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), nrm = new THREE.Vector3();
  const color = new THREE.Color();
  for (let t = 0; t < triCount; t++) {
    let ia = simp[t * 3], ib = simp[t * 3 + 1], ic = simp[t * 3 + 2];
    a.fromArray(pos, ia * 3); b.fromArray(pos, ib * 3); c.fromArray(pos, ic * 3);
    nrm.subVectors(b, a).cross(c.clone().sub(a));
    if (nrm.y < 0) { const tmp = b.clone(); b.copy(c); c.copy(tmp); }
    a.toArray(soup, t * 9); b.toArray(soup, t * 9 + 3); c.toArray(soup, t * 9 + 6);
    const h = (a.y + b.y + c.y) / 3;
    const j = 0.94 + Math.random() * 0.12;
    if (palette === 'snow') color.setRGB(0.92 * j, 0.95 * j, 1.0 * j);
    else color.setHSL(0.27 + Math.random() * 0.03, 0.45, (0.42 - Math.min(h, 6) * 0.015) * j);
    for (let v = 0; v < 3; v++) color.toArray(col, t * 9 + v * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(soup, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }));
  mesh.receiveShadow = true;
  return { heightAt, soup, triCount, mesh, stats: { dense: idx.length / 3, simplified: triCount } };
}

// ---------------------------------------------------------------- characters
export function buildCharacter(kind = 'boy') {
  const g = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: 0xf2c9a0, roughness: 0.8 });
  const shirt = new THREE.MeshStandardMaterial({ color: kind === 'girl' ? 0xf472b6 : 0xffffff, roughness: 0.8 });
  const pants = new THREE.MeshStandardMaterial({ color: kind === 'girl' ? 0x1e3a8a : 0x1f2937, roughness: 0.9 });
  const shoes = new THREE.MeshStandardMaterial({ color: 0x111111 });
  const hairMat = new THREE.MeshStandardMaterial({ color: kind === 'girl' ? 0x8b5a2b : 0x3b2414, roughness: 1 });

  const legGeo = new THREE.BoxGeometry(0.18, 0.5, 0.2);
  legGeo.translate(0, -0.25, 0);
  const mkLeg = (x) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.6, 0);
    const leg = new THREE.Mesh(legGeo, kind === 'girl' ? skin : pants);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, 0.28), shoes);
    shoe.position.set(0, -0.52, 0.04);
    pivot.add(leg, shoe);
    g.add(pivot);
    return pivot;
  };
  const legL = mkLeg(-0.12), legR = mkLeg(0.12);

  let body;
  if (kind === 'girl') {
    body = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.36, 0.62, 10), pants);
    body.position.y = 0.72;
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.32, 10), shirt);
    top.position.y = 1.08;
    g.add(top);
  } else {
    body = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.55, 0.28), shirt);
    body.position.y = 0.9;
    // tzitzis strings
    const strMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (const x of [-0.2, 0.2]) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.28, 0.02), strMat);
      s.position.set(x, 0.55, 0.1);
      g.add(s);
    }
  }
  g.add(body);

  const armGeo = new THREE.BoxGeometry(0.13, 0.48, 0.15);
  armGeo.translate(0, -0.22, 0);
  const mkArm = (x) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 1.15, 0);
    const arm = new THREE.Mesh(armGeo, shirt);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), skin);
    hand.position.y = -0.48;
    pivot.add(arm, hand);
    g.add(pivot);
    return pivot;
  };
  const armL = mkArm(-0.31), armR = mkArm(0.31);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 12), skin);
  head.position.y = 1.47;
  g.add(head);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1f2937 });
  for (const x of [-0.08, 0.08]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), eyeMat);
    eye.position.set(x, 1.5, 0.22);
    g.add(eye);
  }
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.012, 6, 12, Math.PI), eyeMat);
  smile.position.set(0, 1.4, 0.23);
  smile.rotation.z = Math.PI;
  g.add(smile);

  if (kind === 'girl') {
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.27, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
    hair.position.y = 1.49;
    hair.rotation.x = -0.25;
    g.add(hair);
    const braid = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.04, 0.45, 6), hairMat);
    braid.position.set(0, 1.25, -0.25);
    g.add(braid);
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.03, 6, 10), new THREE.MeshStandardMaterial({ color: 0xfacc15 }));
    bow.position.set(0, 1.5, -0.27);
    g.add(bow);
  } else {
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.255, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.42), hairMat);
    hair.position.y = 1.49;
    hair.rotation.x = -0.35;
    g.add(hair);
    const kippah = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.3), new THREE.MeshStandardMaterial({ color: 0x1e3a8a }));
    kippah.position.set(0, 1.57, -0.05);
    kippah.rotation.x = -0.3;
    g.add(kippah);
  }

  // stack of carried books on the back
  const carry = new THREE.Group();
  carry.position.set(0, 0.85, -0.3);
  g.add(carry);

  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return { group: g, legL, legR, armL, armR, carry };
}

// ---------------------------------------------------------------- books
const BOOK_COLORS = [0x1d4ed8, 0xb91c1c, 0x047857, 0x7c2d12, 0x6d28d9, 0xa16207, 0xbe185d];
export function buildBook(i = 0, scale = 1) {
  const g = new THREE.Group();
  const cover = new THREE.MeshStandardMaterial({ color: BOOK_COLORS[i % BOOK_COLORS.length], roughness: 0.6, emissive: BOOK_COLORS[i % BOOK_COLORS.length], emissiveIntensity: 0.25 });
  const pages = new THREE.MeshStandardMaterial({ color: 0xfff7e0, roughness: 0.9 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xffd54a, emissive: 0xffb300, emissiveIntensity: 1.2, metalness: 0.6, roughness: 0.3 });
  const c = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.82, 0.2), cover);
  const p = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.76, 0.21), pages);
  p.position.x = 0.04;
  const band = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.06, 0.22), gold);
  band.position.y = 0.2;
  const band2 = band.clone();
  band2.position.y = -0.2;
  g.add(c, p, band, band2);
  g.scale.setScalar(scale);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

export function buildGlow(color = 0xffd54a, size = 2.2) {
  const tex = canvasTexture(64, 64, (g, w) => {
    const grd = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.3, 'rgba(255,255,255,0.5)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, w);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  s.scale.setScalar(size);
  return s;
}

export function buildStar() {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 0.6 : 0.26;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.15, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 1 });
  geo.center();
  return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xffe066, emissive: 0xffb300, emissiveIntensity: 2.2, metalness: 0.4, roughness: 0.3 }));
}

export function buildCamera() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.45, 0.4), new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.5 }));
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.25, 16), new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.8, roughness: 0.2 }));
  lens.rotation.x = Math.PI / 2;
  lens.position.z = 0.3;
  const glass = new THREE.Mesh(new THREE.CircleGeometry(0.11, 16), new THREE.MeshBasicMaterial({ color: 0x60a5fa }));
  glass.position.z = 0.43;
  const rec = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
  rec.position.set(0.25, 0.15, 0.21);
  g.add(body, lens, glass, rec);
  return g;
}

// ---------------------------------------------------------------- buildings
export function buildHouse({ w = 5, d = 5, h = 3, wall = 0xd6b98c, roof = 0x8b3a2b } = {}) {
  const g = new THREE.Group();
  const walls = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: wall, roughness: 0.95 }));
  walls.position.y = h / 2;
  const roofGeo = new THREE.ConeGeometry(Math.max(w, d) * 0.78, h * 0.8, 4);
  roofGeo.rotateY(Math.PI / 4);
  const r = new THREE.Mesh(roofGeo, new THREE.MeshStandardMaterial({ color: roof, roughness: 0.9, flatShading: true }));
  r.position.y = h + h * 0.4;
  r.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d));
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.6, 0.1), new THREE.MeshStandardMaterial({ color: 0x5b3a1e }));
  door.position.set(0, 0.8, d / 2 + 0.02);
  const winMat = new THREE.MeshStandardMaterial({ color: 0xfff1a8, emissive: 0xffd36b, emissiveIntensity: 0.6 });
  winMat.name = 'window';
  for (const x of [-w / 3, w / 3]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 0.1), winMat);
    win.position.set(x, h * 0.6, d / 2 + 0.02);
    g.add(win);
  }
  g.add(walls, r, door);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

// A friendly, simplified 770-style red-brick building.
export function build770(lang = 'he') {
  const g = new THREE.Group();
  const W = 20, H = 9, D = 12;
  const brick = canvasTexture(256, 256, (c, w, h) => {
    c.fillStyle = '#9a3b2a';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#b5523c';
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 8; x++) {
        c.fillRect(x * 32 + (y % 2) * 16 + 1, y * 16 + 1, 30, 14);
      }
    }
  });
  brick.wrapS = brick.wrapT = THREE.RepeatWrapping;
  brick.repeat.set(4, 2);
  const brickMat = new THREE.MeshStandardMaterial({ map: brick, roughness: 0.9 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), brickMat);
  body.position.y = H / 2;
  g.add(body);

  // three gables on the front
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-2.6, 0); gableShape.lineTo(0, 3); gableShape.lineTo(2.6, 0); gableShape.lineTo(-2.6, 0);
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.6, bevelEnabled: false });
  for (const x of [-6.2, 0, 6.2]) {
    const gab = new THREE.Mesh(gableGeo, brickMat);
    gab.position.set(x, H, D / 2 - 0.6);
    g.add(gab);
  }
  const roof = new THREE.Mesh(new THREE.BoxGeometry(W + 0.4, 0.4, D + 0.4), new THREE.MeshStandardMaterial({ color: 0x3f3f46 }));
  roof.position.y = H + 0.2;
  g.add(roof);

  // windows
  const frameMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xfbbf24, emissiveIntensity: 0.35 });
  for (const row of [3, 6.3]) {
    for (let i = 0; i < 7; i++) {
      const x = -8.4 + i * 2.8;
      if (row === 3 && Math.abs(x) < 2) continue;
      const fr = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.9, 0.12), frameMat);
      fr.position.set(x, row, D / 2 + 0.04);
      const gl = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.6, 0.14), glassMat);
      gl.position.set(x, row, D / 2 + 0.05);
      g.add(fr, gl);
    }
  }
  // entrance
  const door = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3, 0.2), new THREE.MeshStandardMaterial({ color: 0x3f2a14 }));
  door.position.set(0, 1.5, D / 2 + 0.05);
  const arch = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.15, 8, 16, Math.PI), frameMat);
  arch.position.set(0, 3, D / 2 + 0.1);
  g.add(door, arch);
  for (let s = 0; s < 3; s++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(4.5 - s * 0.6, 0.2, 0.6), new THREE.MeshStandardMaterial({ color: 0xa8a29e }));
    step.position.set(0, 0.1 + s * 0.2, D / 2 + 1.5 - s * 0.5);
    g.add(step);
  }
  // signs
  const sign = (text, w, h, font) => canvasTexture(w, h, (c) => {
    c.fillStyle = '#f8fafc';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#7c2d12';
    c.font = font;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.direction = 'rtl';
    c.fillText(text, w / 2, h / 2 + 4);
  });
  const num = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.1), new THREE.MeshBasicMaterial({ map: sign('770', 256, 128, 'bold 96px sans-serif') }));
  num.position.set(0, 4.4, D / 2 + 0.12);
  const name = new THREE.Mesh(
    new THREE.PlaneGeometry(9, 0.9),
    new THREE.MeshBasicMaterial({ map: sign(lang === 'en' ? 'Agudas Chassidei Chabad' : 'בית אגודת חסידי חב"ד', 1024, 100, 'bold 64px sans-serif') }),
  );
  name.position.set(0, 7.9, D / 2 + 0.12);
  g.add(num, name);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  g.userData.size = { W, H, D };
  g.userData.nameSign = name;
  return g;
}

export function buildBookshelf() {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x7c4a1f, roughness: 0.8 });
  const back = new THREE.Mesh(new THREE.BoxGeometry(4, 3, 0.2), wood);
  back.position.y = 1.5;
  g.add(back);
  for (let i = 0; i < 4; i++) {
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(4, 0.12, 0.7), wood);
    shelf.position.set(0, 0.1 + i * 0.95, 0.3);
    g.add(shelf);
  }
  for (const x of [-2, 2]) {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.15, 3, 0.7), wood);
    side.position.set(x, 1.5, 0.3);
    g.add(side);
  }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

export function buildTrain() {
  const g = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.6 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.5, metalness: 0.4 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.9 });
  // engine
  const boiler = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 4, 14), dark);
  boiler.rotation.z = Math.PI / 2;
  boiler.position.set(-6, 1.6, 0);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(2, 2.6, 2), red);
  cab.position.set(-3.4, 2, 0);
  const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.45, 1.2, 10), dark);
  chimney.position.set(-7.2, 3, 0);
  g.add(boiler, cab, chimney);
  // open wagon (crates are pushed into it)
  const floor = new THREE.Mesh(new THREE.BoxGeometry(6, 0.3, 3), wood);
  floor.position.set(1.5, 0.6, 0);
  const sideB = new THREE.Mesh(new THREE.BoxGeometry(6, 1.2, 0.2), wood);
  sideB.position.set(1.5, 1.3, -1.4);
  const endA = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.2, 3), wood);
  endA.position.set(-1.4, 1.3, 0);
  const endB = endA.clone();
  endB.position.x = 4.4;
  g.add(floor, sideB, endA, endB);
  const wheelGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.2, 14);
  wheelGeo.rotateX(Math.PI / 2);
  for (const x of [-7, -5, -3.4, -0.5, 3.5]) {
    for (const z of [-1.1, 1.1]) {
      const w = new THREE.Mesh(wheelGeo, dark);
      w.position.set(x, 0.45, z);
      g.add(w);
    }
  }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

export function buildShipHull(L = 34, W = 14) {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.7 });
  const shape = new THREE.Shape();
  shape.moveTo(-W / 2, -L / 2);
  shape.lineTo(W / 2, -L / 2);
  shape.lineTo(W / 2, L / 2 - 6);
  shape.lineTo(0, L / 2 + 2);
  shape.lineTo(-W / 2, L / 2 - 6);
  shape.lineTo(-W / 2, -L / 2);
  const hullGeo = new THREE.ExtrudeGeometry(shape, { depth: 4, bevelEnabled: false });
  hullGeo.rotateX(Math.PI / 2);
  const hull = new THREE.Mesh(hullGeo, hullMat);
  hull.position.y = 0;
  const stripe = new THREE.Mesh(hullGeo, redMat);
  stripe.scale.set(1.01, 0.25, 1.01);
  stripe.position.y = -1.9;
  g.add(hull, stripe);
  // bridge + funnel at the stern
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(8, 4, 5), new THREE.MeshStandardMaterial({ color: 0xc9ced6, roughness: 0.8 }));
  bridge.position.set(0, 2, -L / 2 + 3);
  const funnel = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, 4, 14), redMat);
  funnel.position.set(0, 6, -L / 2 + 3);
  g.add(bridge, funnel);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

export function buildTree(kind = 'pine', s = 1) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * s, 0.26 * s, 1.6 * s, 6), new THREE.MeshStandardMaterial({ color: 0x6b4423, flatShading: true }));
  trunk.position.y = 0.8 * s;
  g.add(trunk);
  const leafColor = kind === 'snow' ? 0xe8f1ff : new THREE.Color().setHSL(0.3 + Math.random() * 0.05, 0.5, 0.3);
  const mat = new THREE.MeshStandardMaterial({ color: leafColor, flatShading: true, roughness: 0.9 });
  if (kind === 'round') {
    const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(1.3 * s, 0), mat);
    crown.position.y = 2.4 * s;
    g.add(crown);
  } else {
    for (let k = 0; k < 2; k++) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry((1.3 - k * 0.35) * s, 2 * s, 7), mat);
      cone.position.y = (2.2 + k * 1.1) * s;
      g.add(cone);
    }
  }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}
