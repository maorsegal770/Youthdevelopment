// Animated characters and props from the CC0 model pack in ./models (see models/README.md).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

const URLS = import.meta.glob('./models/*.glb', { eager: true, query: '?url', import: 'default' });
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const pending = new Map();
const loaded = new Map();

export function loadModel(name) {
  if (!pending.has(name)) {
    const url = URLS[`./models/${name}.glb`];
    if (!url) throw new Error(`Unknown model: ${name}`);
    pending.set(name, loader.loadAsync(url).then((gltf) => {
      gltf.scene.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
        }
      });
      loaded.set(name, gltf);
      return gltf;
    }));
  }
  return pending.get(name);
}

export const preloadModels = (names) => Promise.all(names.map(loadModel));
export const isLoaded = (name) => loaded.has(name);

// Mark a subtree as sharing geometry/materials with the cache, so level cleanup skips it.
const markShared = (o) => { o.userData.shared = true; return o; };

/** A static prop (tree, building, car) scaled to `height` (or by `scale`), feet on y=0. */
export function prop(name, { height = null, scale = null, rotY = 0 } = {}) {
  const gltf = loaded.get(name);
  if (!gltf) throw new Error(`Model not preloaded: ${name}`);
  const inner = gltf.scene.clone(true);
  const box = new THREE.Box3().setFromObject(inner);
  const size = box.getSize(new THREE.Vector3());
  const k = scale ?? (height ? height / size.y : 1);
  inner.scale.setScalar(k);
  inner.position.set(-(box.min.x + box.max.x) / 2 * k, -box.min.y * k, -(box.min.z + box.max.z) / 2 * k);
  const g = new THREE.Group();
  g.add(markShared(inner));
  g.rotation.y = rotY;
  g.userData.size = size.multiplyScalar(k);
  return g;
}

// Character looks. `accessories` are attached to the head bone.
export const LOOKS = {
  boy: { model: 'mini_male_a', accessories: ['kippah'] },
  boy2: { model: 'mini_male_f', accessories: ['kippah'] },
  girl: { model: 'mini_female_b', accessories: ['bow'] },
  girl2: { model: 'mini_female_f', accessories: [] },
  chassid: { model: 'mini_male_d', accessories: ['hat', 'beard'] },
  chassid2: { model: 'mini_male_b', accessories: ['hat'] },
  chassid3: { model: 'mini_male_e', accessories: ['hat', 'beard'] },
  villager: { model: 'mini_male_b', accessories: ['cap'] },
  villagerW: { model: 'mini_female_c', accessories: [] },
  villagerW2: { model: 'mini_female_d', accessories: [] },
  librarian: { model: 'mini_male_e', accessories: ['kippah', 'beard'] },
  conductor: { model: 'mini_male_c', accessories: [] },
  captain: { model: 'mini_male_d', accessories: ['cap', 'beard'] },
  passerby: { model: 'mini_male_a', accessories: ['kippah'] },
  passerbyW: { model: 'mini_female_e', accessories: [] },
};
export const CHARACTER_MODELS = [...new Set(Object.values(LOOKS).map((l) => l.model))];

const ACC = {
  kippah: () => new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.32), new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.6 })),
  cap: () => {
    const g = new THREE.Group();
    const m = new THREE.MeshStandardMaterial({ color: 0x3f3f46, roughness: 0.8 });
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.55, 0.22, 16), m);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.05, 0.35), m);
    visor.position.set(0, -0.08, 0.5);
    g.add(top, visor);
    return g;
  },
  hat: () => {
    const g = new THREE.Group();
    const m = new THREE.MeshStandardMaterial({ color: 0x0b0b0b, roughness: 0.55 });
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.5, 0.55, 18), m);
    crown.position.y = 0.2;
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.05, 24), m);
    brim.position.y = -0.05;
    g.add(crown, brim);
    return g;
  },
  bow: () => {
    const g = new THREE.Group();
    const m = new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.5 });
    for (const s of [-1, 1]) {
      const loop = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.3, 8), m);
      loop.rotation.z = s * Math.PI / 2;
      loop.position.x = s * 0.15;
      g.add(loop);
    }
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), m));
    return g;
  },
  beard: () => {
    const m = new THREE.MeshStandardMaterial({ color: 0x3b2a1e, roughness: 1 });
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.5, 0.25), m);
    return b;
  },
};

export class Character {
  constructor(look = 'boy', { height = 1.55 } = {}) {
    const spec = LOOKS[look] || LOOKS.boy;
    const gltf = loaded.get(spec.model);
    if (!gltf) throw new Error(`Character model not preloaded: ${spec.model}`);
    this.look = look;
    this.group = new THREE.Group();
    this.model = markShared(cloneSkinned(gltf.scene));
    const box = new THREE.Box3().setFromObject(this.model);
    const k = height / (box.max.y - box.min.y);
    this.model.scale.setScalar(k);
    this.model.position.y = -box.min.y * k;
    this.group.add(this.model);
    this.mixer = new THREE.AnimationMixer(this.model);
    this.actions = {};
    for (const clip of gltf.animations) this.actions[clip.name] = this.mixer.clipAction(clip);
    this.current = null;
    this.play('idle', 0);

    // head bone + accessories, sized from the head mesh (model units)
    this.head = this.model.getObjectByName('head');
    const headMesh = this.model.getObjectByName('head-mesh');
    if (this.head && headMesh) {
      this.model.updateMatrixWorld(true);
      const hb = new THREE.Box3().setFromObject(headMesh);
      const inv = new THREE.Matrix4().copy(this.head.matrixWorld).invert();
      const top = new THREE.Vector3((hb.min.x + hb.max.x) / 2, hb.max.y, (hb.min.z + hb.max.z) / 2).applyMatrix4(inv);
      const chin = new THREE.Vector3((hb.min.x + hb.max.x) / 2, hb.min.y, hb.max.z).applyMatrix4(inv);
      const headW = (hb.max.x - hb.min.x) / this.head.getWorldScale(new THREE.Vector3()).x;
      for (const a of spec.accessories) {
        const m = ACC[a]();
        m.traverse((o) => { if (o.isMesh) o.castShadow = true; });
        m.scale.setScalar(headW * (a === 'hat' ? 0.9 : a === 'kippah' ? 0.55 : a === 'beard' ? 0.95 : 0.9));
        if (a === 'beard') m.position.copy(chin).add(new THREE.Vector3(0, headW * 0.12, -headW * 0.08));
        else if (a === 'bow') m.position.copy(top).add(new THREE.Vector3(0, -headW * 0.05, -headW * 0.35));
        else m.position.copy(top).add(new THREE.Vector3(0, a === 'kippah' ? -headW * 0.06 : headW * 0.02, a === 'kippah' ? -headW * 0.1 : 0));
        this.head.add(m);
      }
    }
    // books carried in front of the chest
    this.carry = new THREE.Group();
    this.carry.position.set(0, height * 0.5, height * 0.22);
    this.group.add(this.carry);
  }

  play(name, fade = 0.2, { once = false, timeScale = 1 } = {}) {
    const next = this.actions[name];
    if (!next) return;
    next.timeScale = timeScale;
    if (this.current === next) return;
    next.reset();
    next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    next.clampWhenFinished = once;
    next.enabled = true;
    if (this.current && fade > 0) next.crossFadeFrom(this.current, fade, false);
    else if (this.current) this.current.stop();
    next.play();
    this.current = next;
    this.currentName = name;
  }

  setSpeed(timeScale) {
    if (this.current) this.current.timeScale = timeScale;
  }

  update(dt) {
    this.mixer.update(dt);
  }

  dispose() {
    this.mixer.stopAllAction();
    // accessories own their geometry/materials; the model itself is shared with the cache
    this.head?.traverse((o) => {
      if (o.isMesh && !o.userData.shared && o.parent === this.head) {
        o.geometry.dispose();
        o.material.dispose();
      }
    });
  }
}
