// A semi-realistic chassid (models/chassid_real.glb, built by tools/make-chassid.py from
// MakeHuman CC0 data) seated at a study table, leaning over a sefer and swaying gently while
// he learns. The rig has world-aligned bones, so each pose angle below is a plain rotation
// about the X (lean forward/back), Y (turn) or Z (sideways) axis in the parent's frame.
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { loadModel } from './characters';

const MODEL = 'chassid_real';

let materials = null;
function realMaterials() {
  if (materials) return materials;
  const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
  materials = {
    skin: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.55, sheen: 0.35, sheenColor: new THREE.Color(0xffc0a0), sheenRoughness: 0.6 }),
    shirt: new THREE.MeshStandardMaterial({ vertexColors: true, color: 0xd6d6d2, roughness: 0.9 }),
    trousers: std({ roughness: 0.7 }),
    shoes: std({ roughness: 0.25, metalness: 0.1 }),
    hair: std({ roughness: 0.9, side: THREE.DoubleSide }),
    beard: std({ roughness: 0.95, side: THREE.DoubleSide }),
    kippah: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 1, sheen: 1, sheenColor: new THREE.Color(0x404050), side: THREE.DoubleSide }),
    eyes: std({ roughness: 0.08 }),
    glasses: std({ roughness: 0.3, metalness: 0.7 }),
    tzitzit: std({ roughness: 0.9 }),
  };
  return materials;
}

// Spine/head: [bone, x, y, z] Euler angles (radians). Limbs: [bone, child, dx, dy, dz] — the
// world direction (character space: +Z forward, +Y up, +X his left) the bone should point to.
const POSES = {
  // forearms on the table, reading
  read: {
    turn: [['spine_01', 0.16, 0, 0], ['spine_02', 0.14, 0, 0], ['spine_03', 0.1, 0, 0], ['neck_01', 0.15, 0, 0], ['head', 0.32, 0, 0]],
    aim: [
      ['thigh_l', 'calf_l', 0.1, -0.08, 1], ['thigh_r', 'calf_r', -0.1, -0.08, 1],
      ['calf_l', 'foot_l', 0.02, -1, 0.12], ['calf_r', 'foot_r', -0.02, -1, 0.12],
      ['upperarm_l', 'lowerarm_l', 0.3, -0.62, 0.72], ['upperarm_r', 'lowerarm_r', -0.3, -0.62, 0.72],
      ['lowerarm_l', 'hand_l', -0.45, 0.05, 0.9], ['lowerarm_r', 'hand_r', 0.45, 0.05, 0.9],
    ],
  },
  // one hand holding his head, like the man in the photo
  think: {
    turn: [['spine_01', 0.2, 0, 0], ['spine_02', 0.16, 0, 0.04], ['spine_03', 0.1, 0, 0.04], ['neck_01', 0.18, 0, 0], ['head', 0.3, -0.12, 0.1]],
    aim: [
      ['thigh_l', 'calf_l', 0.12, -0.08, 1], ['thigh_r', 'calf_r', -0.08, -0.08, 1],
      ['calf_l', 'foot_l', 0.03, -1, 0.15], ['calf_r', 'foot_r', -0.02, -1, 0.05],
      ['upperarm_l', 'lowerarm_l', 0.3, -0.62, 0.72], ['lowerarm_l', 'hand_l', -0.45, 0.05, 0.9],
      ['upperarm_r', 'lowerarm_r', -0.1, -0.55, 0.85], ['lowerarm_r', 'hand_r', 0.12, 0.9, 0.2],
    ],
  },
};

/** Load once; returns a factory for posed learners. */
export async function loadLearners() {
  const gltf = await loadModel(MODEL);
  const mats = realMaterials();
  gltf.scene.traverse((o) => {
    if (o.isMesh && mats[o.material.name]) o.material = mats[o.material.name];
  });
  return (opts) => createLearner(gltf, opts);
}

/**
 * A seated learner. `seatY` is the seat height; the figure is placed so the hips rest on it.
 * Returns { group, update(dt) }.
 */
function createLearner(gltf, { pose = 'read', phase = 0, speed = 2.2 } = {}) {
  const group = new THREE.Group();
  const model = cloneSkinned(gltf.scene);
  group.add(model);
  const bones = {};
  model.traverse((o) => {
    if (o.isBone) bones[o.name] = o;
    if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; }
  });
  const base = {};
  const P = POSES[pose] || POSES.read;
  for (const [name, x, y, z] of P.turn) bones[name]?.rotation.set(x, y, z, 'YXZ');
  // limbs: rotate each bone so its child lies along the wanted direction
  const qp = new THREE.Quaternion(), want = new THREE.Vector3(), rest = new THREE.Vector3();
  model.updateMatrixWorld(true);
  const rootQ = model.getWorldQuaternion(new THREE.Quaternion()).invert();
  for (const [name, child, dx, dy, dz] of P.aim) {
    const b = bones[name], c = bones[child];
    if (!b || !c) continue;
    b.parent.getWorldQuaternion(qp);
    qp.premultiply(rootQ).invert();
    want.set(dx, dy, dz).normalize().applyQuaternion(qp);
    rest.copy(c.position).normalize();
    b.quaternion.setFromUnitVectors(rest, want);
    b.updateMatrixWorld(true);
  }
  for (const name of ['spine_01', 'head']) base[name] = bones[name].quaternion.clone();
  // sit the hips on the seat: the pelvis drops by the thigh length's vertical change
  const pelvis = bones.pelvis;
  pelvis.position.y -= 0.42;
  pelvis.position.z -= 0.05;
  const sway = new THREE.Quaternion();
  const e = new THREE.Euler();
  let t = phase;
  return {
    group,
    update(dt) {
      // shuckling: a soft forward-and-back sway from the hips while learning
      t += dt * speed;
      const s = Math.sin(t);
      e.set(0.09 * s, 0, 0);
      sway.setFromEuler(e);
      if (base.spine_01) bones.spine_01.quaternion.copy(base.spine_01).multiply(sway);
      e.set(-0.05 * s + 0.03 * Math.sin(t * 0.37), 0, 0);
      sway.setFromEuler(e);
      if (base.head) bones.head.quaternion.copy(base.head).multiply(sway);
    },
  };
}
