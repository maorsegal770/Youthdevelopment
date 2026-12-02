// Semi-realistic people (models/real_*.glb, built by tools/make-people.py from MakeHuman CC0
// data): seated learners for the library and a walking hero with procedural animation.
// The rigs have world-aligned bones, so poses are written as directions in character space
// (+Z forward, +Y up, +X the character's left) and each bone is rotated to point that way.
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { loadModel } from './characters';

// note: models load through characters.js (meshopt-compressed GLBs)
const BODIES = ['real_man', 'real_elder', 'real_boy', 'real_girl', 'real_woman'];
// full models for the hero, quest-givers and learners; simplified "_lo" copies for crowds
export const REAL_MODELS = [...BODIES, ...BODIES.map((n) => `${n}_lo`)];

// Every character type in the game, as a real person. Options: model; tints (hair, beard,
// shirt, skirt, trousers: multiplied with the built colour; scarf: the cloth colour); show or
// hide kippah / tzitzit / beard / glasses; hat: 'fedora' | 'flatcap' | 'uniform' | 'captain'.
export const REAL_LOOKS = {
  boy: { model: 'real_boy' },
  boy2: { model: 'real_boy', hair: 0x553322, shirt: 0xdde8ff },
  girl: { model: 'real_girl' },
  girl2: { model: 'real_girl', hair: 0x3a2418, shirt: 0xffd6e0, skirt: 0x5a2a3a },
  // chassidim outdoors: black jacket and hat (indoors, at the study tables, shirt and kippah)
  chassid: { model: 'real_man', hat: 'fedora', jacket: true, hair: 0x555555, beard: 0x666666 },
  chassid2: { model: 'real_man', hat: 'fedora', jacket: true, hair: 0x6a4a35, beard: 0x8a5a38, glasses: false },
  chassid3: { model: 'real_elder', hat: 'fedora', jacket: true, glasses: true },
  villager: { model: 'real_man', hat: 'fedora', jacket: true, hair: 0x7a5030, beard: 0x9a6a40, glasses: false },
  villagerW: { model: 'real_woman' },
  villagerW2: { model: 'real_woman', scarf: 0x2c3a5a, shirt: 0xe8dcc8, skirt: 0x5a4030 },
  librarian: { model: 'real_elder', hat: 'fedora', jacket: true, glasses: true },
  conductor: { model: 'real_man', hat: 'uniform', kippah: false, tzitzit: false, beard: false, glasses: false, shirt: 0x34426a },
  captain: { model: 'real_elder', hat: 'captain', kippah: false, tzitzit: false, glasses: false, shirt: 0x2a3658, beard: 0xdddddd },
  passerby: { model: 'real_man', hat: 'fedora', jacket: true, glasses: false },
  passerbyW: { model: 'real_woman', scarf: 0x7a3a3a, skirt: 0x3a3a4a },
};

// small random differences per person in a crowd, so neighbours are never twins
const HAIRS = [0xffffff, 0x553322, 0x8a5a38, 0x3a2a20, 0x9a6a40, 0x555555];
const SHIRTS = [0xffffff, 0xf4f0e6, 0xdde8ff, 0xe8f0e0, 0xfff0e0];
const SCARVES = [0x2c3a5a, 0x5a2c3a, 0x3a4a2c, 0x6a4a2a, 0x403050, 0x7a3a3a];
let seedN = 7;
const pick = (arr) => arr[(seedN = (seedN * 1103515245 + 12345) >>> 0) % arr.length];

let baseMats = null;
function materialsFor(o) {
  if (!baseMats) {
    const std = (p) => new THREE.MeshStandardMaterial({ vertexColors: true, ...p });
    baseMats = {
      skin: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.55, sheen: 0.35, sheenColor: new THREE.Color(0xffc0a0), sheenRoughness: 0.6 }),
      shirt: std({ color: 0xd6d6d2, roughness: 0.9 }),
      trousers: std({ roughness: 0.7 }),
      skirt: std({ roughness: 0.8, side: THREE.DoubleSide }),
      shoes: std({ roughness: 0.25, metalness: 0.1 }),
      hair: std({ roughness: 0.9, side: THREE.DoubleSide }),
      beard: std({ roughness: 0.95, side: THREE.DoubleSide }),
      kippah: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.95, sheen: 1, sheenColor: new THREE.Color(0x4a4a5c), sheenRoughness: 0.45 }),
      scarf: std({ roughness: 0.9, side: THREE.DoubleSide }),
      eyes: std({ roughness: 0.08 }),
      glasses: std({ roughness: 0.3, metalness: 0.7 }),
      tzitzit: std({ roughness: 0.9 }),
      jacket: std({ roughness: 0.72 }),
      teeth: std({ roughness: 0.3 }),
      tongue: std({ roughness: 0.45 }),
      mouth: std({ roughness: 1 }),
    };
  }
  return baseMats[o.material.name] || o.material;
}

// ---- hats (attached to the head bone)
const HAT_MATS = {
  black: new THREE.MeshStandardMaterial({ color: 0x050506, roughness: 0.75, envMapIntensity: 0.4 }),
  band: new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.3 }),
  tweed: new THREE.MeshStandardMaterial({ color: 0x5a4a3a, roughness: 0.95 }),
  navy: new THREE.MeshStandardMaterial({ color: 0x1c2540, roughness: 0.6 }),
  white: new THREE.MeshStandardMaterial({ color: 0xf0f0ea, roughness: 0.6 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xc9a23a, roughness: 0.35, metalness: 0.9 }),
  visor: new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.25 }),
};
const hatMaterial = HAT_MATS.black;
const mesh = (geo, mat, y = 0) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; m.castShadow = true; return m; };
function makeHat(kind) {
  const g = new THREE.Group();
  if (kind === 'flatcap') {
    const top = mesh(new THREE.SphereGeometry(0.1, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), HAT_MATS.tweed, 0.0);
    top.scale.set(1, 0.42, 1.08);
    const visor = mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.008, 20, 1, false, -0.9, 1.8), HAT_MATS.tweed, 0.004);
    visor.position.z = 0.085; visor.scale.z = 0.9;
    g.add(top, visor);
  } else if (kind === 'uniform' || kind === 'captain') {
    const crown = mesh(new THREE.CylinderGeometry(0.105, 0.094, 0.07, 28), kind === 'captain' ? HAT_MATS.white : HAT_MATS.navy, 0.045);
    const band = mesh(new THREE.CylinderGeometry(0.096, 0.096, 0.03, 28), HAT_MATS.visor, 0.018);
    const visor = mesh(new THREE.CylinderGeometry(0.07, 0.075, 0.008, 20, 1, false, -0.8, 1.6), HAT_MATS.visor, 0.002);
    visor.position.z = 0.08; visor.rotation.x = 0.15;
    const badge = mesh(new THREE.SphereGeometry(0.012, 10, 6), HAT_MATS.gold, 0.05);
    badge.position.z = 0.1;
    g.add(crown, band, visor, badge);
  } else {
    const crown = mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.13, 24), HAT_MATS.black, 0.075);
    const dent = mesh(new THREE.SphereGeometry(0.086, 20, 8, 0, Math.PI * 2, 0, 0.6), HAT_MATS.black, 0.13);
    dent.scale.y = 0.4;
    const brim = mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.008, 32), HAT_MATS.black);
    g.add(crown, dent, brim, mesh(new THREE.CylinderGeometry(0.096, 0.097, 0.025, 24), HAT_MATS.band, 0.025));
  }
  return g;
}

const PERSON_SPHERE = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.45);

/** Clone a person and apply a variation: tints, parts shown or hidden, hat, size. */
function makePerson(name, v = {}) {
  const gltf = loadModelSync(name);
  const model = cloneSkinned(gltf.scene);
  const bones = {};
  const tint = { hair: v.hair, beard: v.beard === false ? undefined : (v.beard ?? v.hair), shirt: v.shirt, skirt: v.skirt, trousers: v.trousers };
  const hide = { glasses: v.glasses === false, kippah: v.kippah === false || !!v.hat, tzitzit: v.tzitzit === false, beard: v.beard === false, jacket: !v.jacket };
  model.traverse((o) => {
    if (o.isBone) bones[o.name] = o;
    if (!o.isMesh) return;
    const nm = o.material.name;
    const m = materialsFor(o);
    const t = tint[nm];
    if (nm === 'scarf' && v.scarf) {
      o.material = m.clone();
      o.material.vertexColors = false;
      o.material.color.set(v.scarf);
    } else if (t !== undefined && t !== 0xffffff) {
      o.material = m.clone();
      o.material.color.multiply(new THREE.Color(t));
    } else o.material = m;
    if (hide[nm]) o.visible = false;
    // crowds skip the shadow pass (it roughly doubles their drawing cost)
    o.castShadow = !v.crowd;
    o.receiveShadow = true;
    // culled when off-screen, with a sphere big enough for raised arms and a hat
    o.frustumCulled = true;
    o.boundingSphere = PERSON_SPHERE.clone();
  });
  if (v.scale) model.scale.setScalar(v.scale);
  if (v.hat) {
    model.updateMatrixWorld(true);
    const hat = makeHat(v.hat);
    const top = new THREE.Box3().setFromObject(model).max.y / (v.scale || 1);
    const drop = v.hat === 'fedora' ? 0.06 : 0.045;
    hat.position.set(0, top - bones.head.getWorldPosition(new THREE.Vector3()).y / (v.scale || 1) - drop, v.hat === 'fedora' ? -0.01 : -0.005);
    hat.rotation.x = v.hat === 'fedora' ? -0.08 : -0.12;
    bones.head.add(hat);
  }
  return { model, bones };
}

// resolved models, so people can be built synchronously (call loadPeople() first)
const cache = new Map();
function loadModelSync(name) {
  const g = cache.get(name);
  if (!g) throw new Error(`people model not loaded: ${name}`);
  return g;
}
export async function loadPeople() {
  const all = await Promise.all(REAL_MODELS.map(loadModel));
  REAL_MODELS.forEach((n, i) => cache.set(n, all[i]));
}
export const peopleReady = () => REAL_MODELS.every((n) => cache.has(n));

/** A look with per-person variety for crowds (random hair, shirt, scarf, glasses, size). */
function vary(spec) {
  const v = { ...spec };
  if (v.model === 'real_man' || v.model === 'real_boy') { v.hair = pick(HAIRS); if (v.beard !== false) v.beard = v.hair; }
  if (v.model !== 'real_girl' && v.shirt === undefined) v.shirt = pick(SHIRTS);
  if (v.model === 'real_woman') v.scarf = v.scarf ?? pick(SCARVES);
  if (v.model === 'real_man' && v.glasses === undefined) v.glasses = pick([true, false, false]);
  v.scale = (v.scale || 1) * (0.95 + (pick([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) / 10) * 0.1);
  return v;
}

// ---------------------------------------------------------------- posing helpers
const _qp = new THREE.Quaternion(), _want = new THREE.Vector3(), _rest = new THREE.Vector3(), _q = new THREE.Quaternion(), _root = new THREE.Quaternion();
const _e = new THREE.Euler();

/** Rotate `bone` so that `child` lies along character-space direction d; blend by k (0..1). */
function aim(model, bones, name, child, d, k = 1) {
  const b = bones[name], c = bones[child];
  if (!b || !c) return;
  model.getWorldQuaternion(_root).invert();
  b.parent.getWorldQuaternion(_qp);
  _qp.premultiply(_root).invert();
  _want.set(d[0], d[1], d[2]).normalize().applyQuaternion(_qp);
  _rest.copy(c.position).normalize();
  _q.setFromUnitVectors(_rest, _want);
  if (k >= 1) b.quaternion.copy(_q); else b.quaternion.slerp(_q, k);
  b.updateMatrixWorld(true);
}

function turn(bones, name, x, y, z, k = 1) {
  const b = bones[name];
  if (!b) return;
  _e.set(x, y, z, 'YXZ');
  _q.setFromEuler(_e);
  if (k >= 1) b.quaternion.copy(_q); else b.quaternion.slerp(_q, k);
}

/** Jaw opening (radians) for speech at time t: syllables of varying size, short pauses. */
function speechJaw(t) {
  const syl = Math.max(0, Math.sin(t * 12.5 + Math.sin(t * 3.7) * 1.8));
  const phrase = 0.55 + 0.45 * Math.abs(Math.sin(t * 1.9)); // louder and softer stretches
  const pause = Math.sin(t * 0.8) > 0.85 ? 0.15 : 1; // now and then a breath
  return syl * phrase * pause * 0.11;
}

const dir = (a, sx = 0) => [sx, -Math.cos(a), Math.sin(a)]; // angle from straight down, forward positive

// ---------------------------------------------------------------- seated learners
const SEATED = {
  read: {
    turn: [['spine_01', 0.16, 0, 0], ['spine_02', 0.14, 0, 0], ['spine_03', 0.1, 0, 0], ['neck_01', 0.15, 0, 0], ['head', 0.32, 0, 0]],
    aim: [
      ['thigh_l', 'calf_l', [0.1, -0.08, 1]], ['thigh_r', 'calf_r', [-0.1, -0.08, 1]],
      ['calf_l', 'foot_l', [0.02, -1, 0.12]], ['calf_r', 'foot_r', [-0.02, -1, 0.12]],
      ['upperarm_l', 'lowerarm_l', [0.3, -0.62, 0.72]], ['upperarm_r', 'lowerarm_r', [-0.3, -0.62, 0.72]],
      ['lowerarm_l', 'hand_l', [-0.45, 0.05, 0.9]], ['lowerarm_r', 'hand_r', [0.45, 0.05, 0.9]],
    ],
  },
  think: {
    turn: [['spine_01', 0.2, 0, 0], ['spine_02', 0.16, 0, 0.04], ['spine_03', 0.1, 0, 0.04], ['neck_01', 0.18, 0, 0], ['head', 0.3, -0.12, 0.1]],
    aim: [
      ['thigh_l', 'calf_l', [0.12, -0.08, 1]], ['thigh_r', 'calf_r', [-0.08, -0.08, 1]],
      ['calf_l', 'foot_l', [0.03, -1, 0.15]], ['calf_r', 'foot_r', [-0.02, -1, 0.05]],
      ['upperarm_l', 'lowerarm_l', [0.3, -0.62, 0.72]], ['lowerarm_l', 'hand_l', [-0.45, 0.05, 0.9]],
      ['upperarm_r', 'lowerarm_r', [-0.1, -0.55, 0.85]], ['lowerarm_r', 'hand_r', [0.12, 0.9, 0.2]],
    ],
  },
};

// variety for the learners: model, glasses, hat, shirt and hair/beard tints, size
const LEARNER_VARIANTS = [
  { model: 'real_man', glasses: true },
  { model: 'real_elder', glasses: true, shirt: 0xf4f0e6 },
  { model: 'real_man', glasses: false, hair: 0x6a4a35, beard: 0x8a5a38, shirt: 0xd8e6ff, scale: 0.97 },
  { model: 'real_man', glasses: false, hat: 'fedora', hair: 0x444444, beard: 0x444444, scale: 1.04 },
  { model: 'real_elder', glasses: false, hat: 'fedora' },
  { model: 'real_man', glasses: true, hair: 0x7a5030, beard: 0x9a6a40, scale: 1.02 },
];

/** A seated learner (pose 'read' or 'think'), swaying gently. Returns { group, update(dt) }. */
export function createLearner({ pose = 'read', phase = 0, speed = 2.2, variant = 0 } = {}) {
  const v = LEARNER_VARIANTS[variant % LEARNER_VARIANTS.length];
  const { model, bones } = makePerson(v.model, v);
  const group = new THREE.Group();
  group.add(model);
  const P = SEATED[pose] || SEATED.read;
  for (const [n, x, y, z] of P.turn) turn(bones, n, x, y, z);
  model.updateMatrixWorld(true);
  for (const [n, c, d] of P.aim) aim(model, bones, n, c, d);
  // hips on the seat (lower for the man model's longer thighs is handled by the seat offset)
  bones.pelvis.position.y -= 0.42 * (v.model === 'real_man' ? 1.04 : 1.0);
  bones.pelvis.position.z -= 0.05;
  const base = { spine_01: bones.spine_01.quaternion.clone(), head: bones.head.quaternion.clone() };
  const sway = new THREE.Quaternion();
  let t = phase;
  return {
    group,
    update(dt) {
      t += dt * speed;
      const s = Math.sin(t);
      sway.setFromEuler(_e.set(0.09 * s, 0, 0));
      bones.spine_01.quaternion.copy(base.spine_01).multiply(sway);
      sway.setFromEuler(_e.set(-0.05 * s + 0.03 * Math.sin(t * 0.37), 0, 0));
      bones.head.quaternion.copy(base.head).multiply(sway);
      // learning aloud: the lips move softly, with pauses
      if (bones.jaw) bones.jaw.rotation.x = speechJaw(t * 0.9 + phase) * 0.45 * (Math.sin(t * 0.21 + phase) > -0.3 ? 1 : 0);
    },
  };
}

// ---------------------------------------------------------------- the walking hero
/**
 * Same interface the game uses for the cartoon hero (group, carry, play, setSpeed, update,
 * dispose, jumpT), animated procedurally: walk/run cycle with arm swing and knee bend, idle
 * breathing, jump/fall, carrying books in both arms and a happy cheer.
 */
export class RealCharacter {
  /**
   * opts.crowd: a background person (simplified model + random variety);
   * opts.dancer: dances with raised arms; opts.speedRef: game speed that maps to timeScale 1.
   */
  constructor(look = 'boy', { crowd = false, dancer = false, speedRef = null } = {}) {
    let spec = REAL_LOOKS[look] || REAL_LOOKS.boy;
    if (crowd) spec = { ...vary(spec), crowd: true };
    this.look = look;
    this.dancer = dancer;
    this.speedRef = speedRef || { walk: 3.4, sprint: 7 };
    const { model, bones } = makePerson(crowd ? `${spec.model}_lo` : spec.model, spec);
    this.model = model;
    this.bones = bones;
    this.group = new THREE.Group();
    this.group.add(model);
    model.updateMatrixWorld(true);
    this.height = new THREE.Box3().setFromObject(model).max.y;
    this.pelvisY = bones.pelvis.position.y;
    this.head = bones.head;
    this.carry = new THREE.Group();
    this.carry.position.set(0, this.height * 0.6, 0.3);
    this.carry.scale.setScalar(0.85);
    this.group.add(this.carry);
    this.anim = 'idle';
    this.talking = false; // set by the game while this character's line is being spoken
    this.jawOpen = 0;
    this.speed = 0;
    this.phase = 0;
    this.t = 0;
    this.jumpT = 0;
    this.update(0);
  }

  play(name, fade = 0.2, { timeScale = 1, once = false } = {}) {
    if (name !== this.anim || once) { this.anim = name; this.animT = 0; }
    this.once = once ? 1.4 : 0;
    this.setSpeed(timeScale);
  }

  /** Mirrors the AnimationAction the game checks: a one-shot (`once`) gesture ends after 1.4 s. */
  get current() {
    return { isRunning: () => !this.once || this.animT < this.once };
  }

  get currentName() {
    return this.anim;
  }

  // the game passes speed / speedRef as the time scale
  setSpeed(ts) {
    this.speed = this.anim === 'sprint' ? ts * this.speedRef.sprint : this.anim === 'walk' ? ts * this.speedRef.walk : 0;
  }

  update(dt) {
    const B = this.bones, M = this.model;
    this.t += dt;
    this.animT = (this.animT || 0) + dt;
    const a = this.anim;
    const moving = a === 'walk' || a === 'sprint';
    const run = Math.min(1, Math.max(0, (this.speed - 3) / 3)); // 0 walk … 1 run
    const stride = 1.1 + 0.6 * run; // metres per step pair
    if (moving) this.phase += dt * (this.speed / stride) * Math.PI * 2;
    const ph = this.phase;
    const k = dt === 0 ? 1 : Math.min(1, dt * 14); // smoothing between poses
    const carrying = this.carry.children.length > 0 || a === 'holding-both';
    const breath = Math.sin(this.t * 1.8) * 0.02;

    // ---- spine and pelvis
    let lean = 0.02 + breath * 0.3, bob = 0, twist = 0;
    if (moving) {
      lean = 0.06 + 0.16 * run;
      bob = -Math.abs(Math.cos(ph)) * (0.02 + 0.03 * run);
      twist = Math.sin(ph) * (0.08 + 0.06 * run);
    }
    if (a === 'jump') lean = -0.05;
    if (a === 'emote-yes') lean = -0.12;
    B.pelvis.position.y = THREE.MathUtils.lerp(B.pelvis.position.y, this.pelvisY + bob + (a === 'jump' ? -0.04 : 0), k);
    turn(B, 'pelvis', 0, twist * 0.5, 0, k);
    turn(B, 'spine_01', lean * 0.5, -twist * 0.6, 0, k);
    turn(B, 'spine_02', lean * 0.3 + breath, -twist * 0.3, 0, k);
    turn(B, 'spine_03', lean * 0.2, 0, 0, k);
    turn(B, 'neck_01', -lean * 0.4, 0, 0, k);
    turn(B, 'head', a === 'emote-yes' ? -0.2 : 0.05, moving ? twist * 0.5 : Math.sin(this.t * 0.4) * 0.15, 0, k);
    M.updateMatrixWorld(true);

    // ---- legs
    for (const [side, sx, off] of [['l', 1, 0], ['r', -1, Math.PI]]) {
      let th = 0, kn = 0.05;
      if (moving) {
        const p = ph + off;
        th = (0.42 + 0.3 * run) * Math.sin(p);
        kn = 0.1 + (0.75 + 0.6 * run) * Math.max(0, Math.cos(p)) ** 1.5 + 0.15 * run;
      } else if (a === 'jump') { th = 0.7; kn = 1.3; }
      else if (a === 'fall') { th = side === 'l' ? 0.35 : 0.1; kn = 0.6; }
      else if (a === 'emote-yes') { th = 0; kn = 0.05; }
      aim(M, B, `thigh_${side}`, `calf_${side}`, dir(th, sx * 0.07), k);
      aim(M, B, `calf_${side}`, `foot_${side}`, dir(th - kn, sx * 0.03), k);
    }

    // ---- arms
    for (const [side, sx, off] of [['l', 1, Math.PI], ['r', -1, 0]]) {
      let up, low;
      if (carrying) {
        up = [sx * 0.18, -0.85, 0.45];
        low = [-sx * 0.55, 0.2, 0.8];
      } else if (this.dancer && (moving || a === 'emote-yes')) {
        // circle dance: arms up and swaying with the beat, hands open
        const w = Math.sin(this.t * 4.2 + off);
        up = [sx * (0.75 + 0.15 * w), 0.55 + 0.2 * w, 0.2];
        low = [sx * 0.2, 1, 0.15 + 0.1 * w];
      } else if (a === 'interact-right' && side === 'r') {
        // explaining: the right hand raised in front, palm out, moving a little
        const w = Math.sin(this.animT * 6) * 0.15;
        up = [-0.25, -0.35, 0.9];
        low = [0.1 + w, 0.75, 0.6];
      } else if (a === 'emote-yes') {
        up = [sx * 0.55, 0.8, 0.15];
        low = [sx * 0.25, 1, 0.1];
      } else if (a === 'jump' || a === 'fall') {
        up = [sx * 0.7, a === 'jump' ? 0.5 : -0.1, 0.4];
        low = [sx * 0.5, 0.6, 0.6];
      } else {
        const sw = moving ? (0.45 + 0.35 * run) * Math.sin(ph + off) : Math.sin(this.t * 1.8 + off) * 0.02;
        up = [sx * 0.16, -Math.cos(sw), Math.sin(sw)];
        const bend = 0.25 + (moving ? 0.35 + 1.0 * run : 0) + Math.max(0, sw) * 0.4;
        low = [sx * 0.05, -Math.cos(sw + bend), Math.sin(sw + bend)];
      }
      aim(M, B, `upperarm_${side}`, `lowerarm_${side}`, up, k);
      aim(M, B, `lowerarm_${side}`, `hand_${side}`, low, k);
    }

    // ---- jaw: moves with speech, closes smoothly when the line ends
    if (B.jaw) {
      const want = this.talking ? speechJaw(this.t) : 0;
      this.jawOpen += (want - this.jawOpen) * Math.min(1, dt * 22);
      B.jaw.rotation.x = this.jawOpen;
    }
  }

  dispose() {
    this.head?.traverse((o) => {
      if (o.isMesh && o.material === hatMaterial) o.geometry.dispose();
    });
  }
}
