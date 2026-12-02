// Semi-realistic people (models/real_*.glb, built by tools/make-people.py from MakeHuman CC0
// data): seated learners for the library and a walking hero with procedural animation.
// The rigs have world-aligned bones, so poses are written as directions in character space
// (+Z forward, +Y up, +X the character's left) and each bone is rotated to point that way.
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { loadModel } from './characters';

export const REAL_MODELS = ['real_man', 'real_elder', 'real_boy', 'real_girl'];

// The game's heroes as realistic children (and the chassid as a grown man). Variations keep
// them from looking like twins.
export const REAL_LOOKS = {
  boy: { model: 'real_boy', hair: 0xffffff, shirt: 0xffffff },
  boy2: { model: 'real_boy', hair: 0x553322, glasses: false, shirt: 0xdde8ff },
  girl: { model: 'real_girl', hair: 0xffffff, shirt: 0xffffff },
  girl2: { model: 'real_girl', hair: 0x3a2418, shirt: 0xffd6e0, skirt: 0x5a2a3a },
  chassid: { model: 'real_man', hat: true, hair: 0x555555, beard: 0x666666 },
};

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
      kippah: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 1, sheen: 1, sheenColor: new THREE.Color(0x3a3a48) }),
      eyes: std({ roughness: 0.08 }),
      glasses: std({ roughness: 0.3, metalness: 0.7 }),
      tzitzit: std({ roughness: 0.9 }),
    };
  }
  return baseMats[o.material.name];
}


const hatMaterial = new THREE.MeshStandardMaterial({ color: 0x050506, roughness: 0.75, envMapIntensity: 0.4 });
function makeHat() {
  const g = new THREE.Group();
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.13, 24), hatMaterial);
  crown.position.y = 0.075;
  const dent = new THREE.Mesh(new THREE.SphereGeometry(0.086, 20, 8, 0, Math.PI * 2, 0, 0.6), hatMaterial);
  dent.scale.y = 0.4; dent.position.y = 0.13;
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.008, 32), hatMaterial);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.096, 0.097, 0.025, 24), new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.3 }));
  band.position.y = 0.025;
  g.add(crown, dent, brim, band);
  g.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  return g;
}

/** Clone a person and apply a variation: tints, glasses, hat, size. */
function makePerson(name, v = {}) {
  const gltf = loadModelSync(name);
  const model = cloneSkinned(gltf.scene);
  const bones = {};
  const tint = { hair: v.hair, beard: v.beard ?? v.hair, shirt: v.shirt, skirt: v.skirt };
  model.traverse((o) => {
    if (o.isBone) bones[o.name] = o;
    if (!o.isMesh) return;
    const m = materialsFor(o);
    const t = tint[o.material.name];
    o.material = t !== undefined && t !== 0xffffff ? m.clone() : m;
    if (t !== undefined && t !== 0xffffff) o.material.color.multiply(new THREE.Color(t));
    if (o.material.name === 'glasses' && v.glasses === false) o.visible = false;
    o.castShadow = true;
    o.receiveShadow = true;
    o.frustumCulled = false;
  });
  if (v.scale) model.scale.setScalar(v.scale);
  if (v.hat) {
    model.updateMatrixWorld(true);
    const hat = makeHat();
    const top = new THREE.Box3().setFromObject(model).max.y / (v.scale || 1);
    hat.position.set(0, top - bones.head.getWorldPosition(new THREE.Vector3()).y / (v.scale || 1) - 0.06, -0.01);
    hat.rotation.x = -0.08;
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
  { model: 'real_man', glasses: false, hat: true, hair: 0x444444, beard: 0x444444, scale: 1.04 },
  { model: 'real_elder', glasses: false, hat: true },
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
  constructor(look = 'boy') {
    const spec = REAL_LOOKS[look] || REAL_LOOKS.boy;
    this.look = look;
    const { model, bones } = makePerson(spec.model, spec);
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
    this.speed = 0;
    this.phase = 0;
    this.t = 0;
    this.jumpT = 0;
    this.update(0);
  }

  play(name, fade = 0.2, { timeScale = 1 } = {}) {
    if (name !== this.anim) { this.anim = name; this.animT = 0; }
    this.setSpeed(timeScale);
  }

  // the game passes speed / 3.4 for walking and speed / 7 for sprinting
  setSpeed(ts) {
    this.speed = this.anim === 'sprint' ? ts * 7 : this.anim === 'walk' ? ts * 3.4 : 0;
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
  }

  dispose() {
    this.head?.traverse((o) => {
      if (o.isMesh && o.material === hatMaterial) o.geometry.dispose();
    });
  }
}
