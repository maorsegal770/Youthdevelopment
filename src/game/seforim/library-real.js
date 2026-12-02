// "Realistic" look for the library inside 770 (chapter 4): real bookcases full of sefarim,
// worn wood, a parquet floor, study tables with open sefarim and chassidim learning at them.
// Everything is drawn in code (canvas textures + normal/roughness/metal maps), no downloads.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import FastNoiseLite from 'fastnoise-lite';
import coverUrl from './images/alter-rebbe-maamarim-cover.jpg?url';

const TITLES = [
  'תניא', 'לקוטי תורה', 'תורה אור', 'לקוטי שיחות', 'אגרות קודש', 'ספר המאמרים', 'אור התורה', 'צמח צדק',
  'דרך מצותיך', 'ספר השיחות', 'היום יום', 'שולחן ערוך', 'רמב"ם', 'תהלים', 'חומש', 'משניות', 'ברכות', 'שבת',
  'עירובין', 'פסחים', 'יומא', 'סוכה', 'ביצה', 'מגילה', 'כתובות', 'גיטין', 'קידושין', 'בבא קמא', 'בבא מציעא',
  'סנהדרין', 'מכות', 'שבועות', 'זוהר', 'סידור', 'מאמרי אדמו"ר', 'תורת מנחם', 'שערי אורה', 'קונטרסים',
];
const LEATHER = ['#4e1715', '#5c1d18', '#1a2340', '#1e3427', '#1a1512', '#40271a', '#6b3a1f', '#2b1a30', '#3b1010', '#14202e'];
const PX = 1000; // atlas pixels per metre

let fontReady = null;
const loadFont = () => (fontReady ||= (document.fonts?.load?.('900 20px "Frank Ruhl Libre"') || Promise.resolve()).catch(() => {}));

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

/** Normal map from a greyscale height canvas (red channel). */
function normalFromHeight(hc, strength = 2) {
  const w = hc.width, h = hc.height;
  const src = hc.getContext('2d').getImageData(0, 0, w, h).data;
  const out = document.createElement('canvas');
  out.width = w; out.height = h;
  const g = out.getContext('2d');
  const img = g.createImageData(w, h);
  const d = img.data;
  const H = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (H(x + 1, y) - H(x - 1, y)) * strength;
      const dy = (H(x, y + 1) - H(x, y - 1)) * strength;
      const l = Math.hypot(dx, dy, 1);
      const i = (y * w + x) * 4;
      d[i] = (-dx / l * 0.5 + 0.5) * 255;
      d[i + 1] = (dy / l * 0.5 + 0.5) * 255;
      d[i + 2] = (1 / l * 0.5 + 0.5) * 255;
      d[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return out;
}

const tex = (canvas, { srgb = false, repeat = false } = {}) => {
  const t = new THREE.CanvasTexture(canvas);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
};

/**
 * Sefarim spines: 2 rows (variants) of 2.048 m × 0.512 m. Colour, height (for the normal map)
 * and ORM (roughness in G, metalness in B) are painted together, book by book.
 */
function spineAtlas() {
  const W = 2048, Hh = 1024, ROW = 512;
  const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = Hh; return [c, c.getContext('2d')]; };
  const [cc, c] = mk(), [hc, h] = mk(), [oc, o] = mk();
  c.fillStyle = '#0d0805'; c.fillRect(0, 0, W, Hh);
  h.fillStyle = '#000'; h.fillRect(0, 0, W, Hh);
  o.fillStyle = 'rgb(0,255,0)'; o.fillRect(0, 0, W, Hh);
  const r = rng(7);
  for (let row = 0; row < 2; row++) {
    const y1 = (row + 1) * ROW - 6; // shelf line (book bottoms)
    let x = 4;
    while (x < W - 30) {
      // a set: several volumes with the same binding, or a single book
      const n = r() < 0.55 ? 2 + Math.floor(r() * 9) : 1;
      const col = LEATHER[Math.floor(r() * LEATHER.length)];
      const bh = 250 + Math.floor(r() * 150);
      const bw0 = 34 + Math.floor(r() * 30);
      const title = TITLES[Math.floor(r() * TITLES.length)];
      const bands = 1 + Math.floor(r() * 3);
      for (let k = 0; k < n && x < W - 30; k++) {
        const bw = bw0 + Math.floor(r() * 4);
        const y0 = y1 - bh - Math.floor(r() * 6);
        // leather with rounded-spine shading
        const gr = c.createLinearGradient(x, 0, x + bw, 0);
        gr.addColorStop(0, '#000'); gr.addColorStop(0.18, col); gr.addColorStop(0.55, col); gr.addColorStop(1, '#000');
        c.fillStyle = gr; c.fillRect(x, y0, bw, y1 - y0);
        c.globalAlpha = 0.25;
        c.fillStyle = col; c.fillRect(x + bw * 0.3, y0, bw * 0.25, y1 - y0);
        c.globalAlpha = 1;
        const hg = h.createLinearGradient(x, 0, x + bw, 0);
        hg.addColorStop(0, '#222'); hg.addColorStop(0.5, '#ddd'); hg.addColorStop(1, '#222');
        h.fillStyle = hg; h.fillRect(x, y0, bw, y1 - y0);
        o.fillStyle = 'rgb(0,150,0)'; o.fillRect(x, y0, bw, y1 - y0);
        // raised bands and gold rules
        const gold = (yy, hh) => {
          c.fillStyle = '#c9a23a'; c.fillRect(x + 3, yy, bw - 6, hh);
          o.fillStyle = 'rgb(0,90,255)'; o.fillRect(x + 3, yy, bw - 6, hh);
          h.fillStyle = '#fff'; h.fillRect(x + 3, yy, bw - 6, hh);
        };
        for (let b = 0; b < bands; b++) {
          const yy = y0 + 22 + b * 16;
          gold(yy, 3);
          gold(y1 - 26 - b * 16, 3);
        }
        // the title, in gold, along the spine (read bottom to top) + volume letter
        c.save();
        c.translate(x + bw / 2 + 6, y0 + (y1 - y0) * 0.55);
        c.rotate(-Math.PI / 2);
        c.font = `900 ${Math.min(22, bw * 0.48)}px "Frank Ruhl Libre", serif`;
        c.textAlign = 'center';
        c.direction = 'rtl';
        c.fillStyle = '#e0bb55';
        c.fillText(title, 0, 0);
        c.restore();
        o.save(); o.translate(x + bw / 2 + 6, y0 + (y1 - y0) * 0.55); o.rotate(-Math.PI / 2);
        o.font = `900 ${Math.min(22, bw * 0.48)}px "Frank Ruhl Libre", serif`; o.textAlign = 'center'; o.direction = 'rtl';
        o.fillStyle = 'rgb(0,90,255)'; o.fillText(title, 0, 0); o.restore();
        if (n > 1) {
          c.font = `900 ${Math.min(20, bw * 0.45)}px "Frank Ruhl Libre", serif`;
          c.textAlign = 'center';
          c.fillStyle = '#e0bb55';
          c.fillText('אבגדהוזחטיכלמנסעפצקרשת'[k % 22], x + bw / 2, y0 + 60 + bands * 10);
        }
        // wear: scuffs at the edges, a little dust on the top
        c.fillStyle = 'rgba(255,230,200,0.06)';
        for (let s = 0; s < 6; s++) c.fillRect(x + r() * bw, y0 + r() * (y1 - y0), 1 + r() * 3, 1 + r() * 8);
        c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillRect(x + bw - 1, y0, 1, y1 - y0);
        x += bw + (r() < 0.08 ? 4 + r() * 10 : 0.5);
      }
      if (r() < 0.05) x += 30 + r() * 60; // a gap where a sefer was taken out
    }
    // shadow under the shelf above
    const sh = c.createLinearGradient(0, row * ROW, 0, row * ROW + 120);
    sh.addColorStop(0, 'rgba(0,0,0,0.85)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = sh; c.fillRect(0, row * ROW, W, 120);
  }
  return {
    map: tex(cc, { srgb: true, repeat: true }),
    normalMap: tex(normalFromHeight(hc, 3), { repeat: true }),
    ormMap: tex(oc, { repeat: true }),
  };
}

/** Dark walnut with flowing grain; `planks` adds parquet seams for the floor. */
function woodTextures({ size = 1024, planks = false, seed = 3, base = [74, 44, 26] } = {}) {
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = size; return [c, c.getContext('2d')]; };
  const [cc, c] = mk(), [hc, h] = mk(), [oc, o] = mk();
  const n = new FastNoiseLite(seed);
  n.SetNoiseType(FastNoiseLite.NoiseType.OpenSimplex2);
  const img = c.createImageData(size, size), hi = h.createImageData(size, size), oi = o.createImageData(size, size);
  const r = rng(seed);
  const plankW = size / 8, plankL = size / 2;
  const tones = Array.from({ length: 64 }, () => 0.8 + r() * 0.4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let px = x, py = y, tone = 1, seam = 0;
      if (planks) {
        const col = Math.floor(x / plankW);
        const off = (col % 2) * plankL * 0.5 + (col * 131) % plankL;
        const row = Math.floor((y + off) / plankL);
        tone = tones[(col * 7 + row) % 64];
        const ex = x % plankW, ey = (y + off) % plankL;
        seam = ex < 2 || ey < 2 ? 1 : 0;
        px += col * 300; py += row * 500;
      }
      const warp = n.GetNoise(px * 0.6, py * 0.08) * 18;
      const grain = Math.sin((px + warp) * 0.35 + n.GetNoise(px * 2, py * 0.3) * 3) * 0.5 + 0.5;
      const fine = n.GetNoise(px * 8, py * 0.6) * 0.5 + 0.5;
      const v = (0.72 + grain * 0.22 + fine * 0.1) * tone * (seam ? 0.45 : 1);
      const i = (y * size + x) * 4;
      img.data[i] = base[0] * v; img.data[i + 1] = base[1] * v; img.data[i + 2] = base[2] * v; img.data[i + 3] = 255;
      const hv = seam ? 0 : 140 + grain * 60 + fine * 30;
      hi.data[i] = hi.data[i + 1] = hi.data[i + 2] = hv; hi.data[i + 3] = 255;
      oi.data[i] = 0; oi.data[i + 1] = (planks ? 0.42 : 0.55) * 255 + (1 - grain) * 40 + seam * 60; oi.data[i + 2] = 0; oi.data[i + 3] = 255;
    }
  }
  c.putImageData(img, 0, 0); h.putImageData(hi, 0, 0); o.putImageData(oi, 0, 0);
  return { map: tex(cc, { srgb: true, repeat: true }), normalMap: tex(normalFromHeight(hc, 1.2), { repeat: true }), ormMap: tex(oc, { repeat: true }) };
}

/** Lines of small text for open pages. */
function pageTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#efe4c8'; g.fillRect(0, 0, 512, 512);
  const r = rng(11);
  g.fillStyle = '#2a1d12';
  g.font = '900 34px "Frank Ruhl Libre", serif'; g.textAlign = 'center'; g.direction = 'rtl';
  g.fillText('בס"ד', 256, 50);
  for (let y = 80; y < 490; y += 15) {
    let x = 470;
    while (x > 40) {
      const w = 12 + r() * 40;
      g.globalAlpha = 0.65 + r() * 0.3;
      g.fillRect(x - w, y, w, 6);
      x -= w + 6;
    }
  }
  g.globalAlpha = 1;
  const gr = g.createLinearGradient(0, 0, 512, 0);
  gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.85, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(60,30,0,0.35)');
  g.fillStyle = gr; g.fillRect(0, 0, 512, 512);
  return tex(c, { srgb: true });
}

/** Box UVs in metres (so textures keep their scale on boxes of any size). */
function boxUV(geo, w, h, d, s = 1) {
  const uv = geo.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) {
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      uv.setXY(i, uv.getX(i) * dims[f][0] * s, uv.getY(i) * dims[f][1] * s);
    }
  }
  return geo;
}

const box = (w, h, d, x, y, z, s = 1) => boxUV(new THREE.BoxGeometry(w, h, d), w, h, d, s).translate(x, y, z);

export async function makeLibraryKit() {
  await loadFont();
  const sp = spineAtlas();
  const wd = woodTextures({ seed: 3, base: [92, 56, 32] });
  const fl = woodTextures({ seed: 9, planks: true, base: [98, 62, 38] });
  fl.map.repeat.set(0.5, 0.5); fl.normalMap.repeat.set(0.5, 0.5); fl.ormMap.repeat.set(0.5, 0.5);
  const kit = {
    books: new THREE.MeshStandardMaterial({ map: sp.map, normalMap: sp.normalMap, roughnessMap: sp.ormMap, metalnessMap: sp.ormMap, roughness: 1, metalness: 1, normalScale: new THREE.Vector2(1.2, 1.2) }),
    wood: new THREE.MeshStandardMaterial({ map: wd.map, normalMap: wd.normalMap, roughnessMap: wd.ormMap, roughness: 1, metalness: 0 }),
    floor: new THREE.MeshStandardMaterial({ map: fl.map, normalMap: fl.normalMap, roughnessMap: fl.ormMap, roughness: 1, metalness: 0, envMapIntensity: 1.4 }),
    page: new THREE.MeshStandardMaterial({ map: pageTexture(), color: 0xd8d0bc, roughness: 0.9, side: THREE.DoubleSide }),
    brass: new THREE.MeshStandardMaterial({ color: 0xc9a23a, metalness: 1, roughness: 0.3 }),
    shade: new THREE.MeshStandardMaterial({ color: 0x1d4a2a, emissive: 0xffd9a0, emissiveIntensity: 0.12, roughness: 0.4, side: THREE.DoubleSide }),
    bulb: new THREE.MeshBasicMaterial({ color: 0xfff1c8 }),
    cover: (i) => new THREE.MeshStandardMaterial({ color: new THREE.Color(LEATHER[i % LEATHER.length]), roughness: 0.6 }),
  };
  return kit;
}

/**
 * Bookcases for a list of maze wall segments [{x, z, lx, lz}] of height H: carcass, shelves,
 * dividers, crown and plinth in wood; the sefarim as recessed spine panels on both faces.
 * Returns two merged meshes (wood, books).
 */
export function buildBookcases(kit, walls, H) {
  const woodG = [], bookG = [];
  const r = rng(5);
  const ROWS = 6, base = 0.14, rowH = (H - base - 0.08) / ROWS;
  for (const w of walls) {
    const alongX = w.lx >= w.lz;
    const L = alongX ? w.lx : w.lz, T = alongX ? w.lz : w.lx;
    const parts = [];
    parts.push(box(L, base, T, 0, base / 2, 0)); // plinth
    parts.push(box(L + 0.04, 0.1, T + 0.08, 0, H - 0.05, 0)); // crown
    parts.push(box(L, H, 0.05, 0, H / 2, 0)); // back panel between the two faces
    for (let i = 0; i <= ROWS; i++) parts.push(box(L, 0.03, T, 0, base + i * rowH, 0)); // shelves
    const bays = Math.max(1, Math.round((L - T) / 1.1));
    const inner = L - T;
    for (let b = 0; b <= bays; b++) parts.push(box(0.05, H - base, T, -inner / 2 + (b * inner) / bays, base + (H - base) / 2, 0)); // dividers
    for (const side of [-1, 1]) {
      for (let i = 0; i < ROWS; i++) {
        for (let b = 0; b < bays; b++) {
          const bw = inner / bays - 0.05, bh = rowH - 0.03;
          const g = new THREE.PlaneGeometry(bw, bh);
          const u0 = r() * (2.048 - bw), v0 = (r() < 0.5 ? 0 : 0.5) + 0.006;
          const uv = g.attributes.uv;
          for (let k = 0; k < uv.count; k++) uv.setXY(k, (u0 + uv.getX(k) * bw) / 2.048, v0 + uv.getY(k) * (bh / 1.024));
          if (side < 0) g.rotateY(Math.PI);
          g.translate(-inner / 2 + ((b + 0.5) * inner) / bays, base + i * rowH + 0.015 + bh / 2, side * (T / 2 - 0.07));
          parts.length && bookG.push(alongX ? g : g.rotateY(Math.PI / 2));
        }
      }
    }
    for (const p of parts) woodG.push(alongX ? p : p.rotateY(Math.PI / 2));
    const n0 = bookG.length - ROWS * 2 * bays;
    for (const g of [...woodG.slice(woodG.length - parts.length), ...bookG.slice(n0)]) g.translate(w.x, 0, w.z);
  }
  const wood = new THREE.Mesh(mergeGeometries(woodG), kit.wood);
  const books = new THREE.Mesh(mergeGeometries(bookG), kit.books);
  wood.castShadow = wood.receiveShadow = true;
  books.receiveShadow = true;
  woodG.forEach((g) => g.dispose()); bookG.forEach((g) => g.dispose());
  return [wood, books];
}

/** A study table along a corridor with two chairs, open sefarim, a stack and a brass lamp. */
export function buildStudyTable(kit, { lamp = true } = {}) {
  const g = new THREE.Group();
  const woodG = [];
  woodG.push(box(2.0, 0.06, 0.9, 0, 0.75, 0)); // top
  for (const [x, z] of [[-0.92, -0.38], [0.92, -0.38], [-0.92, 0.38], [0.92, 0.38]]) woodG.push(box(0.07, 0.72, 0.07, x, 0.36, z));
  woodG.push(box(1.8, 0.1, 0.03, 0, 0.66, -0.4), box(1.8, 0.1, 0.03, 0, 0.66, 0.4));
  // chairs on the -z side (the learners face +z)
  const seats = [];
  for (const cx of [-0.5, 0.5]) {
    const z = -0.78;
    woodG.push(box(0.46, 0.05, 0.44, cx, 0.46, z));
    for (const [x, zz] of [[-0.19, -0.18], [0.19, -0.18], [-0.19, 0.18], [0.19, 0.18]]) woodG.push(box(0.04, 0.46, 0.04, cx + x, 0.23, z + zz));
    woodG.push(box(0.42, 0.5, 0.04, cx, 0.82, z - 0.21), box(0.04, 0.9, 0.04, cx - 0.2, 0.69, z - 0.21), box(0.04, 0.9, 0.04, cx + 0.2, 0.69, z - 0.21));
    seats.push({ x: cx, z });
  }
  const wood = new THREE.Mesh(mergeGeometries(woodG), kit.wood);
  wood.castShadow = wood.receiveShadow = true;
  g.add(wood);
  woodG.forEach((x) => x.dispose());
  // open sefarim in front of each seat: two slightly curved pages on a cover
  for (const s of seats) {
    const open = new THREE.Group();
    const cover = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.012, 0.31), kit.cover(Math.floor(Math.random() * 10)));
    cover.position.y = 0.006;
    open.add(cover);
    for (const side of [-1, 1]) {
      const pg = new THREE.PlaneGeometry(0.21, 0.29, 8, 1);
      const p = pg.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i) + 0.105; // 0..0.21 from the spine
        p.setZ(i, Math.sin((x / 0.21) * Math.PI) * 0.012 + x * 0.06);
        p.setX(i, x * side);
      }
      pg.computeVertexNormals();
      const m = new THREE.Mesh(pg, kit.page);
      m.rotation.x = -Math.PI / 2;
      m.position.y = 0.02;
      if (side < 0) m.scale.x = 1;
      open.add(m);
    }
    open.position.set(s.x, 0.785, -0.12);
    open.rotation.x = -0.05;
    open.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    g.add(open);
  }
  // a stack of closed sefarim
  let y = 0.78;
  for (let i = 0; i < 4; i++) {
    const w = 0.24 + Math.random() * 0.06, d = 0.32 + Math.random() * 0.05, th = 0.04 + Math.random() * 0.03;
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, th, d), kit.cover(i * 3 + 1));
    b.position.set(0.05 + (Math.random() - 0.5) * 0.04, y + th / 2, 0.22);
    b.rotation.y = (Math.random() - 0.5) * 0.25;
    b.castShadow = b.receiveShadow = true;
    g.add(b);
    y += th;
  }
  if (lamp) {
    const lampG = new THREE.Group();
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.03, 20), kit.brass);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.38, 8), kit.brass);
    pole.position.y = 0.2;
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.16, 0.12, 24, 1, true), kit.shade);
    shade.position.y = 0.42;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 8), kit.bulb);
    bulb.position.y = 0.39;
    const light = new THREE.PointLight(0xffc98a, 1.6, 3.2, 1.8);
    light.position.y = 0.36;
    lampG.add(foot, pole, shade, bulb, light);
    lampG.position.set(0.85, 0.78, 0.25);
    g.add(lampG);
  }
  return { group: g, seats };
}

export function buildFloor(kit, w, d) {
  const geo = new THREE.PlaneGeometry(w, d);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * d);
  const m = new THREE.Mesh(geo, kit.floor);
  m.rotation.x = -Math.PI / 2;
  m.receiveShadow = true;
  return m;
}

/** Sign board with gold lettering (canvas texture). */
function signTexture(text) {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 192;
  const g = c.getContext('2d');
  g.fillStyle = '#2b1709'; g.fillRect(0, 0, 1024, 192);
  g.strokeStyle = '#c9a23a'; g.lineWidth = 8; g.strokeRect(10, 10, 1004, 172);
  g.fillStyle = '#e8c35a';
  g.font = '900 64px "Frank Ruhl Libre", serif';
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl';
  g.fillText(text, 512, 100, 960);
  return tex(c, { srgb: true });
}

/**
 * Reading corner: a lectern with an open sefer facing the reader (+z), a glass-front case of
 * the Alter Rebbe's books against the wall behind it (-z), a sign above and a warm lamp.
 * Returns { group, readerSpot } (readerSpot: where the hero stands to read, local coords).
 */
export function buildReadingCorner(kit, signText) {
  const g = new THREE.Group();
  const woodG = [];
  // the case: 1.3 m wide, 1.5 m tall, shallow, against the wall
  woodG.push(box(1.3, 0.08, 0.36, 0, 0.04, -0.3), box(1.3, 0.05, 0.36, 0, 1.5, -0.3), box(0.05, 1.5, 0.36, -0.63, 0.75, -0.3),
    box(0.05, 1.5, 0.36, 0.63, 0.75, -0.3), box(1.3, 1.5, 0.03, 0, 0.75, -0.47), box(1.2, 0.03, 0.32, 0, 0.55, -0.3), box(1.2, 0.03, 0.32, 0, 1.02, -0.3));
  // the lectern (shtender): base, post and a slanted top
  woodG.push(box(0.5, 0.05, 0.4, 0, 0.025, 0.45), box(0.08, 0.95, 0.08, 0, 0.5, 0.45));
  const wood = new THREE.Mesh(mergeGeometries(woodG), kit.wood);
  wood.castShadow = wood.receiveShadow = true;
  g.add(wood);
  woodG.forEach((x) => x.dispose());
  const top = new THREE.Mesh(box(0.62, 0.03, 0.46, 0, 0, 0), kit.wood);
  top.position.set(0, 1.02, 0.47);
  top.rotation.x = 0.5; // slanted towards the reader
  top.castShadow = true;
  g.add(top);
  // open sefer on the lectern
  const open = new THREE.Group();
  const cover = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.012, 0.3), kit.cover(0));
  open.add(cover);
  for (const side of [-1, 1]) {
    const pg = new THREE.PlaneGeometry(0.2, 0.28, 8, 1);
    const p = pg.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) + 0.1;
      p.setZ(i, Math.sin((x / 0.2) * Math.PI) * 0.012 + x * 0.05);
      p.setX(i, x * side);
    }
    pg.computeVertexNormals();
    const m = new THREE.Mesh(pg, kit.page);
    m.rotation.x = -Math.PI / 2;
    m.position.y = 0.012;
    open.add(m);
  }
  open.position.set(0, 1.04, 0.47);
  open.rotation.x = 0.5;
  g.add(open);
  // books in the case (two shelves), gold-ruled leather spines facing out
  const gold = new THREE.MeshStandardMaterial({ color: 0xc9a23a, metalness: 1, roughness: 0.3 });
  for (const [y0, n] of [[0.085, 9], [0.585, 8], [1.05, 7]]) {
    let x = -0.56;
    for (let i = 0; i < n && x < 0.56; i++) {
      const w = 0.07 + ((i * 37) % 5) * 0.008, h = 0.3 + ((i * 53) % 4) * 0.03;
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.24), kit.cover(i % 3 === 0 ? 0 : i % 3 === 1 ? 4 : 2));
      b.position.set(x + w / 2, y0 + h / 2, -0.32);
      g.add(b);
      for (const yy of [0.06, h - 0.06]) {
        const band = new THREE.Mesh(new THREE.BoxGeometry(w * 0.8, 0.012, 0.005), gold);
        band.position.set(x + w / 2, y0 + yy, -0.198);
        g.add(band);
      }
      x += w + 0.008;
    }
  }
  // glass front
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.4), new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.12, roughness: 0.05, metalness: 0, envMapIntensity: 1.5 }));
  glass.position.set(0, 0.8, -0.115);
  g.add(glass);
  // the sefer itself, standing on the case with its original title page facing the reader
  const coverTex = new THREE.TextureLoader().load(coverUrl);
  coverTex.colorSpace = THREE.SRGBColorSpace;
  coverTex.anisotropy = 8;
  const leather = kit.cover(0);
  const front = new THREE.MeshStandardMaterial({ map: coverTex, color: 0xb8ae98, roughness: 0.9 }); // old paper, not glowing white
  const standing = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.4, 0.05), [leather, leather, leather, leather, front, leather]);
  standing.position.set(0, 1.725 + 0.003, -0.32);
  standing.rotation.x = -0.12;
  standing.castShadow = true;
  g.add(standing);
  // sign above the case
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.26), new THREE.MeshStandardMaterial({ map: signTexture(signText), roughness: 0.6 }));
  sign.position.set(0, 2.02, -0.44);
  g.add(sign);
  // warm lamp over the lectern and a soft golden glow, so children notice the corner
  const lamp = new THREE.PointLight(0xffd08a, 2.4, 4.5, 1.6);
  lamp.position.set(0.35, 1.75, 0.55);
  g.add(lamp);
  // a small brass reading lamp on a bracket above the lectern; its bulb pulses softly
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.5, 8), kit.brass);
  arm.rotation.x = Math.PI / 2;
  arm.position.set(0.42, 1.86, -0.2);
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.12, 0.1, 20, 1, true), kit.shade);
  shade.position.set(0.42, 1.82, 0.06);
  g.add(arm, shade);
  const glow = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 8), new THREE.MeshBasicMaterial({ color: 0xfff1c8, transparent: true, opacity: 0.9 }));
  glow.position.set(0.42, 1.79, 0.06);
  g.add(glow);
  g.traverse((o) => { if (o.isMesh && o !== glass && o !== glow) { o.castShadow = true; o.receiveShadow = true; } });
  return { group: g, glow, readerSpot: new THREE.Vector3(0, 0, 1.25) };
}
