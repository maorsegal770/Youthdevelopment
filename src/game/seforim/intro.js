// Intro cutscene for "מסע הספרים": four sets in one world and a scripted camera.
//   street (770 at the origin) · library at x=+200 · map table at x=-200 · court at z=-220
import * as THREE from 'three';
import { buildBookshelf, buildCamera, buildBook, buildShipHull, canvasTexture, buildGlow } from './world';
import { INTRO_UI } from './content';

const LIB = { x: 200, z: 0 };
const MAP = { x: -200, z: 0 };
const COURT = { x: 0, z: -220 };
const ease = (t) => t * t * (3 - 2 * t);
const v = (x, y, z) => new THREE.Vector3(x, y, z);

function textSprite(text, color, size = 3) {
  const tex = canvasTexture(256, 256, (g, w, h) => {
    g.font = 'bold 200px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 16;
    g.strokeStyle = 'rgba(0,0,0,0.6)';
    g.strokeText(text, w / 2, h / 2 + 10);
    g.fillStyle = color;
    g.fillText(text, w / 2, h / 2 + 10);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  s.scale.setScalar(size);
  s.renderOrder = 10;
  return s;
}


// Chabad sefarim for the library shelves (title, spine colour, size, number of volumes).
const SEFARIM = [
  { t: 'תניא', c: '#4a1414', tall: 0.95, thick: 0.34, vols: 1 },
  { t: 'לקוטי שיחות', c: '#1c2742', tall: 1.05, thick: 0.3, vols: 6 },
  { t: 'תורה אור', c: '#3a2416', tall: 0.95, thick: 0.34, vols: 1 },
  { t: 'לקוטי תורה', c: '#3a2416', tall: 0.95, thick: 0.36, vols: 1 },
  { t: 'ספר המאמרים', c: '#16301f', tall: 1.0, thick: 0.28, vols: 6 },
  { t: 'אגרות קודש', c: '#4a1414', tall: 1.0, thick: 0.3, vols: 6 },
  { t: 'שולחן ערוך הרב', c: '#2b1b10', tall: 1.08, thick: 0.34, vols: 5 },
  { t: 'צמח צדק', c: '#1c2742', tall: 1.05, thick: 0.3, vols: 4 },
  { t: 'דרך מצותיך', c: '#3a2416', tall: 0.95, thick: 0.3, vols: 1 },
  { t: 'ספר השיחות', c: '#16301f', tall: 0.95, thick: 0.26, vols: 6 },
  { t: 'אור התורה', c: '#2b1b10', tall: 1.05, thick: 0.3, vols: 6 },
  { t: 'היום יום', c: '#1c2742', tall: 0.82, thick: 0.24, vols: 1 },
  { t: 'סידור תהלת ה\'', c: '#2b1b10', tall: 0.85, thick: 0.3, vols: 1 },
  { t: 'חומש', c: '#4a1414', tall: 0.95, thick: 0.3, vols: 5 },
  { t: 'תהילים', c: '#16301f', tall: 0.82, thick: 0.26, vols: 1 },
  { t: 'רמב"ם', c: '#1c2742', tall: 1.0, thick: 0.3, vols: 4 },
  { t: 'דרך אמונה', c: '#3a2416', tall: 0.9, thick: 0.24, vols: 1 },
  { t: 'ספר המנהגים', c: '#4a1414', tall: 0.85, thick: 0.22, vols: 1 },
];
const HEB_NUM = ['א', 'ב', 'ג', 'ד', 'ה', 'ו'];
const spineCache = new Map();

function spineMaterials(set, vol) {
  const key = `${set.t}|${vol}`;
  if (!spineCache.has(key)) {
    const tex = canvasTexture(96, 320, (g, w, h) => {
      g.fillStyle = set.c;
      g.fillRect(0, 0, w, h);
      const shade = g.createLinearGradient(0, 0, w, 0);
      shade.addColorStop(0, 'rgba(0,0,0,0.35)');
      shade.addColorStop(0.5, 'rgba(255,255,255,0.06)');
      shade.addColorStop(1, 'rgba(0,0,0,0.35)');
      g.fillStyle = shade;
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#d4af37';
      for (const y of [18, 26, h - 30, h - 22]) g.fillRect(6, y, w - 12, 3);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.direction = 'rtl';
      const words = set.t.split(' ');
      const size = Math.min(26, Math.floor((w - 10) / Math.max(...words.map((x) => x.length)) * 1.6));
      g.font = `bold ${size}px "Frank Ruehl CLM", "David Libre", serif`;
      words.forEach((word, i) => g.fillText(word, w / 2, 70 + i * (size + 6)));
      if (vol >= 0) {
        g.font = 'bold 26px serif';
        g.fillText(HEB_NUM[vol] || '', w / 2, h - 60);
      }
    });
    const side = new THREE.MeshStandardMaterial({ color: new THREE.Color(set.c), roughness: 0.75 });
    const pages = new THREE.MeshStandardMaterial({ color: 0xe9dfc6, roughness: 0.95 });
    const spine = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, metalness: 0.05 });
    // box faces: +x, -x, +y, -y, +z (spine, toward the room), -z
    spineCache.set(key, [side, side, pages, pages, spine, side]);
  }
  return spineCache.get(key);
}

export function buildIntroSets(game) {
  const L = game.L;
  const ui = INTRO_UI[L.lang] || INTRO_UI.he;
  spineCache.clear(); // the previous level disposed these materials
  L.intro = {};
  const I = L.intro;

  // ---------------------------------------------------------------- library interior
  const floor = new THREE.Mesh(new THREE.BoxGeometry(26, 0.2, 16), new THREE.MeshStandardMaterial({ map: game.plankTexture(), roughness: 0.9 }));
  floor.position.set(LIB.x, -0.1, LIB.z);
  floor.receiveShadow = true;
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x7a5236, roughness: 0.95 });
  const back = new THREE.Mesh(new THREE.BoxGeometry(26, 8, 0.4), wallMat);
  back.position.set(LIB.x, 4, LIB.z - 7.2);
  const left = new THREE.Mesh(new THREE.BoxGeometry(0.4, 8, 16), wallMat);
  left.position.set(LIB.x - 13, 4, LIB.z);
  const right = left.clone();
  right.position.x = LIB.x + 13;
  const ceiling = new THREE.Mesh(new THREE.BoxGeometry(26, 0.3, 16), wallMat);
  ceiling.position.set(LIB.x, 8, LIB.z);
  game.add(floor, back, left, right, ceiling);
  // Chabad sefarim: dark spines with gold Hebrew titles, in multi-volume sets
  I.libBooks = [];
  for (let s = 0; s < 5; s++) {
    const shelf = buildBookshelf();
    shelf.scale.setScalar(1.4);
    const sx = LIB.x - 9.6 + s * 4.8;
    shelf.position.set(sx, 0, LIB.z - 6.9);
    game.add(shelf);
    for (let row = 0; row < 3; row++) {
      let x = -2.5;
      while (x < 2.3) {
        const set = SEFARIM[Math.floor(Math.random() * SEFARIM.length)];
        const w = set.thick * (0.9 + Math.random() * 0.15);
        const h = set.tall;
        const vols = set.vols > 1 ? Math.min(set.vols, 2 + Math.floor(Math.random() * 4)) : 1;
        for (let vol = 0; vol < vols && x < 2.3; vol++) {
          const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.7), spineMaterials(set, set.vols > 1 ? vol : -1));
          b.position.set(sx + x + w / 2, 0.14 + row * 1.33 + 0.08 + h / 2, LIB.z - 6.9 + 0.45);
          b.castShadow = true;
          game.add(b);
          I.libBooks.push(b);
          x += w + 0.015;
        }
        x += 0.05;
      }
    }
  }
  // books that will vanish in scene 3: spread over the shelves in front of the camera
  I.vanish = I.libBooks.filter((b, i) => Math.abs(b.position.x - LIB.x) < 5 && i % 3 === 1).slice(0, 18);
  for (const [dx, i] of [[-8, 0], [0, 1], [8, 2]]) {
    const lamp = new THREE.PointLight(0xffd59a, 25 + i, 14, 1.6);
    lamp.position.set(LIB.x + dx, 6.5, LIB.z - 1);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 8), new THREE.MeshStandardMaterial({ color: 0xfff1c1, emissive: 0xffd27a, emissiveIntensity: 3 }));
    bulb.position.copy(lamp.position);
    game.add(lamp, bulb);
  }
  I.spyCam = buildCamera();
  I.spyCam.position.set(LIB.x + 0.2, 4.55, LIB.z - 6.3);
  I.spyCam.scale.setScalar(0.8);
  game.add(I.spyCam);
  I.recLight = I.spyCam.children[3];
  I.question = textSprite('?', '#fbbf24', 1.5);
  I.question.position.set(LIB.x, 2.5, LIB.z - 4.6);
  I.check = textSprite('✓', '#4ade80', 0.7);
  I.check.position.set(LIB.x + 0.95, 5.05, LIB.z - 6.1);
  game.add(I.question, I.check);

  // ---------------------------------------------------------------- map table
  const W = 2048, H = 1024;
  const city = { lubavitch: [1840, 470], riga: [1560, 300], otwock: [1500, 560], coast: [1180, 420], mid: [800, 620], ny: [330, 470] };
  const mapTex = canvasTexture(W, H, (g) => {
    const sea = g.createLinearGradient(0, 0, 0, H);
    sea.addColorStop(0, '#1e5f8c');
    sea.addColorStop(1, '#174a73');
    g.fillStyle = sea;
    g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(255,255,255,0.08)';
    g.lineWidth = 2;
    for (let i = 0; i < W; i += 128) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, H); g.stroke(); }
    for (let j = 0; j < H; j += 128) { g.beginPath(); g.moveTo(0, j); g.lineTo(W, j); g.stroke(); }
    const land = (pts) => {
      g.beginPath();
      g.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) {
        const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
        g.quadraticCurveTo(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2);
      }
      g.closePath();
      g.fillStyle = '#d9c79b';
      g.fill();
      g.lineWidth = 6;
      g.strokeStyle = '#a8916a';
      g.stroke();
    };
    land([[0, 120], [420, 90], [560, 220], [470, 330], [540, 420], [420, 560], [330, 700], [180, 820], [0, 900]]);
    land([[2048, 60], [1500, 80], [1330, 200], [1250, 330], [1160, 380], [1220, 520], [1140, 640], [1260, 760], [1420, 700], [1600, 820], [1800, 760], [2048, 860]]);
    g.fillStyle = 'rgba(70,50,20,0.55)';
    g.font = 'bold 54px sans-serif';
    g.textAlign = 'center';
    g.fillText(ui.mapLabels.europe, 1650, 200);
    g.fillText(ui.mapLabels.america, 240, 250);
    g.fillStyle = 'rgba(255,255,255,0.35)';
    g.font = 'italic 44px sans-serif';
    g.fillText(ui.mapLabels.ocean, 820, 840);
    for (const key of ['lubavitch', 'riga', 'otwock', 'ny']) {
      const [x, y] = city[key];
      g.fillStyle = '#7f1d1d';
      g.beginPath(); g.arc(x, y, 16, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#2b1d0e';
      g.font = 'bold 46px sans-serif';
      g.fillText(ui.mapLabels[key], x, y - 30);
    }
  });
  const table = new THREE.Mesh(new THREE.PlaneGeometry(40, 20), new THREE.MeshStandardMaterial({ map: mapTex, roughness: 0.85 }));
  table.rotation.x = -Math.PI / 2;
  table.position.set(MAP.x, 0, MAP.z);
  table.receiveShadow = true;
  const frame = new THREE.Mesh(new THREE.BoxGeometry(41.5, 0.8, 21.5), new THREE.MeshStandardMaterial({ color: 0x5b3a1e }));
  frame.position.set(MAP.x, -0.45, MAP.z);
  game.add(table, frame);
  const toWorld = ([px, py]) => v(MAP.x + (px / W - 0.5) * 40, 0.2, MAP.z + (py / H - 0.5) * 20);
  const curve = new THREE.CatmullRomCurve3(['lubavitch', 'riga', 'otwock', 'coast', 'mid', 'ny'].map((k) => toWorld(city[k])), false, 'centripetal');
  const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 400, 0.13, 8), new THREE.MeshStandardMaterial({ color: 0xffd54a, emissive: 0xffb300, emissiveIntensity: 2 }));
  tube.geometry.setDrawRange(0, 0);
  game.add(tube);
  I.route = { curve, tube, count: tube.geometry.index.count };
  I.mapShip = buildShipHull(34, 14);
  I.mapShip.scale.setScalar(0.05);
  I.mapShip.visible = false;
  game.add(I.mapShip);
  I.routeHead = buildGlow(0xffd54a, 2);
  game.add(I.routeHead);

  // ---------------------------------------------------------------- courthouse
  const stone = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.9 });
  const plaza = new THREE.Mesh(new THREE.BoxGeometry(60, 0.2, 50), new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 1 }));
  plaza.position.set(COURT.x, -0.1, COURT.z + 8);
  plaza.receiveShadow = true;
  game.add(plaza);
  for (let s = 0; s < 3; s++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(22 - s, 0.4, 12 - s * 1.2), stone);
    step.position.set(COURT.x, 0.2 + s * 0.4, COURT.z + 1 - s * 0.6);
    game.add(step);
  }
  const body = new THREE.Mesh(new THREE.BoxGeometry(18, 8, 8), stone);
  body.position.set(COURT.x, 5.2, COURT.z - 2);
  game.add(body);
  for (let i = 0; i < 6; i++) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.55, 7.4, 16), stone);
    col.position.set(COURT.x - 8 + i * 3.2, 4.9, COURT.z + 3.2);
    col.castShadow = true;
    game.add(col);
  }
  const ped = new THREE.Shape();
  ped.moveTo(-10, 0); ped.lineTo(0, 3); ped.lineTo(10, 0); ped.lineTo(-10, 0);
  const pediment = new THREE.Mesh(new THREE.ExtrudeGeometry(ped, { depth: 9.5, bevelEnabled: false }), stone);
  pediment.position.set(COURT.x, 9.2, COURT.z - 5.6);
  game.add(pediment);
  const frieze = new THREE.Mesh(new THREE.PlaneGeometry(12, 1.1), new THREE.MeshBasicMaterial({
    map: canvasTexture(1024, 96, (g, w, h) => {
      g.fillStyle = '#e7e5e4'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#44403c'; g.font = 'bold 64px serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(ui.court, w / 2, h / 2 + 4);
    }),
  }));
  frieze.position.set(COURT.x, 8.75, COURT.z + 3.95);
  game.add(frieze);
  // scales of justice
  const gold = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.8, roughness: 0.25, emissive: 0x7c5800, emissiveIntensity: 0.4 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 3, 10), gold);
  pole.position.set(COURT.x - 2.5, 1.5, COURT.z + 10);
  const beam = new THREE.Group();
  beam.position.set(COURT.x - 2.5, 3, COURT.z + 10);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.08, 0.08), gold);
  beam.add(bar);
  game.add(pole, beam);
  I.pans = [-1, 1].map((side) => {
    const pan = new THREE.Group();
    const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.35, 0.1, 16), gold);
    const string = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.9, 4), gold);
    string.position.y = 0.45;
    pan.add(dish, string);
    game.add(pan);
    return { pan, side };
  });
  I.beam = beam;
  // flip calendar
  const calCanvas = document.createElement('canvas');
  calCanvas.width = 512; calCanvas.height = 600;
  const calTex = new THREE.CanvasTexture(calCanvas);
  calTex.colorSpace = THREE.SRGBColorSpace;
  const cal = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3), new THREE.MeshBasicMaterial({ map: calTex, color: 0xc8c8c8 }));
  cal.position.set(COURT.x + 2.6, 2.4, COURT.z + 10);
  const calStand = new THREE.Mesh(new THREE.BoxGeometry(2.8, 3.2, 0.15), new THREE.MeshStandardMaterial({ color: 0x7c2d12 }));
  calStand.position.set(COURT.x + 2.6, 2.4, COURT.z + 9.9);
  game.add(cal, calStand);
  I.calendar = { canvas: calCanvas, tex: calTex, shown: -1, dates: ui.dates };
  drawCalendar(I.calendar, 0);
  const courtLight = new THREE.PointLight(0xfff1d6, 40, 30, 1.5);
  courtLight.position.set(COURT.x, 7, COURT.z + 16);
  game.add(courtLight);

  // ---------------------------------------------------------------- street extras
  I.signGlow = buildGlow(0xffe08a, 1);
  I.signGlow.scale.set(14, 3, 1);
  I.signGlow.position.set(0, 7.9, 2.3);
  I.signGlow.material.opacity = 0;
  game.add(I.signGlow);
  I.pathBooks = [];
  for (let i = 0; i < 7; i++) {
    const b = buildBook(i, 0.9);
    const glow = buildGlow(0xffd54a, 1.8);
    b.visible = glow.visible = false;
    game.add(b, glow);
    I.pathBooks.push({ b, glow, i });
  }
}

function drawCalendar(cal, idx) {
  if (cal.shown === idx) return;
  cal.shown = idx;
  const g = cal.canvas.getContext('2d');
  const final = idx === cal.dates.length - 1;
  g.fillStyle = '#fffbeb';
  g.fillRect(0, 0, 512, 600);
  g.fillStyle = final ? '#dc2626' : '#78716c';
  g.fillRect(0, 0, 512, 140);
  for (const x of [120, 392]) { g.fillStyle = '#44403c'; g.fillRect(x - 10, 0, 20, 50); }
  g.fillStyle = '#1c1917';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.direction = 'rtl';
  const text = cal.dates[idx];
  g.font = `bold ${final ? 54 : 96}px sans-serif`;
  g.fillText(text, 256, 360);
  if (final) {
    g.strokeStyle = '#dc2626';
    g.lineWidth = 10;
    g.beginPath();
    g.ellipse(256, 360, 230, 110, 0, 0, Math.PI * 2);
    g.stroke();
  }
  cal.tex.needsUpdate = true;
}

// camera keyframes per scene: [fromPos, fromLook, toPos, toLook]
function shots(L) {
  const S = L.spawn;
  const D = L.danceCenter;
  return [
    [v(0, 8, 44), v(0, 6, 0), v(0, 3.6, 9), v(0, 3.4, 0)],
    [v(MAP.x + 16, 17, MAP.z + 13), v(MAP.x + 9, 0, MAP.z - 1), v(MAP.x - 9, 17, MAP.z + 13), v(MAP.x - 8, 0, MAP.z - 1)],
    [v(LIB.x, 3.2, LIB.z + 4), v(LIB.x, 2.6, LIB.z - 6.5), v(LIB.x, 2.4, LIB.z - 2.6), v(LIB.x, 2.1, LIB.z - 6.5)],
    [v(LIB.x + 2.5, 5.2, LIB.z - 1.5), v(LIB.x + 0.2, 4.6, LIB.z - 6.3), v(LIB.x + 0.7, 4.9, LIB.z - 3.8), v(LIB.x + 0.2, 4.6, LIB.z - 6.3)],
    [v(0, 3.5, 22), v(0, 7.6, 2), v(0, 6.5, 12), v(0, 7.9, 2)],
    [v(COURT.x - 12, 4.5, COURT.z + 27), v(COURT.x, 4.5, COURT.z), v(COURT.x + 0.5, 3, COURT.z + 15.5), v(COURT.x, 2.6, COURT.z + 10)],
    [null, v(D.x, 1.5, D.z), null, v(D.x, 1.5, D.z)],
    [v(S.x + 5, 2.6, S.z + 3), v(S.x, 1.2, S.z - 3), v(S.x + 2, 5, S.z + 7), v(S.x, 1.5, S.z - 9)],
  ];
}

export function setIntroScene(game, i, dur) {
  const L = game.L;
  const I = L.intro;
  L.cine = { scene: i, t: 0, dur: Math.max(1, dur), start: performance.now() };
  const hero = game.hero.group;
  hero.visible = i === 7;
  if (i === 7) {
    hero.position.set(L.spawn.x, L.spawn.y, L.spawn.z);
    hero.rotation.y = Math.PI;
  }
  for (const n of L.npcs) n.c.group.visible = i >= 6;
  for (const p of I.pathBooks) p.b.visible = p.glow.visible = i === 7;
  I.question.visible = false;
  I.check.visible = false;
  I.signGlow.material.opacity = 0;
  if (i === 2) I.vanish.forEach((b) => { b.scale.setScalar(1); b.visible = true; });
  if (i === 1) { I.route.tube.geometry.setDrawRange(0, 0); I.mapShip.visible = false; }
  if (i === 5) drawCalendar(I.calendar, 0);
  game.fade();
}

export function updateCinematic(game, dt) {
  const L = game.L;
  const I = L.intro;
  const c = L.cine;
  if (!c || c.scene < 0) return;
  c.t = Math.min(1, (performance.now() - c.start) / 1000 / c.dur); // wall-clock, so slow devices stay in sync with narration
  const k = ease(c.t);
  const shot = shots(L)[c.scene];
  const cam = game.camera;
  const look = new THREE.Vector3();
  if (c.scene === 6) {
    const D = L.danceCenter;
    const a = -0.6 + k * 1.2;
    cam.position.set(D.x + Math.sin(a) * 12, 9 - k * 2.5, D.z + Math.cos(a) * 12);
    look.copy(shot[1]);
  } else {
    cam.position.lerpVectors(shot[0], shot[2], k);
    look.lerpVectors(shot[1], shot[3], k);
  }
  cam.up.set(0, 1, 0);
  cam.lookAt(look);
  game.sun.position.set(look.x - 30, look.y + 45, look.z + 35);
  game.sun.target.position.copy(look);

  const time = game.time;
  switch (c.scene) {
    case 1: {
      const p = Math.min(1, c.t * 1.15);
      I.route.tube.geometry.setDrawRange(0, Math.floor((I.route.count * p) / 3) * 3);
      const head = I.route.curve.getPointAt(p);
      I.routeHead.position.copy(head).add(v(0, 0.3, 0));
      if (p > 0.55) {
        I.mapShip.visible = true;
        I.mapShip.position.copy(head);
        const ahead = I.route.curve.getPointAt(Math.min(1, p + 0.01));
        I.mapShip.lookAt(ahead.x, head.y, ahead.z);
      }
      break;
    }
    case 2: {
      const n = I.vanish.length;
      I.vanish.forEach((b, idx) => {
        const start = 0.12 + (idx / n) * 0.68;
        const s = 1 - Math.min(1, Math.max(0, (c.t - start) / 0.06));
        if (s < 1 && b.visible && s <= 0) {
          b.visible = false;
          game.particles.emit({ x: b.position.x, y: b.position.y, z: b.position.z, count: 14, speed: 1.5, color: 0xfde68a, size: 0.3, life: 0.8, gravity: -0.5 });
        }
        b.scale.setScalar(Math.max(0.001, s));
      });
      I.question.visible = c.t > 0.82;
      I.question.material.opacity = Math.min(1, (c.t - 0.82) * 8);
      I.question.position.y = 2.5 + Math.sin(time * 3) * 0.1;
      break;
    }
    case 3:
      I.recLight.visible = Math.floor(time * 2.5) % 2 === 0;
      I.check.visible = c.t > 0.6;
      I.check.material.opacity = Math.min(1, (c.t - 0.6) * 6);
      break;
    case 4:
      I.signGlow.material.opacity = Math.min(0.9, Math.max(0, (c.t - 0.25) * 2));
      if (c.t > 0.3 && Math.random() < 0.4) {
        game.particles.emit({ x: (Math.random() - 0.5) * 9, y: 7.9, z: 2.6, count: 2, speed: 0.6, up: 0.6, color: 0xffe08a, size: 0.35, life: 1.4 });
      }
      break;
    case 5: {
      const idx = Math.min(I.calendar.dates.length - 1, Math.floor(c.t * 1.25 * I.calendar.dates.length));
      drawCalendar(I.calendar, idx);
      const tilt = c.t < 0.75 ? Math.sin(time * 2.2) * 0.25 : 0.25 * (1 - Math.min(1, (c.t - 0.75) * 6)) * Math.sin(time * 2.2);
      I.beam.rotation.z = tilt;
      for (const { pan, side } of I.pans) {
        pan.position.set(I.beam.position.x + Math.cos(tilt) * 1.25 * side, I.beam.position.y + Math.sin(tilt) * 1.25 * side - 0.95, I.beam.position.z);
      }
      break;
    }
    case 6:
      if (Math.random() < 0.15) {
        const D = L.danceCenter;
        const colors = [0xfde047, 0xf472b6, 0x60a5fa, 0x4ade80, 0xfb923c];
        game.particles.emit({ x: D.x + (Math.random() - 0.5) * 14, y: 7 + Math.random() * 3, z: D.z + (Math.random() - 0.5) * 10, count: 40, speed: 5, color: colors[Math.floor(Math.random() * 5)], size: 0.4, life: 2, gravity: 3, drag: 1.2 });
      }
      break;
    case 7: {
      const hero = game.hero;
      const walk = Math.sin(time * 6) * 0.6;
      hero.legL.rotation.x = walk;
      hero.legR.rotation.x = -walk;
      hero.armL.rotation.x = -walk;
      hero.armR.rotation.x = walk;
      hero.group.position.z = L.spawn.z - c.t * 3;
      I.pathBooks.forEach((p) => {
        const z = L.spawn.z - 3 - p.i * 2.2;
        const pos = v(L.spawn.x + Math.sin(p.i * 0.9) * 1.2, 1.2 + Math.sin(time * 2.4 + p.i) * 0.2, z);
        p.b.position.copy(pos);
        p.b.rotation.y += dt * 1.8;
        p.glow.position.copy(pos);
      });
      break;
    }
    default:
      break;
  }
}
