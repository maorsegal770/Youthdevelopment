// "ה' טבת – מסע הספרים" game engine.
//   FastNoiseLite + meshoptimizer → terrain (world.js)
//   Jolt Physics                  → player, crates, buildings, rocking ship
//   Recast/Detour                 → navmesh, villagers, pedestrians, dancers, item placement
//   three.js                      → rendering, bloom, particles
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
// Real .wasm builds (not base64-in-JS): smaller download, compiled while streaming.
import initJolt from 'jolt-physics/wasm';
import initRecastWasm from '@recast-navigation/wasm/wasm';
import { init as initRecast, NavMeshQuery, Crowd } from '@recast-navigation/core';
import { generateSoloNavMesh } from '@recast-navigation/generators';
import { ParticleSystem } from '../particles';
import { Sfx } from '../sfx';
import { Music } from './music';
import { DIALOGUE, READING_CORNER } from './content';
import { STYLES } from './styles';
import { createDove } from './dove';
import {
  buildTerrain, buildBook, buildGlow, buildStar, buildCamera,
  buildHouse, build770, buildBookshelf, buildTrain, buildShipHull, buildTree,
} from './world';
import { buildIntroSets, setIntroScene, updateCinematic } from './intro';
import { makeLibraryKit, buildBookcases, buildStudyTable, buildFloor, buildReadingCorner } from './library-real';
import { loadPeople, peopleReady, createLearner, RealCharacter } from './people';
import { Character, CHARACTER_MODELS, LOOKS, isLoaded, loadModel, preloadModels, prop } from './characters';

// Models the first chapter needs (loaded before the title shows); the rest stream in afterwards.
const NATURE_MODELS = [
  'tree_oak', 'tree_pine', 'tree_pine_tall', 'tree_fat', 'tree_autumn', 'bush', 'bush_large', 'rock_large', 'rock_small',
  'fence', 'log', 'stump', 'flower_red', 'campfire', 'tent', 'barrel', 'barrels',
];
const STREET_MODELS = [
  'building_a', 'building_b', 'building_c', 'building_d', 'building_e', 'building_f', 'building_g', 'building_h',
  'sedan', 'taxi', 'van', 'suv', 'hatchback_sports', 'delivery_van',
];
const FIRST_CHARACTERS = ['mini_male_a', 'mini_female_b', 'mini_male_b', 'mini_female_c', 'mini_female_d'];

// Gentle colour grade + vignette, applied before tone mapping.
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null }, saturation: { value: 1.12 }, vignette: { value: 0.28 },
    tint: { value: new THREE.Vector3(1, 1, 1) }, outline: { value: 0 }, posterize: { value: 0 }, paper: { value: 0 },
    texel: { value: new THREE.Vector2(1 / 1024, 1 / 1024) },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float saturation; uniform float vignette; uniform vec3 tint;
    uniform float outline; uniform float posterize; uniform float paper; uniform vec2 texel; varying vec2 vUv;
    float lum(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      if (posterize > 0.5) {
        // soft watercolour bands: posterize luminance, keep hue
        float l0 = lum(c.rgb) + 1e-4;
        float lq = floor(l0 * posterize + 0.5) / posterize;
        c.rgb *= mix(1.0, lq / l0, 0.55);
      }
      float l = lum(c.rgb);
      c.rgb = mix(vec3(l), c.rgb, saturation) * tint;
      if (outline > 0.5) {
        // ink lines from a Sobel edge on luminance
        vec2 t = texel * 1.4;
        float tl = lum(texture2D(tDiffuse, vUv + vec2(-t.x, t.y)).rgb), tr = lum(texture2D(tDiffuse, vUv + vec2(t.x, t.y)).rgb);
        float bl = lum(texture2D(tDiffuse, vUv + vec2(-t.x, -t.y)).rgb), br = lum(texture2D(tDiffuse, vUv + vec2(t.x, -t.y)).rgb);
        float gx = (tr + br) - (tl + bl), gy = (tl + tr) - (bl + br);
        float e = smoothstep(0.08, 0.3, length(vec2(gx, gy)));
        c.rgb = mix(c.rgb, vec3(0.23, 0.16, 0.1), e * 0.75);
      }
      if (paper > 0.5) {
        float g = hash(floor(vUv / texel / 2.0)) * 0.06 + hash(floor(vUv * 90.0)) * 0.05;
        c.rgb = c.rgb * (0.96 + g) + vec3(0.02, 0.015, 0.0);
      }
      float d = distance(vUv, vec2(0.5));
      c.rgb *= 1.0 - vignette * smoothstep(0.35, 0.85, d);
      gl_FragColor = c;
    }`,
};

// Dispose geometry/materials of a level object, skipping subtrees shared with the model cache.
function disposeTree(o, keep) {
  if (o.userData?.shared) return;
  o.geometry?.dispose();
  if (o.material && o.material !== keep) {
    (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { m.map?.dispose(); m.dispose(); });
  }
  for (const c of o.children) disposeTree(c, keep);
}

let libsPromise = null;
const loadLibs = () => {
  if (!libsPromise) libsPromise = Promise.all([initJolt(), initRecast(initRecastWasm)]).then(([Jolt]) => Jolt);
  return libsPromise;
};

const HEB_LETTERS = ['א', 'ב', 'ג', 'ד', 'ה', 'ו'];
const STATIC = 0;
const MOVING = 1;
const R = 0.45; // player collision sphere radius
const PAR_TIME = { lubavitch: 150, otwock: 240, '770': 240, celebration: 150 };
const rand = (a, b) => a + Math.random() * (b - a);

const SKIES = {
  day: { top: 0x4f86f7, mid: 0xa8c8ff, bottom: 0xffe2c2, fog: 0xffe2c2, sun: 2.6, hemi: 1.1 },
  snow: { top: 0x6b7f99, mid: 0xb8c6d9, bottom: 0xe6edf5, fog: 0xdfe7f1, sun: 1.3, hemi: 0.9, env: 0.12, exposure: 0.8 },
  sea: { top: 0x3b6fd1, mid: 0x9cc3f0, bottom: 0xd9ecff, fog: 0xcfe4f7, sun: 2.4, hemi: 1.1 },
  // inside the 770 library (realistic look): warm lamplight, the far shelves fade into shadow
  library: { top: 0x1a100a, mid: 0x2a1a10, bottom: 0x3a2414, fog: 0x24160d, sun: 1.7, hemi: 0.6, env: 0.55, exposure: 1.05 },
  evening: { top: 0x101a4a, mid: 0x5b3a8a, bottom: 0xff9a62, fog: 0x6b4a7a, sun: 0.9, hemi: 0.7, env: 0.22 },
};

export class SeforimGame {
  constructor(container, { onHud, onEvent } = {}) {
    this.container = container;
    this.onHud = onHud || (() => {});
    this.onEvent = onEvent || (() => {});
    this.state = 'loading';
    this.input = { keys: new Set(), joyX: 0, joyY: 0, jumpQueued: false };
    this.camYaw = Math.PI;
    this.camPitch = 0.38;
    this.camDist = 9;
    this.lastDrag = -10;
    this.time = 0;
    this.clock = new THREE.Clock();
    this.sfx = new Sfx();
    this.music = new Music(this.sfx);
    this.L = null;
    this.characterKind = 'boy';
    this.powers = {};
    this.realPeople = false; // true: every character is a realistic person (test build)
    this.realLibrary = false; // true: realistic library + learners in chapter 4 (test build sample)
    this.bonusTowers = false; // true: books on the crate towers are an optional bonus (test build first)
    this.hudTimer = 0;
  }

  // ================================================================ setup
  async init() {
    performance.mark('seforim:init');
    let r;
    try {
      r = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    } catch (e) {
      // Usually iPhone Lockdown Mode, or a browser/device with 3D graphics turned off.
      const err = new Error(e?.message || 'WebGL unavailable');
      err.code = 'webgl';
      throw err;
    }
    r.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    Object.assign(r.domElement.style, { display: 'block', width: '100%', height: '100%', touchAction: 'none', outline: 'none' });
    r.domElement.tabIndex = 0;
    this.container.appendChild(r.domElement);
    this.renderer = r;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(55, 1, 0.1, 800);
    this.composer = new EffectComposer(r);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.45, 0.9);
    this.composer.addPass(this.bloom);
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);
    this.composer.addPass(new OutputPass());
    // image-based lighting from a procedural studio environment (no download)
    const pmrem = new THREE.PMREMGenerator(r);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.45;
    pmrem.dispose();

    this.buildBaseScene();
    this.fadeEl = document.createElement('div');
    Object.assign(this.fadeEl.style, { position: 'absolute', inset: '0', background: '#000', opacity: '0', pointerEvents: 'none' });
    this.container.appendChild(this.fadeEl);
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.container);
    this.resize();
    this.bindInput();

    const [Jolt] = await Promise.all([
      loadLibs().then((j) => { performance.mark('seforim:wasm'); return j; }),
      preloadModels([...FIRST_CHARACTERS, LOOKS[this.characterKind]?.model || 'mini_male_a', ...NATURE_MODELS]).then(() => performance.mark('seforim:models')),
    ]);
    // everything else in the background, so later chapters open instantly
    this.restModels = preloadModels([...CHARACTER_MODELS, ...STREET_MODELS]).catch((e) => console.warn(e));
    if (this.disposed) return;
    this.Jolt = Jolt;
    this.modelsReady = true;
    this.setCharacter(this.characterKind);
    this.setupPhysics();
    this.loop();
  }

  /**
   * Keeps the frame rate up on slower phones: below ~40 fps the render resolution steps down
   * (to 0.85 of a CSS pixel at the least); with steady headroom (~56 fps) it steps back up.
   */
  adaptQuality(raw) {
    if (!(raw > 0) || raw > 0.5) return; // ignore pauses and tab switches
    const q = (this.quality ||= { t: 0, frames: 0, good: 0, max: Math.min(window.devicePixelRatio || 1, 2) });
    q.t += raw;
    q.frames += 1;
    if (q.t < 1) return;
    const fps = q.frames / q.t;
    q.t = 0;
    q.frames = 0;
    const dpr = this.renderer.getPixelRatio();
    let next = dpr;
    if (fps < 40 && dpr > 0.85) { next = Math.max(0.85, dpr - 0.25); q.good = 0; }
    else if (fps > 56) { q.good += 1; if (q.good >= 3 && dpr < q.max) { next = Math.min(q.max, dpr + 0.25); q.good = 0; } }
    else q.good = 0;
    if (next !== dpr) {
      this.renderer.setPixelRatio(next);
      this.composer.setPixelRatio?.(next);
      this.resize();
    }
  }

  resize() {
    const w = Math.max(1, this.container.clientWidth), h = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.particles?.setViewportHeight(h * this.renderer.getPixelRatio());
    this.grade?.uniforms.texel.value.set(1 / (w * this.renderer.getPixelRatio()), 1 / (h * this.renderer.getPixelRatio()));
  }

  buildBaseScene() {
    const s = this.scene;
    this.skyUniforms = {
      top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, bottom: { value: new THREE.Color() },
      sunDir: { value: new THREE.Vector3(-0.4, 0.5, 0.7).normalize() }, stars: { value: 0 }, sunTint: { value: new THREE.Color(1, 0.85, 0.6) },
    };
    const sky = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.skyUniforms,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 bottom; uniform vec3 sunDir; uniform float stars; uniform vec3 sunTint; varying vec3 vDir;
        float hash(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
        void main(){ float h = vDir.y; vec3 c = mix(bottom, mid, smoothstep(-0.02, 0.25, h)); c = mix(c, top, smoothstep(0.25, 0.9, h));
        float s = max(dot(normalize(vDir), sunDir), 0.0); c += sunTint * (pow(s, 500.0) * 3.0 + pow(s, 10.0) * 0.25);
        if (stars > 0.0) { vec3 q = floor(normalize(vDir) * 260.0); float st = step(0.9965, hash(q)) * smoothstep(0.05, 0.4, h); c += vec3(st * stars * (0.6 + 0.8 * hash(q + 1.0))); }
        gl_FragColor = vec4(c, 1.0); }`,
    }));
    s.add(sky);
    s.fog = new THREE.Fog(0xffffff, 60, 220);
    this.hemi = new THREE.HemisphereLight(0xcfe2ff, 0x8a7055, 1.1);
    s.add(this.hemi);
    const sun = new THREE.DirectionalLight(0xfff2dd, 2.5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -35, right: 35, top: 35, bottom: -35, near: 1, far: 160 });
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.04;
    s.add(sun, sun.target);
    this.sun = sun;

    this.water = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200), new THREE.MeshStandardMaterial({ color: 0x1e6fb8, roughness: 0.45, metalness: 0.1, envMapIntensity: 0.2, transparent: true, opacity: 0.92 }));
    this.water.rotation.x = -Math.PI / 2;
    this.water.visible = false;
    s.add(this.water);

    this.particles = new ParticleSystem(6000);
    s.add(this.particles.points);

    this.dove = createDove();
    this.dove.group.visible = false;
    s.add(this.dove.group);
  }

  setCharacter(kind) {
    this.characterKind = kind;
    if (!this.scene || !this.modelsReady) return; // applied once the models are loaded
    const model = LOOKS[kind]?.model;
    if (model && !isLoaded(model)) {
      loadModel(model).then(() => { if (this.characterKind === kind) this.setCharacter(kind); });
      return;
    }
    const old = this.hero;
    this.hero = this.realHero && peopleReady() ? new RealCharacter(kind) : new Character(kind);
    if (old) {
      this.hero.group.position.copy(old.group.position);
      this.hero.group.rotation.copy(old.group.rotation);
      this.hero.group.visible = old.group.visible;
      this.scene.remove(old.group);
      old.dispose();
    }
    this.scene.add(this.hero.group);
    if (this.L) this.updateCarryVisual();
  }

  setupPhysics() {
    const J = this.Jolt;
    const settings = new J.JoltSettings();
    const objFilter = new J.ObjectLayerPairFilterTable(2);
    objFilter.EnableCollision(STATIC, MOVING);
    objFilter.EnableCollision(MOVING, MOVING);
    const bp = new J.BroadPhaseLayerInterfaceTable(2, 2);
    bp.MapObjectToBroadPhaseLayer(STATIC, new J.BroadPhaseLayer(0));
    bp.MapObjectToBroadPhaseLayer(MOVING, new J.BroadPhaseLayer(1));
    settings.mObjectLayerPairFilter = objFilter;
    settings.mBroadPhaseLayerInterface = bp;
    settings.mObjectVsBroadPhaseLayerFilter = new J.ObjectVsBroadPhaseLayerFilterTable(settings.mBroadPhaseLayerInterface, 2, settings.mObjectLayerPairFilter, 2);
    this.jolt = new J.JoltInterface(settings);
    J.destroy(settings);
    this.physics = this.jolt.GetPhysicsSystem();
    this.bi = this.physics.GetBodyInterface();
    this.v3 = new J.Vec3(0, 0, 0);
    this.rv3 = new J.RVec3(0, 0, 0);
    this.quat = new J.Quat(0, 0, 0, 1);
  }

  setGravity(x, y, z) {
    this.v3.Set(x, y, z);
    this.physics.SetGravity(this.v3);
  }

  addBody(shape, x, y, z, motion, layer, o = {}) {
    const J = this.Jolt;
    const p = new J.RVec3(x, y, z);
    const q = new J.Quat(0, Math.sin((o.rotY || 0) / 2), 0, Math.cos((o.rotY || 0) / 2));
    const s = new J.BodyCreationSettings(shape, p, q, motion, layer);
    if (o.friction !== undefined) s.mFriction = o.friction;
    if (o.restitution !== undefined) s.mRestitution = o.restitution;
    if (o.mass) {
      s.mOverrideMassProperties = J.EOverrideMassProperties_CalculateInertia;
      s.mMassPropertiesOverride.mMass = o.mass;
    }
    if (o.linearCast) s.mMotionQuality = J.EMotionQuality_LinearCast;
    const body = this.bi.CreateBody(s);
    this.bi.AddBody(body.GetID(), J.EActivation_Activate);
    J.destroy(s); J.destroy(p); J.destroy(q);
    this.L.bodies.push(body);
    return body;
  }

  boxShape(hx, hy, hz) {
    const J = this.Jolt;
    const v = new J.Vec3(hx, hy, hz);
    const shape = new J.BoxShapeSettings(v, Math.min(0.05, hx * 0.5, hy * 0.5, hz * 0.5)).Create().Get();
    J.destroy(v);
    return shape;
  }

  removeBody(body) {
    const id = body.GetID();
    this.bi.RemoveBody(id);
    this.bi.DestroyBody(id);
    this.L.bodies = this.L.bodies.filter((b) => b !== body);
  }

  // static box with collider + navmesh obstacle (+ optional visible mesh)
  staticBox(x, y, z, hx, hy, hz, { rotY = 0, mesh = null, nav = true, color = null, occlude = true } = {}) {
    this.addBody(this.boxShape(hx, hy, hz), x, y, z, this.Jolt.EMotionType_Static, STATIC, { rotY });
    if (color !== null) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(hx * 2, hy * 2, hz * 2), new THREE.MeshStandardMaterial({ color, roughness: 0.9 }));
      m.position.set(x, y, z);
      m.rotation.y = rotY;
      m.castShadow = m.receiveShadow = true;
      this.add(m);
      if (occlude) this.L.occluders.push(m);
    }
    if (mesh) {
      this.add(mesh);
      if (occlude) this.L.occluders.push(mesh);
    }
    if (nav) {
      const c = Math.cos(rotY), s = Math.sin(rotY);
      const base = this.L.navPos.length / 3;
      for (const yy of [y - hy, y + hy]) {
        for (const [lx, lz] of [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]]) {
          this.L.navPos.push(x + lx * c + lz * s, yy, z - lx * s + lz * c);
        }
      }
      const b = base;
      this.L.navIdx.push(
        b + 4, b + 6, b + 5, b + 4, b + 7, b + 6,
        b, b + 1, b + 5, b, b + 5, b + 4, b + 1, b + 2, b + 6, b + 1, b + 6, b + 5,
        b + 2, b + 3, b + 7, b + 2, b + 7, b + 6, b + 3, b, b + 4, b + 3, b + 4, b + 7,
      );
    }
  }

  meshCollider(soup, triCount) {
    const J = this.Jolt;
    const tris = new J.TriangleList();
    tris.resize(triCount);
    for (let t = 0; t < triCount; t++) {
      const tri = tris.at(t);
      for (let v = 0; v < 3; v++) {
        const p = tri.get_mV(v);
        p.x = soup[t * 9 + v * 3]; p.y = soup[t * 9 + v * 3 + 1]; p.z = soup[t * 9 + v * 3 + 2];
      }
    }
    const mats = new J.PhysicsMaterialList();
    const shape = new J.MeshShapeSettings(tris, mats).Create().Get();
    J.destroy(tris); J.destroy(mats);
    this.addBody(shape, 0, 0, 0, J.EMotionType_Static, STATIC, { friction: 0.9 });
    const base = this.L.navPos.length / 3;
    for (let i = 0; i < triCount * 9; i++) this.L.navPos.push(soup[i]);
    for (let i = 0; i < triCount * 3; i++) this.L.navIdx.push(base + i);
  }

  flatGround(size, y = 0, color = 0x6fae5a) {
    this.staticBox(0, y - 0.5, 0, size / 2, 0.5, size / 2, { nav: true });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshStandardMaterial({ color, roughness: 1 }));
    m.rotation.x = -Math.PI / 2;
    m.position.y = y;
    m.receiveShadow = true;
    this.add(m);
    this.L.heightAt = () => y;
  }

  walls(half, h = 4) {
    for (const [x, z, hx, hz] of [[half, 0, 0.5, half], [-half, 0, 0.5, half], [0, half, half, 0.5], [0, -half, half, 0.5]]) {
      this.staticBox(x, h / 2 - 1, z, hx, h, hz, { nav: false });
    }
  }

  buildNav(config = {}) {
    const { success, navMesh, error } = generateSoloNavMesh(new Float32Array(this.L.navPos), new Uint32Array(this.L.navIdx), {
      cs: 0.3, ch: 0.2, walkableSlopeAngle: 35, walkableHeight: 8, walkableClimb: 2, walkableRadius: 2,
      maxEdgeLen: 24, maxSimplificationError: 1.3, minRegionArea: 20, mergeRegionArea: 30, maxVertsPerPoly: 6,
      detailSampleDist: 6, detailSampleMaxError: 0.5, ...config,
    });
    if (!success) throw new Error(`navmesh: ${error}`);
    this.L.navMesh = navMesh;
    this.L.query = new NavMeshQuery(navMesh);
    this.L.crowd = new Crowd(navMesh, { maxAgents: 32, maxAgentRadius: 0.8 });
  }

  // random navmesh point reachable from the spawn and away from others
  pickPoint({ minFromSpawn = 6, avoid = [], spacing = 6, maxR = Infinity, center = null } = {}) {
    const L = this.L;
    for (let i = 0; i < 300; i++) {
      const r = center ? L.query.findRandomPointAroundCircle(center, maxR) : L.query.findRandomPoint();
      if (!r.success) continue;
      const p = r.randomPoint;
      if (Math.hypot(p.x - L.spawn.x, p.z - L.spawn.z) < minFromSpawn) continue;
      if (!center && Math.hypot(p.x, p.z) > maxR) continue;
      if (avoid.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < spacing)) continue;
      const path = L.query.computePath(L.spawn, p);
      if (!path.success || !path.path.length) continue;
      const last = path.path[path.path.length - 1];
      if (Math.hypot(last.x - p.x, last.z - p.z) > 1) continue;
      return { x: p.x, y: p.y, z: p.z };
    }
    return null;
  }

  add(...objs) {
    for (const o of objs) {
      this.scene.add(o);
      this.L.objects.push(o);
    }
  }

  // ================================================================ chapters
  async loadChapter(id, { lang = 'he' } = {}) {
    this.setState('loading');
    if (this.pausedRhythm) {
      this.pausedRhythm = false;
      this.sfx.ctx?.resume?.();
    }
    this.disposeLevel();
    const L = {
      id, lang, bodies: [], objects: [], navPos: [], navIdx: [], items: [], crates: [], npcs: [],
      zones: [], objectives: [], occluders: [], carried: 0, time: 0, factCursor: 0, heightAt: () => 0, animations: [],
    };
    this.L = L;
    this.setGravity(0, -20, 0);
    this.water.visible = false;
    this.particles.clear();
    if (id !== 'lubavitch') await this.restModels;
    if (this.realPeople) await loadPeople().catch(() => {});
    if (this.disposed || this.L !== L) return;
    const builders = { intro: this.buildIntro, lubavitch: this.buildLubavitch, otwock: this.buildOtwock, ship: this.buildShip, '770': this.build770, celebration: this.buildCelebration };
    await builders[id].call(this);
    if (this.disposed || this.L !== L) return;
    // realistic hero in the realistic library chapter (test build sample)
    const realHero = (this.realPeople || (id === '770' && this.realLibrary)) && peopleReady();
    if (realHero !== !!this.realHero) {
      this.realHero = realHero;
      if (this.hero) this.setCharacter(this.characterKind);
    }
    this.spawnPlayer();
    this.addQuestGiver();
    this.applyStyleToLevel();
    this.camYaw = L.camYaw ?? Math.PI;
    this.camDist = L.cam?.dist ?? 9;
    this.camPitch = L.cam?.pitch ?? 0.38;
    this.updateCamera(1, true);
    performance.mark(`seforim:chapter:${id}`);
    this.flyT = 0;
    this.setState('intro');
  }

  setStyle(name) {
    this.styleName = STYLES[name] ? name : 'classic';
    if (this.L) {
      this.applySky(this.L.skyName || 'day');
      this.applyStyleToLevel();
    }
  }

  /** Window glow and other per-level material tweaks for the current style. */
  applyStyleToLevel() {
    const st = STYLES[this.styleName] || {};
    this.scene.traverse((o) => {
      if (o.material?.name === 'window') o.material.emissiveIntensity = st.windows ?? 0.6;
    });
  }

  applySky(name) {
    if (this.L) this.L.skyName = name;
    const style = STYLES[this.styleName];
    const st = style?.skies?.[name] || (style?.sky && name !== 'sea' && name !== 'snow' ? style.sky : null);
    this.water.material.color.set(st?.water ?? 0x1e6fb8);
    const s = st ? { ...SKIES[name], ...st } : SKIES[name];
    // post-processing grade + bloom
    const gr = style?.grade || { saturation: 1.12, vignette: 0.28, tint: [1, 1, 1], outline: 0, posterize: 0, paper: 0 };
    const u = this.grade.uniforms;
    u.saturation.value = gr.saturation;
    u.vignette.value = gr.vignette;
    u.tint.value.set(...gr.tint);
    u.outline.value = gr.outline;
    u.posterize.value = gr.posterize;
    u.paper.value = gr.paper;
    const bl = style?.bloom || { strength: 0.5, threshold: 0.9, radius: 0.45 };
    this.bloom.strength = bl.strength;
    this.bloom.threshold = bl.threshold;
    this.bloom.radius = bl.radius;
    this.skyUniforms.stars.value = s.stars || 0;
    this.skyUniforms.sunTint.value.set(st ? (st.sunColor ?? 0xffd99a) : 0xffd99a);
    this.sun.color.set(st?.sunColor ?? 0xfff2dd);
    this.hemi.color.set(st?.hemiSky ?? 0xcfe2ff);
    this.hemi.groundColor.set(st?.hemiGround ?? 0x8a7055);
    if (st?.sunDir) this.sunOffset = new THREE.Vector3(...st.sunDir).normalize().multiplyScalar(60);
    else this.sunOffset = null;
    this.skyUniforms.top.value.set(s.top);
    this.skyUniforms.mid.value.set(s.mid);
    this.skyUniforms.bottom.value.set(s.bottom);
    this.scene.fog.color.set(s.fog);
    this.scene.fog.near = 60;
    this.scene.fog.far = 220;
    this.skyUniforms.sunDir.value.set(...(st?.sunDir || [-0.4, 0.5, 0.7])).normalize();
    if (st) { this.scene.fog.near = st.fogNear; this.scene.fog.far = st.fogFar; }
    this.sun.intensity = s.sun;
    this.hemi.intensity = s.hemi * 0.8;
    this.scene.environmentIntensity = s.env ?? 0.45;
    this.renderer.toneMappingExposure = s.exposure ?? 1;
  }

  addItem(kind, p, { factIndex = null, carry = false, hidden = false, height = 1.1, colorIndex = 0 } = {}) {
    let mesh;
    if (kind === 'star') mesh = buildStar();
    else if (kind === 'camera') mesh = buildCamera();
    else mesh = buildBook(colorIndex);
    const glow = buildGlow(kind === 'camera' ? 0x93c5fd : 0xffd54a, kind === 'star' ? 2.6 : 2);
    mesh.position.set(p.x, p.y + height, p.z);
    glow.position.copy(mesh.position);
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.3, 10, 8, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffd54a, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    );
    beam.position.set(p.x, p.y + 5.5, p.z);
    this.add(mesh, glow, beam);
    const item = { kind, mesh, glow, beam, base: p.y + height, factIndex, carry, alive: true, hidden, phase: Math.random() * 6 };
    this.setItemVisible(item, !hidden);
    this.L.items.push(item);
    return item;
  }

  setItemVisible(item, v) {
    item.hidden = !v;
    item.mesh.visible = item.glow.visible = item.beam.visible = v;
  }

  addCrate(x, y, z, mass = 25, friction = 0.45, volume = null) {
    const half = 0.55;
    const body = this.addBody(this.boxShape(half, half, half), x, y, z, this.Jolt.EMotionType_Dynamic, MOVING, { friction, restitution: 0.05, mass });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(half * 2, half * 2, half * 2), volume === null ? this.crateMaterial() : this.volumeCrateMaterial(volume));
    mesh.castShadow = mesh.receiveShadow = true;
    this.add(mesh);
    const crate = { body, mesh, done: false, volume, cooldown: 0 };
    this.L.crates.push(crate);
    return crate;
  }

  crateMaterial() {
    if (!this._crateMat) {
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      const g = c.getContext('2d');
      g.fillStyle = '#c08a4e'; g.fillRect(0, 0, 128, 128);
      g.strokeStyle = '#7c4a1f'; g.lineWidth = 12; g.strokeRect(6, 6, 116, 116);
      g.lineWidth = 8; g.beginPath(); g.moveTo(12, 12); g.lineTo(116, 116); g.stroke();
      g.fillStyle = '#3b2412'; g.font = 'bold 34px sans-serif'; g.textAlign = 'center'; g.fillText('📚', 64, 80);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      this._crateMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 });
    }
    return this._crateMat;
  }

  /** Crate stencilled with a volume letter (Likkutei Sichos א..ד) – owned by the level. */
  volumeCrateMaterial(v) {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#c08a4e'; g.fillRect(0, 0, 256, 256);
    g.strokeStyle = '#7c4a1f'; g.lineWidth = 22; g.strokeRect(11, 11, 234, 234);
    g.fillStyle = ['#b91c1c', '#1d4ed8', '#047857', '#7c2d12'][v % 4];
    g.beginPath(); g.arc(128, 118, 74, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff7e6'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = 'bold 120px serif'; g.fillText(HEB_LETTERS[v], 128, 122);
    g.fillStyle = '#3b2412'; g.font = 'bold 30px sans-serif'; g.direction = 'rtl';
    g.fillText(this.L?.lang === 'en' ? `Vol. ${v + 1}` : 'לקוטי שיחות', 128, 220);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 });
  }

  plankTexture() {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 512;
    const g = c.getContext('2d');
    for (let i = 0; i < 8; i++) {
      g.fillStyle = `hsl(30, 45%, ${38 + (i % 3) * 5}%)`;
      g.fillRect(i * 32, 0, 32, 512);
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.fillRect(i * 32, 0, 2, 512);
      g.fillRect(i * 32, (i * 97) % 512, 32, 2);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  addZone(x, y, z, hx, hz, kind, color = 0xffd54a) {
    const geo = new THREE.PlaneGeometry(hx * 2, hz * 2);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, depthWrite: false });
    const m = new THREE.Mesh(geo, mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y + 0.03, z);
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color }));
    edge.rotation.x = -Math.PI / 2;
    edge.position.set(x, y + 0.05, z);
    this.add(m, edge);
    const zone = { x, y, z, hx, hz, kind, mesh: m };
    this.L.zones.push(zone);
    return zone;
  }

  addNpc(p, { speed = 1.6, look = 'villager', role = 'wander' } = {}) {
    const agent = this.L.crowd.addAgent(p, { radius: 0.45, height: 1.7, maxAcceleration: 8, maxSpeed: speed, collisionQueryRange: 2.5, separationWeight: 2 });
    const c = this.makeCharacter(look, {
      height: role === 'dancer' ? 1.75 : 1.65, crowd: true, dancer: role === 'dancer',
      speedRef: role === 'dancer' ? { walk: 2.4, sprint: 3.2 } : { walk: 2.4, sprint: 5 },
    });
    c.group.position.set(p.x, p.y, p.z);
    this.add(c.group);
    const npc = { agent, c, role, phase: Math.random() * 6, target: null, retarget: 0 };
    this.L.npcs.push(npc);
    return npc;
  }

  /** Every character goes through here: a realistic person when realPeople is on, else cartoon. */
  makeCharacter(look, { height, crowd = false, dancer = false, speedRef = null } = {}) {
    if (this.realPeople && peopleReady()) return new RealCharacter(look, { crowd, dancer, speedRef });
    return new Character(look, height ? { height } : undefined);
  }

  /** A character standing near the spawn point who explains the chapter in speech bubbles. */
  addQuestGiver() {
    const L = this.L;
    const d = DIALOGUE[L.id];
    if (!d) return;
    const look = { lubavitch: 'villager', otwock: 'conductor', ship: 'captain', 770: 'librarian', celebration: 'chassid' }[L.id];
    const s = L.spawn;
    // stand ~3 m in front of the hero, facing them
    const fwd = L.camYaw === 0 ? -1 : 1;
    let p = { x: s.x + 1.5, y: s.y, z: s.z + 3 * fwd };
    if (L.query && !L.ship) {
      const r = L.query.findClosestPoint(p, { halfExtents: { x: 3, y: 4, z: 3 } });
      if (r.success) p = r.point;
    }
    const c = this.makeCharacter(look);
    c.group.position.set(p.x, p.y, p.z);
    c.group.rotation.y = Math.atan2(s.x - p.x, s.z - p.z);
    this.add(c.group);
    L.giver = { c, line: -1, nextAt: 0, done: false, talking: false };
    // a floating "!" marker
    const bang = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 1.5 }));
    bang.position.y = 2.3;
    c.group.add(bang);
    L.giver.bang = bang;
  }

  /** The UI calls this when a spoken line's length is known, so the next bubble waits for it. */
  holdSpeech(seconds) {
    const g = this.L?.giver;
    if (g) {
      g.nextAt = Math.max(g.nextAt, performance.now() / 1000 + seconds + 0.5);
      g.talkUntil = performance.now() / 1000 + seconds;
    }
  }

  updateQuestGiver(dt) {
    const L = this.L;
    const g = L?.giver;
    if (!g) return;
    g.c.update(dt);
    g.bang.rotation.y += dt * 2;
    g.bang.position.y = 2.3 + Math.sin(this.time * 3) * 0.1;
    const P = this.hero.group.position;
    const near = Math.hypot(P.x - g.c.group.position.x, P.z - g.c.group.position.z) < 4.5;
    const lines = DIALOGUE[L.id].lines;
    const speaking = near && g.line >= 0 && !g.done;
    if (near) {
      // turn to face the hero (smoothly), and nod a little while speaking
      const G = g.c.group;
      const want = Math.atan2(P.x - G.position.x, P.z - G.position.z);
      let d = want - G.rotation.y;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      G.rotation.y += d * Math.min(1, dt * 5);
      if (speaking && g.c.head) g.c.head.rotateX(Math.sin(this.time * 7.5) * 0.05 + Math.sin(this.time * 2.3) * 0.03);
    }
    // the camera frames whoever is talking, until the player moves
    this.talkCam = speaking && !g.camReleased ? g : null;
    // the mouth moves while the line is being spoken (its audio length, or a reading time)
    g.c.talking = speaking && performance.now() / 1000 < (g.talkUntil || 0);
    if (!g.done && near && this.state === 'playing') {
      const wall = performance.now() / 1000;
      if (g.line < 0 || wall >= g.nextAt) {
        g.line += 1;
        if (g.line >= lines.length) {
          g.done = true;
          g.bang.visible = false;
          this.onEvent({ type: 'say', text: null });
        } else {
          g.nextAt = wall + 3.6;
          g.camReleased = false; // each new line brings the speaker back into view
          g.talkUntil = wall + 2.6; // replaced by the real audio length when it is known (holdSpeech)
          g.c.play(g.line === 0 ? 'emote-yes' : 'interact-right', 0.2, { once: true });
          this.onEvent({ type: 'say', name: DIALOGUE[L.id].name, text: lines[g.line], chapter: L.id, line: g.line });
          this.sfx.tone({ freq: 520 + g.line * 60, to: 600 + g.line * 60, dur: 0.07, type: 'triangle', gain: 0.05 });
        }
      }
    } else if (!near && g.line >= 0 && !g.done && g.talking !== near) {
      this.onEvent({ type: 'say', text: null });
    }
    if (g.c.current && !g.c.current.isRunning()) g.c.play('idle', 0.3);
    g.talking = near;
    // project the speech bubble anchor to the screen
    // just above the speaker's head (real people ~1.7 m; the cartoon ones a bit taller with hats)
    const head = g.c.group.position.clone().add(new THREE.Vector3(0, (g.c.height || 2.1) + 0.3, 0)).project(this.camera);
    this.bubbleAnchor = head.z < 1 ? { x: (head.x + 1) / 2, y: (1 - head.y) / 2 } : null;
  }

  /** Place a CC0 prop; colliders follow its bounding box (trees: trunk only). */
  placeProp(name, x, y, z, { height = null, scale = null, rotY = 0, collide = true, trunk = false, nav = true, occlude = false, shrink = 0.85 } = {}) {
    const g = prop(name, { height, scale, rotY });
    g.position.set(x, y, z);
    const sz = g.userData.size;
    if (!collide) {
      this.add(g);
      return g;
    }
    const hx = trunk ? 0.35 : (sz.x / 2) * shrink;
    const hz = trunk ? 0.35 : (sz.z / 2) * shrink;
    this.staticBox(x, y + sz.y / 2, z, hx, sz.y / 2, hz, { rotY, mesh: g, nav, occlude });
    return g;
  }

  scatterProps(count, names, range, avoid = [], { minH = 1, maxH = 2, collide = false, trunk = false, spacing = 4, keepOut = 9 } = {}) {
    const L = this.L;
    let n = 0;
    for (let tries = 0; tries < count * 30 && n < count; tries++) {
      const x = rand(-range, range), z = rand(-range, range);
      if (Math.hypot(x, z) < keepOut) continue;
      if (avoid.some((o) => Math.hypot(o.x - x, o.z - z) < spacing)) continue;
      const y = L.heightAt(x, z) - 0.05;
      this.placeProp(names[Math.floor(Math.random() * names.length)], x, y, z, { height: rand(minH, maxH), rotY: rand(0, Math.PI * 2), collide, trunk });
      avoid.push({ x, z });
      n++;
    }
  }

  // ---------------------------------------------------------------- 1: Lubavitch
  async buildLubavitch() {
    const L = this.L;
    this.applySky('day');
    const terrain = await buildTerrain(Math.floor(Math.random() * 1e5), { size: 110, amp: 3.2, freq: 0.025, flatRadius: 12, flatAt: { x: 0, z: 0, y: 1.2 } });
    L.heightAt = terrain.heightAt;
    L.terrainStats = terrain.stats;
    this.add(terrain.mesh);
    this.meshCollider(terrain.soup, terrain.triCount);
    this.walls(52);
    // houses in a loose ring = the town
    const placed = [];
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2 + rand(-0.15, 0.15);
      const d = rand(16, 30);
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      const y = terrain.heightAt(x, z);
      const w = rand(4, 6), dd = rand(4, 5.5), h = rand(2.6, 3.4);
      const house = buildHouse({ w, d: dd, h, wall: [0xd6b98c, 0xc9a77c, 0xe0c9a6, 0xb89b72][i % 4], roof: [0x8b3a2b, 0x5b6b3a, 0x6b4f3a][i % 3] });
      house.position.set(x, y - 0.3, z);
      house.rotation.y = -a - Math.PI / 2;
      this.staticBox(x, y + h / 2 - 0.3, z, w / 2, h / 2 + 0.3, dd / 2, { rotY: house.rotation.y, mesh: house });
      placed.push({ x, z });
    }
    // climbing towers made of crates, with a book waiting on top (one has a lift)
    L.highBooks = [];
    L.lifts = [];
    const towerSpots = [];
    for (let tries = 0; tries < 300 && towerSpots.length < 3; tries++) {
      const a = rand(0, Math.PI * 2), d = rand(13, 30);
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      if ([...placed, ...towerSpots].some((o) => Math.hypot(o.x - x, o.z - z) < 10)) continue;
      towerSpots.push({ x, z });
    }
    towerSpots.forEach((t, i) => this.buildCrateTower(t.x, t.z, i, i === 2));
    placed.push(...towerSpots);
    this.scatterProps(34, ['tree_oak', 'tree_fat', 'tree_autumn', 'tree_oak'], 48, placed, { minH: 4.5, maxH: 6.5, collide: true, trunk: true, spacing: 7 });
    this.scatterProps(40, ['bush', 'bush_large', 'flower_red', 'rock_small'], 46, placed.slice(), { minH: 0.5, maxH: 1.3, spacing: 2.5, keepOut: 6 });
    this.scatterProps(8, ['log', 'stump', 'rock_large', 'barrel'], 40, placed.slice(), { minH: 0.6, maxH: 1.4, collide: true, spacing: 6 });
    this.buildNav();
    L.spawn = this.navPoint(0, 0);
    const books = [];
    L.towerFacts = [];
    L.highBooks.forEach((p, i) => {
      books.push(p);
      const it = this.addItem('book', p, { factIndex: i * 2 + 1, colorIndex: i * 2 + 1, height: 1.0 });
      it.bonus = this.bonusTowers;
      L.towerFacts.push(i * 2 + 1);
    });
    // the hook: a glowing book 5 m in front of the hero, so the first reward comes in seconds
    const first = this.navPoint(L.spawn.x - 1.6, L.spawn.z + 5);
    books.push(first);
    this.addItem('book', first, { factIndex: 0, colorIndex: 0 });
    for (let i = 1; books.length < 6 && i < 8; i++) {
      const p = this.pickPoint({ minFromSpawn: 8, avoid: books, spacing: 10, maxR: 44 });
      if (!p) continue;
      books.push(p);
      this.addItem('book', p, { factIndex: [0, 2, 4][i] ?? i, colorIndex: i * 2 });
    }
    for (let i = 0; i < 7; i++) {
      const p = this.pickPoint({ minFromSpawn: 4, spacing: 0, maxR: 40 });
      if (p) this.addNpc(p, { look: ['villager', 'villagerW', 'villagerW2'][i % 3] });
    }
    if (this.bonusTowers) {
      // required: the ground books; optional: the tower books (a second finish after "keep climbing")
      L.bonusMode = true;
      L.objectives = [
        { key: 'books', have: 0, need: books.length - L.highBooks.length },
        { key: 'bonus', have: 0, need: L.highBooks.length },
      ];
      L.isDone = () => {
        const [main, bonus] = L.objectives;
        return L.bonusPhase ? bonus.have >= bonus.need : main.have >= main.need;
      };
    } else {
      L.objectives = [{ key: 'books', have: 0, need: books.length }];
      L.isDone = () => L.objectives[0].have >= L.objectives[0].need;
    }
  }

  /** A column of stacked crates from the ground (y0) up to the absolute height topY. */
  crateColumn(x, y0, z, half, topY) {
    const base = y0 - 0.4; // sunk a little into the ground
    const h = topY - base;
    const g = new THREE.Group();
    const layers = Math.max(1, Math.round(h / 0.9));
    const lh = h / layers;
    for (let j = 0; j < layers; j++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(half * 2, lh, half * 2), this.crateMaterial());
      m.position.set(0, j * lh + lh / 2, 0);
      m.rotation.y = (j % 2) * 0.12 - 0.06;
      m.castShadow = m.receiveShadow = true;
      g.add(m);
    }
    g.position.set(x, base, z);
    this.staticBox(x, base + h / 2, z, half, h / 2, half, { mesh: g });
  }

  buildCrateTower(x, z, idx, withLift) {
    const L = this.L;
    const y0 = L.heightAt(x, z);
    const top = 4.4; // tower platform height above its base
    this.crateColumn(x, y0, z, 1.3, y0 + top);
    if (!withLift) {
      // spiral of stepping columns rising evenly from the tower's base height
      for (let k = 0; k < 5; k++) {
        const a = k * 0.95 + idx * 2;
        const cx = x + Math.cos(a) * 2.7, cz = z + Math.sin(a) * 2.7;
        const stepTop = y0 + 0.8 * (k + 1);
        this.crateColumn(cx, Math.min(L.heightAt(cx, cz), stepTop - 0.5), cz, 0.9, stepTop);
        (L.towerSteps ||= []).push({ tower: idx, k, x: cx, y: stepTop, z: cz });
      }
    } else {
      // a wooden lift that rises to the top and comes back down
      const J = this.Jolt;
      const lx = x + 3.1, lz = z;
      const ly = L.heightAt(lx, lz);
      const body = this.addBody(this.boxShape(0.7, 0.12, 0.7), lx, ly + 0.15, lz, J.EMotionType_Kinematic, MOVING, { friction: 1 });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.24, 1.4), new THREE.MeshStandardMaterial({ map: this.plankTexture(), roughness: 0.9 }));
      mesh.castShadow = mesh.receiveShadow = true;
      const postMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 1 });
      for (const dz of [-0.9, 0.9]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, top + 1.6, 0.18), postMat);
        post.position.set(lx, ly + (top + 1.6) / 2, lz + dz);
        post.castShadow = true;
        this.add(post);
      }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 2.0), postMat);
      beam.position.set(lx, ly + top + 1.6, lz);
      this.add(mesh, beam);
      L.lifts.push({ body, mesh, x: lx, z: lz, y0: ly + 0.15, y1: y0 + top - 0.1, t: 0 });
    }
    L.highBooks.push({ x, y: y0 + top, z });
  }

  // ---------------------------------------------------------------- celebration: rhythm dance
  startRhythm() {
    const L = this.L;
    L.phase = 'rhythm';
    this.v3.Set(0, 0, 0);
    this.bi.SetLinearVelocity(this.player.GetID(), this.v3);
    this.teleportPlayer({ x: L.danceCenter.x, y: 0, z: L.danceCenter.z });
    L.zoneDance.mesh.visible = false;
    L.rhythm = { round: 0, points: 0, maxPoints: 0, notes: [], judge: null, judgeAt: 0, hop: 0, roundDone: false };
    L.objectives = [{ key: 'days', have: 0, need: 7 }];
    this.music.play('celebration');
    this.startRhythmRound();
  }

  startRhythmRound() {
    const L = this.L;
    const R = L.rhythm;
    const patterns = [
      [0, 2, 4, 6, 8, 10, 12, 14],
      [0, 2, 4, 6, 8, 10, 12, 14],
      [0, 2, 4, 5, 6, 8, 10, 12, 13, 14],
      [0, 2, 3, 4, 6, 8, 10, 11, 12, 14],
      [0, 1, 2, 4, 6, 7, 8, 10, 12, 13, 14],
      [0, 2, 4, 5, 6, 8, 9, 10, 12, 13, 14, 15],
      [0, 1, 2, 4, 5, 6, 8, 9, 10, 12, 13, 14, 15],
    ];
    const beat = this.music.beatDur();
    // lead-in before the first note: long the first time (how-to + 3-2-1), short between rounds
    const start = this.music.nextBar(R.round === 0 ? 5 : 5.5); // between rounds: time to read the day's fact
    R.notes = patterns[Math.min(R.round, 6)].map((b) => ({ t: start + b * beat, result: null }));
    R.maxPoints += R.notes.length * 2;
    R.roundDone = false;
    R.start = start;
    R.end = start + 16 * beat + 0.4;
    if (this.state !== 'rhythm') this.setState('rhythm');
  }

  /**
   * Register a tap. `eventTimeStamp` (DOM event.timeStamp) lets us judge the tap by when the
   * finger actually touched the screen, even if a slow frame delayed this handler.
   */
  rhythmHit(eventTimeStamp = null) {
    const L = this.L;
    const R = L?.rhythm;
    if (!R || this.state !== 'rhythm') return;
    const delay = eventTimeStamp ? Math.max(0, Math.min(0.5, (performance.now() - eventTimeStamp) / 1000)) : 0;
    const now = this.music.now() - this.rhythmLatency() - delay;
    let best = null;
    for (const n of R.notes) {
      if (n.result) continue;
      const err = Math.abs(n.t - now);
      if (!best || err < Math.abs(best.t - now)) best = n;
    }
    if (!best) return;
    const err = Math.abs(best.t - now);
    if (err > 0.38) return; // too far from any note: ignore the tap
    best.result = err < 0.12 ? 'perfect' : err < 0.24 ? 'good' : 'miss';
    R.judge = best.result;
    R.judgeAt = now;
    if (best.result !== 'miss') {
      R.points += best.result === 'perfect' ? 2 : 1;
      R.hop = 0.35;
      const P = this.hero.group.position;
      this.particles.emit({ x: P.x, y: P.y + 1.5, z: P.z, count: best.result === 'perfect' ? 40 : 18, speed: 5, color: best.result === 'perfect' ? 0xfde047 : 0xf472b6, size: 0.4, life: 0.8, gravity: 4 });
      this.sfx.tone({ freq: best.result === 'perfect' ? 1046 : 784, dur: 0.08, type: 'triangle', gain: 0.06 });
    }
  }

  /** Output latency: the sound of a note reaches the ears a little after its scheduled time. */
  rhythmLatency() {
    const ctx = this.sfx.ctx;
    return ctx ? (ctx.outputLatency || ctx.baseLatency || 0) : 0;
  }

  updateRhythm(dt) {
    const L = this.L;
    const R = L.rhythm;
    const now = this.music.now() - this.rhythmLatency();
    for (const n of R.notes) {
      // generous: a tap that arrives late (slow frame) can still claim the note
      if (!n.result && now - n.t > 0.9) {
        n.result = 'miss';
        R.judge = 'miss';
        R.judgeAt = now;
      }
    }
    // the hero dances in the middle of the circle
    R.hop = Math.max(0, R.hop - dt);
    const H = this.hero.group;
    H.position.set(L.danceCenter.x, Math.sin((R.hop / 0.35) * Math.PI) * 0.6, L.danceCenter.z);
    H.rotation.y += dt * 1.5;
    this.hero.play(R.hop > 0 ? 'jump' : 'emote-yes', 0.1);
    this.updateNpcs(dt);
    this.celebrate(dt);
    // camera circles the dance
    const a = this.time * 0.25;
    this.camera.position.set(L.danceCenter.x + Math.sin(a) * 10, 6, L.danceCenter.z + Math.cos(a) * 10);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(L.danceCenter.x, 1.2, L.danceCenter.z);
    if (!R.roundDone && now > R.end) {
      R.roundDone = true;
      R.last = { hits: R.notes.filter((n) => n.result === 'perfect' || n.result === 'good').length, total: R.notes.length };
      R.round += 1;
      L.objectives[0].have = R.round;
      this.sfx.win();
      if (R.round >= 7) {
        this.complete();
        return;
      }
      // one fact per day of celebration, as a banner: the dance keeps going (a pop-up card
      // after every round stopped the music and confused players)
      R.fact = R.round - 1;
      this.showFact(R.fact, { inline: true });
      this.startRhythmRound();
    }
    this.emitHud();
  }

  getRhythmView() {
    const R = this.L?.rhythm;
    if (!R) return null;
    return { now: this.music.now() - this.rhythmLatency(), notes: R.notes, round: R.round, judge: R.judge, judgeAt: R.judgeAt, beat: this.music.beatDur(), start: R.start, last: R.last, fact: R.round > 0 ? R.fact : null };
  }

  // ---------------------------------------------------------------- ship: steering stage
  startSteer() {
    const L = this.L;
    L.phase = 'steer';
    L.voyage = 0;
    L.steer = 0;
    L.steerV = 0;
    L.hits = 0;
    L.bergs = [];
    L.spawnT = 1.5;
    L.shake = 0;
    this.teleportPlayer({ x: 0, y: 0, z: -10.5 });
    this.heroYaw = 0;
    L.objectives = [{ key: 'voyage', have: 0, need: 100 }, { key: 'hits', have: 0, need: 0 }];
    this.setGravity(0, -20, 0);
    this.scene.fog.near = 140;
    this.scene.fog.far = 360;
    this.skyUniforms.sunDir.value.set(-0.3, this.styleName === 'gold' ? 0.14 : 0.45, -0.85).normalize(); // sun behind the ship: no glare ahead
    this.onEvent({ type: 'toast', key: 'takeHelm' });
    this.sfx.tone({ freq: 330, to: 660, dur: 0.4, type: 'triangle', gain: 0.1 });
    this.emitHud(true);
  }

  updateSteer(dt, ix) {
    const L = this.L;
    const VOYAGE_SECONDS = 45;
    const SPEED = 16;
    // steering: the ship slides sideways, the sea and the icebergs stream past
    L.steerV += (ix * 9 - L.steerV) * Math.min(1, dt * 3);
    L.steer = THREE.MathUtils.clamp(L.steer + L.steerV * dt, -14, 14);
    L.voyage = Math.min(1, L.voyage + dt / VOYAGE_SECONDS);
    L.objectives[0].have = Math.round(L.voyage * 100);
    L.spawnT -= dt;
    if (L.spawnT <= 0 && L.voyage < 0.94) {
      L.spawnT = Math.max(0.9, 2.2 - L.voyage * 1.3);
      const r = rand(3.5, 5.5);
      const mesh = new THREE.Mesh(
        new THREE.IcosahedronGeometry(r, 1),
        new THREE.MeshStandardMaterial({ color: 0xbfe0ff, emissive: 0x3b82f6, emissiveIntensity: 0.25, roughness: 0.3, flatShading: true }),
      );
      mesh.scale.set(1, rand(0.9, 1.5), 1);
      mesh.castShadow = true;
      this.add(mesh);
      // aim some icebergs at the ship so steering matters
      const rel = Math.random() < 0.55 ? L.steer + rand(-4, 4) : rand(-20, 20);
      L.bergs.push({ mesh, rel, z: 110, r, hit: false, phase: Math.random() * 6 });
    }
    for (const b of L.bergs) {
      b.z -= SPEED * dt;
      b.mesh.position.set(b.rel - L.steer, -2.2 + Math.sin(this.time + b.phase) * 0.3, b.z);
      b.mesh.rotation.y += dt * 0.1;
      if (!b.hit && b.z < 16 && b.z > -18 && Math.abs(b.rel - L.steer) < 6.5 + b.r * 0.6) {
        b.hit = true;
        L.hits += 1;
        L.objectives[1].have = L.hits;
        L.shake = 0.6;
        this.sfx.hit();
        this.particles.emit({ x: b.rel - L.steer, y: 0, z: Math.min(14, b.z), count: 60, speed: 6, up: 4, color: 0xe0f2fe, size: 0.5, life: 1, gravity: 10 });
        this.onEvent({ type: 'toast', key: 'iceberg' });
      }
      b.mesh.visible = b.z > -40;
    }
    // foam rushing past the hull
    for (let i = 0; i < 3; i++) {
      const side = Math.random() < 0.5 ? -7.4 : 7.4;
      this.particles.emit({ x: side, y: -1.9, z: rand(-16, 16), count: 1, speed: 0.5, up: 0.6, color: 0xffffff, size: 0.55, life: 0.8, gravity: 1, drag: 0.5 });
    }
    // keep physics ticking (the hero stands at the helm)
    this.v3.Set(0, -1, 0);
    this.bi.SetLinearVelocity(this.player.GetID(), this.v3);
    this.jolt.Step(dt, 1);
    const np = this.player.GetPosition();
    this.hero.group.position.set(np.GetX(), np.GetY() - R, np.GetZ());
    this.hero.group.rotation.y = 0;
    this.hero.play('holding-both', 0.3);
    // camera: high behind the stern, banking with the turn
    L.shake = Math.max(0, L.shake - dt);
    const sh = L.shake * 0.6;
    this.camera.position.set(8 + rand(-sh, sh) - L.steerV * 0.3, 17 + rand(-sh, sh), -30);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(-2, -2, 40);
    this.camera.rotateZ(-L.steerV * 0.012);
    this.sun.position.set(-20, 45, -40);
    this.sun.target.position.set(0, 0, 0);
    this.water.position.y = -2.2 + Math.sin(this.time * 1.4) * 0.15;
    if (L.isDone()) this.complete();
    this.emitHud();
  }

  updateLifts(dt) {
    for (const lf of this.L.lifts || []) {
      lf.t += dt;
      const ph = (lf.t / 9) % 1; // 9 s cycle: wait, rise, wait, descend
      let k;
      if (ph < 0.2) k = 0;
      else if (ph < 0.5) k = (ph - 0.2) / 0.3;
      else if (ph < 0.7) k = 1;
      else k = 1 - (ph - 0.7) / 0.3;
      k = k * k * (3 - 2 * k);
      const y = lf.y0 + (lf.y1 - lf.y0) * k;
      this.rv3.Set(lf.x, y, lf.z);
      this.bi.MoveKinematic(lf.body.GetID(), this.rv3, this.quat, dt);
      lf.mesh.position.set(lf.x, y, lf.z);
    }
  }

  // ---------------------------------------------------------------- 2: Riga & Otwock
  async buildOtwock() {
    const L = this.L;
    this.applySky('snow');
    const terrain = await buildTerrain(Math.floor(Math.random() * 1e5), { size: 100, amp: 2.2, freq: 0.03, flatRadius: 26, flatAt: { x: 0, z: 4, y: 0.8 }, palette: 'snow' });
    L.heightAt = terrain.heightAt;
    this.add(terrain.mesh);
    this.meshCollider(terrain.soup, terrain.triCount);
    this.walls(47);
    // the library house
    const lib = buildHouse({ w: 8, d: 6, h: 3.6, wall: 0xe7d3b0, roof: 0x7f1d1d });
    lib.position.set(-9, 0.8 - 0.2, -10);
    this.staticBox(-9, 0.8 + 1.6, -10, 4, 1.9, 3, { mesh: lib });
    // the train (open wagon faces the town)
    const train = buildTrain();
    train.position.set(6, 0.8, 16);
    train.rotation.y = Math.PI;
    this.add(train);
    this.staticBox(11, 2.4, 16, 3.6, 1.6, 1.2, { nav: true }); // engine + cab
    this.staticBox(4.5, 1.9, 17.4, 3.1, 0.6, 0.12, { nav: true }); // wagon back wall
    this.staticBox(4.5, 1.15, 16, 3.1, 0.4, 1.5, { nav: true }); // wagon body
    // rails
    const railMat = new THREE.MeshStandardMaterial({ color: 0x57534e, metalness: 0.6, roughness: 0.4 });
    for (const z of [15.2, 16.8]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(60, 0.12, 0.12), railMat);
      rail.position.set(0, 0.86, z);
      this.add(rail);
    }
    const zone = this.addZone(4.5, 0.8, 13.2, 3, 1.4, 'wagon');
    L.wagonSlots = 0;
    this.scatterTrees(22, 'snow', 44, [{ x: -9, z: -10 }, { x: 6, z: 16 }, { x: 0, z: 0 }]);
    this.scatterProps(14, ['tree_pine', 'tree_pine_tall'], 44, [{ x: -9, z: -10 }, { x: 6, z: 16 }], { minH: 5, maxH: 7.5, collide: true, trunk: true, spacing: 6 });
    this.scatterProps(10, ['rock_small', 'log', 'barrels'], 40, [{ x: -9, z: -10 }, { x: 6, z: 16 }], { minH: 0.6, maxH: 1.2, spacing: 5 });
    this.buildNav();
    L.spawn = this.navPoint(0, 2);
    // four labelled crates scattered around town; the train takes them in volume order
    const crateSpots = [];
    const order = [2, 0, 3, 1]; // shuffled so the nearest crate is not always next
    for (let i = 0; i < 4; i++) {
      const p = this.pickPoint({ minFromSpawn: 6, avoid: [...crateSpots, { x: 4.5, z: 13 }], spacing: 9, maxR: 26 });
      const q = p || { x: -12 + i * 2.5, y: 1, z: -5 };
      crateSpots.push(q);
      this.addCrate(q.x, q.y + 1.2, q.z, 25, 0.45, order[i]);
    }
    L.nextVolume = 0;
    L.timeLimit = 240;
    L.warned = false;
    L.timeUp = false;
    const books = [];
    for (let i = 0; i < 5; i++) {
      const p = this.pickPoint({ minFromSpawn: 7, avoid: books, spacing: 9, maxR: 40 });
      if (!p) continue;
      books.push(p);
      this.addItem('book', p, { factIndex: i, colorIndex: i + 2 });
    }
    L.objectives = [
      { key: 'books', have: 0, need: books.length },
      { key: 'crates', have: 0, need: 4, next: HEB_LETTERS[0] },
    ];
    L.zoneCrates = zone;
    L.snow = true;
    L.isDone = () => L.objectives.every((o) => o.have >= o.need);
  }

  // ---------------------------------------------------------------- 3: the voyage
  async buildShip() {
    const L = this.L;
    this.applySky('sea');
    this.water.visible = true;
    this.water.position.y = -2.2;
    const hull = buildShipHull(34, 14);
    this.add(hull);
    L.occluders.push(hull);
    const planks = new THREE.Mesh(new THREE.PlaneGeometry(14, 28), new THREE.MeshStandardMaterial({ map: this.plankTexture(), roughness: 0.9 }));
    planks.rotation.x = -Math.PI / 2;
    planks.position.set(0, 0.01, -3);
    planks.receiveShadow = true;
    this.add(planks);
    this.staticBox(0, -0.5, -3, 7, 0.5, 14, { nav: false });
    // bow deck as a narrower box
    this.staticBox(0, -0.5, 13, 4, 0.5, 2.5, { nav: false });
    // bridge at the stern
    this.staticBox(0, 2, -14, 4, 2, 2.5, { nav: false });
    // railings with gaps
    const railMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc });
    const railSegs = [[-15, -8], [-4, 2], [6, 11]];
    for (const side of [-6.9, 6.9]) {
      for (const [z0, z1] of railSegs) {
        const hz = (z1 - z0) / 2;
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.7, hz * 2), railMat);
        m.position.set(side, 0.35, (z0 + z1) / 2);
        this.staticBox(side, 0.35, (z0 + z1) / 2, 0.08, 0.35, hz, { mesh: m, nav: false });
      }
    }
    // hatch into the hold
    const hatch = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.1, 4.4), new THREE.MeshStandardMaterial({ color: 0x0f172a }));
    hatch.position.set(0, 0.02, 0);
    this.add(hatch);
    L.zoneCrates = this.addZone(0, 0.05, 0, 2.1, 2.1, 'hatch', 0x4ade80);
    L.heightAt = () => 0;
    L.spawn = { x: 0, y: 0, z: 6 };
    L.camYaw = 0;
    L.cam = { dist: 13, pitch: 0.72 };
    const spots = [[-4, -10], [4, -10], [-5, -4], [5, -3], [-4, 4], [4, 5], [-2, 8], [2, 9], [0, -6], [-5, 1], [5, 1]];
    for (const [x, z] of spots) this.addCrate(x, 0.8, z, 20, 0.12);
    L.ship = true;
    L.saved = 0;
    L.lost = 0;
    L.factAt = [1, 3, 5];
    L.objectives = [{ key: 'saved', have: 0, need: spots.length }, { key: 'lost', have: 0, need: 0 }];
    L.crateTotal = spots.length;
    L.phase = 'crates';
    // after the crates are handled, the player takes the helm and steers to America
    L.isDone = () => L.phase === 'steer' && L.voyage >= 1;
  }

  // ---------------------------------------------------------------- 4: 770
  async build770() {
    const L = this.L;
    this.applySky('day');
    this.buildStreet();
    // the library inside 770 is a maze of bookshelves in its own area (x = 150)
    await this.buildLibraryMaze(150, 0);
    this.buildNav();
    L.spawn = this.navPoint(0, 22);
    L.camYaw = 0;
    L.phase = 'street';
    L.zoneDoor = this.addZone(0, 0, 4.7, 1.8, 0.9, 'door', 0x60a5fa);
    for (let i = 0; i < 9; i++) {
      const p = this.pickPoint({ minFromSpawn: 3, spacing: 0, maxR: 40 });
      if (p) this.addNpc(p, { look: ['passerby', 'passerbyW', 'chassid2'][i % 3], speed: rand(1.2, 1.9) });
    }
    L.objectives = [{ key: 'door', have: 0, need: 1 }];
    L.isDone = () => L.phase === 'maze' && L.objectives.find((o) => o.key === 'returned').have >= L.clues.length;
  }

  /** Bookshelf maze (recursive backtracker) with landmarks in the dead ends hiding the books. */
  async buildLibraryMaze(ox, oz) {
    const L = this.L;
    const C = 7, RW = 6, S = 4.5, H = 3.2, T = 0.5;
    const W = C * S, D = RW * S;
    const real = this.realLibrary;
    const kit = real ? await makeLibraryKit() : null;
    const makeLearner = real ? await loadPeople().then(() => createLearner).catch(() => null) : null;
    if (this.L !== L) return;
    const floor = real ? buildFloor(kit, W + 2, D + 2) : new THREE.Mesh(new THREE.BoxGeometry(W + 2, 0.4, D + 2), new THREE.MeshStandardMaterial({ map: this.plankTexture(), roughness: 0.9 }));
    if (!real) {
      floor.material.map.wrapS = floor.material.map.wrapT = THREE.RepeatWrapping;
      floor.material.map.repeat.set(4, 4);
    }
    floor.receiveShadow = true;
    floor.position.set(ox + W / 2, real ? 0.001 : -0.2, oz + D / 2);
    this.staticBox(ox + W / 2, -0.2, oz + D / 2, W / 2 + 1, 0.2, D / 2 + 1, { mesh: floor, nav: false, occlude: false });
    // carve the maze
    const hW = Array.from({ length: RW + 1 }, () => Array(C).fill(true)); // wall above row r, col c
    const vW = Array.from({ length: RW }, () => Array(C + 1).fill(true)); // wall left of col c, row r
    const seen = Array.from({ length: RW }, () => Array(C).fill(false));
    const stack = [[0, 0]];
    seen[0][0] = true;
    while (stack.length) {
      const [c, r] = stack[stack.length - 1];
      const nb = [[c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]].filter(([a, b]) => a >= 0 && b >= 0 && a < C && b < RW && !seen[b][a]);
      if (!nb.length) { stack.pop(); continue; }
      const [nc, nr] = nb[Math.floor(Math.random() * nb.length)];
      if (nc !== c) vW[r][Math.max(c, nc)] = false; else hW[Math.max(r, nr)][c] = false;
      seen[nr][nc] = true;
      stack.push([nc, nr]);
    }
    const mat = real ? null : this.shelfWallMaterial();
    const segs = [];
    const wall = (x, z, lx, lz) => {
      if (real) {
        segs.push({ x, z, lx, lz });
        this.staticBox(x, H / 2, z, lx / 2, H / 2, lz / 2, { nav: false, occlude: false });
        return;
      }
      const m = new THREE.Mesh(new THREE.BoxGeometry(lx, H, lz), mat);
      m.position.set(x, H / 2, z);
      m.castShadow = m.receiveShadow = true;
      this.staticBox(x, H / 2, z, lx / 2, H / 2, lz / 2, { mesh: m, nav: false, occlude: false });
    };
    for (let r = 0; r <= RW; r++) for (let c = 0; c < C; c++) if (hW[r][c]) wall(ox + c * S + S / 2, oz + r * S, S + T, T);
    for (let r = 0; r < RW; r++) for (let c = 0; c <= C; c++) if (vW[r][c]) wall(ox + c * S, oz + r * S + S / 2, T, S + T);
    if (real) this.add(...buildBookcases(kit, segs, H));
    const cc = (c, r) => ({ x: ox + c * S + S / 2, y: 0, z: oz + r * S + S / 2 });
    const open = (c, r) => [
      !vW[r][c + 1] && [1, 0], !vW[r][c] && [-1, 0], !hW[r + 1][c] && [0, 1], !hW[r][c] && [0, -1],
    ].filter(Boolean);
    // distances from the entrance cell
    const dist = Array.from({ length: RW }, () => Array(C).fill(-1));
    const q = [[0, 0]];
    dist[0][0] = 0;
    while (q.length) {
      const [c, r] = q.shift();
      for (const [dc, dr] of open(c, r)) {
        if (dist[r + dr][c + dc] < 0) { dist[r + dr][c + dc] = dist[r][c] + 1; q.push([c + dc, r + dr]); }
      }
    }
    const cells = [];
    for (let r = 0; r < RW; r++) for (let c = 0; c < C; c++) cells.push({ c, r, d: dist[r][c], dead: open(c, r).length === 1 });
    const far = cells.filter((k) => k.dead && k.d > 2).sort((a, b) => b.d - a.d);
    for (const k of cells.sort((a, b) => b.d - a.d)) if (far.length < 4 && !far.includes(k) && k.d > 2) far.push(k);
    const kinds = ['clock', 'armchair', 'globe', 'lamp'];
    L.clues = [];
    far.slice(0, 4).forEach((k, i) => {
      const p = cc(k.c, k.r);
      const [dc, dr] = open(k.c, k.r)[0] || [0, 1];
      // landmark against the closed back wall, book in the middle of the cell
      const lx = p.x - dc * 1.3, lz = p.z - dr * 1.3;
      this.addLandmark(kinds[i], lx, lz, Math.atan2(dc, dr));
      const item = this.addItem('book', p, { factIndex: [1, 3, 4, 5][i], carry: true, hidden: true, colorIndex: i });
      item.noArrow = true;
      item.clue = i;
      L.clues.push(kinds[i]);
    });
    // the hidden camera, a few cells in, on top of a shelf
    const camCell = cells.filter((k) => k.d >= 2 && k.d <= 4 && !far.slice(0, 4).includes(k))[0] || cells.find((k) => k.d === 1);
    const cp = cc(camCell.c, camCell.r);
    L.cameraItem = this.addItem('camera', cp, { height: 1.4 });
    if (real) this.addStudyTables(kit, makeLearner, cells, [...far.slice(0, 4), camCell], cc, open, S, T);
    // entrance: the library shelf the books go back to
    L.mazeStart = cc(0, 0);
    const shelf = buildBookshelf();
    shelf.position.set(L.mazeStart.x, 0, oz + T / 2 + 0.05);
    this.add(shelf);
    L.shelf = shelf;
    L.shelfBooks = 0;
    L.zoneShelf = this.addZone(L.mazeStart.x, 0, oz + 1.6, 1.8, 0.9, 'shelf', 0x60a5fa);
  }

  /** Realistic library: study tables with chassidim learning, in straight corridors near the entrance. */
  addStudyTables(kit, makeLearner, cells, taken, cc, open, S, T) {
    const L = this.L;
    L.learners = [];
    const straight = cells
      .filter((k) => k.d >= 1 && !taken.includes(k))
      .filter((k) => {
        const o = open(k.c, k.r);
        return o.length === 2 && o[0][0] === -o[1][0] && o[0][1] === -o[1][1];
      })
      .sort((a, b) => a.d - b.d);
    this.addReadingCorner(kit, straight[3], cc, open, S, T); // only in a corridor of its own
    straight.slice(0, 3).forEach((k, i) => {
      const p = cc(k.c, k.r);
      const alongX = open(k.c, k.r)[0][1] === 0;
      const rotY = alongX ? 0 : Math.PI / 2;
      const { group, seats } = buildStudyTable(kit, { lamp: true });
      // pushed towards one wall: chairs by the shelves, the corridor stays open on the other side
      const off = -(S - T) / 2 + 1.29;
      const lx = 0, lz = off;
      const c = Math.cos(rotY), s = Math.sin(rotY);
      const wx = p.x + lx * c + lz * s, wz = p.z - lx * s + lz * c;
      group.position.set(wx, 0, wz);
      group.rotation.y = rotY;
      this.add(group);
      // collision: table + chairs
      const bz = -0.3;
      this.staticBox(wx + bz * s, 0.5, wz + bz * c, 1.02, 0.5, 0.78, { rotY, occlude: false });
      if (makeLearner) {
        seats.forEach((st, j) => {
          const ln = makeLearner({ pose: (i + j) % 2 ? 'think' : 'read', phase: i * 1.7 + j * 2.3, speed: 2 + ((i + j) % 3) * 0.35, variant: i * 2 + j });
          ln.group.position.set(st.x, 0, st.z + 0.08);
          ln.group.userData.shared = true;
          group.add(ln.group);
          L.learners.push(ln);
        });
      }
    });
  }

  /** The Alter Rebbe's reading corner, against one wall of a straight corridor. */
  addReadingCorner(kit, k, cc, open, S, T) {
    const L = this.L;
    if (!k) return;
    const p = cc(k.c, k.r);
    const alongX = open(k.c, k.r)[0][1] === 0;
    const rotY = alongX ? 0 : Math.PI / 2;
    const { group, glow, readerSpot } = buildReadingCorner(kit, READING_CORNER[L.lang === 'en' ? 'en' : 'he'].title);
    const off = -(S - T) / 2 + 0.5;
    const c = Math.cos(rotY), s = Math.sin(rotY);
    const wx = p.x + off * s, wz = p.z + off * c;
    group.position.set(wx, 0, wz);
    group.rotation.y = rotY;
    this.add(group);
    this.staticBox(wx + 0.05 * s, 0.75, wz + 0.05 * c, 0.68, 0.75, 0.62, { rotY, occlude: false });
    const spot = readerSpot.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY).add(group.position);
    L.corner = { x: spot.x, z: spot.z, inside: false, glow, cell: k };
  }

  /** Reading corner: stepping up to the lectern opens the reading card (once per visit). */
  updateReadingCorner() {
    const L = this.L;
    const k = L?.corner;
    if (!k || L.phase !== 'maze') return;
    k.glow.material.opacity = 0.75 + Math.sin(this.time * 3) * 0.2;
    const P = this.hero.group.position;
    const d = Math.hypot(P.x - k.x, P.z - k.z);
    if (!k.inside && d < 1.3) {
      k.inside = true;
      this.setState('reading');
      this.onEvent({ type: 'corner' });
    } else if (k.inside && d > 2.6) k.inside = false;
  }

  addLandmark(kind, x, z, rotY) {
    const g = new THREE.Group();
    const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...extra });
    let half = [0.5, 0.5];
    if (kind === 'clock') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.5, 0.6), std(0x5b3417));
      body.position.y = 1.25;
      const face = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.05, 24), std(0xfff7e0));
      face.rotation.x = Math.PI / 2;
      face.position.set(0, 2.0, 0.31);
      const hand1 = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.26, 0.02), std(0x111111));
      hand1.position.set(0, 2.08, 0.34);
      const hand2 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.04, 0.02), std(0x111111));
      hand2.position.set(0.08, 2.0, 0.34);
      const pend = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8), std(0xd4af37, { metalness: 0.7, roughness: 0.3 }));
      pend.position.set(0, 0.9, 0.31);
      g.add(body, face, hand1, hand2, pend);
      half = [0.45, 0.3];
    } else if (kind === 'armchair') {
      const red = std(0xb91c1c);
      const seat = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.5, 1.1), red);
      seat.position.y = 0.45;
      const back = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.1, 0.3), red);
      back.position.set(0, 1.0, -0.45);
      for (const sx of [-0.62, 0.62]) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.75, 1.1), red);
        arm.position.set(sx, 0.6, 0);
        g.add(arm);
      }
      g.add(seat, back);
      half = [0.75, 0.6];
    } else if (kind === 'globe') {
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.3, 1.0, 12), std(0x7c4a1f));
      stand.position.y = 0.5;
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.55, 24, 16), std(0x2563eb, { roughness: 0.4 }));
      ball.position.y = 1.5;
      for (let i = 0; i < 5; i++) {
        const land = new THREE.Mesh(new THREE.SphereGeometry(0.2 + Math.random() * 0.12, 10, 8), std(0x16a34a));
        const a = i * 1.3, b = (i % 3) * 0.6 - 0.4;
        land.position.set(Math.cos(a) * Math.cos(b) * 0.42, 1.5 + Math.sin(b) * 0.42, Math.sin(a) * Math.cos(b) * 0.42);
        land.scale.set(1, 0.6, 1);
        g.add(land);
      }
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.03, 8, 32), std(0xd4af37, { metalness: 0.8, roughness: 0.3 }));
      ring.position.y = 1.5;
      g.add(stand, ball, ring);
      half = [0.4, 0.4];
    } else {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.12, 1.9, 10), std(0x1f2937, { metalness: 0.5 }));
      pole.position.y = 0.95;
      const shade = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.55, 20, 1, true), std(0xfde68a, { emissive: 0xfbbf24, emissiveIntensity: 1.6, side: THREE.DoubleSide }));
      shade.position.y = 2.05;
      const bulb = new THREE.PointLight(0xffd27a, 10, 7, 1.8);
      bulb.position.y = 1.85;
      g.add(pole, shade, bulb);
      half = [0.35, 0.35];
    }
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    this.staticBox(x, 0.8, z, half[0], 0.8, half[1], { rotY, mesh: g, nav: false, occlude: false });
  }

  /** Bookshelf wall texture: two rows of spines with gold bands. */
  shelfWallMaterial() {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#6b3f1d'; g.fillRect(0, 0, 512, 256);
    const colors = ['#4a1414', '#1c2742', '#16301f', '#3a2416', '#2b1b10', '#5b1a1a', '#1e3a5f'];
    for (const y0 of [12, 136]) {
      let x = 6;
      while (x < 500) {
        const w = 14 + Math.random() * 12, h = 96 + Math.random() * 18;
        g.fillStyle = colors[Math.floor(Math.random() * colors.length)];
        g.fillRect(x, y0 + (110 - h), w, h);
        g.fillStyle = '#d4af37';
        g.fillRect(x + 2, y0 + (110 - h) + 10, w - 4, 3);
        g.fillRect(x + 2, y0 + 100, w - 4, 3);
        x += w + 2;
      }
      g.fillStyle = '#4a2a12'; g.fillRect(0, y0 + 110, 512, 10);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 });
  }

  enterLibrary() {
    const L = this.L;
    L.phase = 'maze';
    this.fade();
    this.teleportPlayer({ x: L.mazeStart.x, y: 0, z: L.mazeStart.z + 0.5 });
    this.camYaw = Math.PI;
    this.camDist = 9.5;
    this.camPitch = 1.05;
    L.zoneDoor.mesh.visible = false;
    if (this.realLibrary) {
      this.applySky('library');
      this.bloom.threshold = 0.95; // only the lamps glow, not white shirts and pages
      this.bloom.strength = 0.5;
    }
    if (L.corner) setTimeout(() => { if (this.L === L && this.state === 'playing' && !L.corner.inside) this.onEvent({ type: 'toast', key: 'readingCorner' }); }, 6500);
    L.objectives = [
      { key: 'camera', have: 0, need: 1 },
      { key: 'returned', have: 0, need: L.clues.length, icons: L.clues, found: L.clues.map(() => false) },
    ];
    this.sfx.tone({ freq: 523, to: 784, dur: 0.3, type: 'triangle', gain: 0.1 });
    this.showFact(0);
  }

  buildStreet({ evening = false } = {}) {
    const L = this.L;
    this.flatGround(92, 0, evening ? 0x4b5563 : 0x7fb069);
    this.walls(46);
    const b = build770(L.lang);
    L.building = b;
    b.position.set(0, 0, -4);
    this.staticBox(0, 4.5, -4, 10, 4.5, 6, { mesh: b });
    // road + sidewalks
    const road = new THREE.Mesh(new THREE.PlaneGeometry(100, 8), new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.9 }));
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0.02, 16);
    road.receiveShadow = true;
    const walk = new THREE.Mesh(new THREE.PlaneGeometry(100, 9), new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.95 }));
    walk.rotation.x = -Math.PI / 2;
    walk.position.set(0, 0.015, 7.5);
    walk.receiveShadow = true;
    this.add(road, walk);
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    for (let x = -48; x < 48; x += 4) {
      const ln = new THREE.Mesh(new THREE.PlaneGeometry(2, 0.15), lineMat);
      ln.rotation.x = -Math.PI / 2;
      ln.position.set(x, 0.03, 16);
      this.add(ln);
    }
    // neighbouring brownstones
    for (const x of [-30, -19, 19, 30]) {
      const h = rand(8, 11);
      this.staticBox(x, h / 2, -3, 5, h / 2, 6, { color: [0x8d5a44, 0x9f6b53, 0x7c4a3a][Math.floor(Math.random() * 3)] });
      this.staticBox(x, h + 0.2, -3, 5.2, 0.2, 6.2, { color: 0x3f3f46, nav: false });
    }
    // across the street
    const blocks = ['building_a', 'building_b', 'building_c', 'building_d', 'building_f', 'building_g', 'building_h'];
    for (let i = 0, x = -38; x <= 38; i++, x += 12.5) {
      const name = blocks[i % blocks.length];
      this.placeProp(name, x, 0, 30, { scale: 9 / 0.94, rotY: Math.PI, occlude: true });
    }
    // parked cars
    const cars = ['sedan', 'taxi', 'van', 'suv', 'hatchback_sports', 'delivery_van', 'sedan'];
    for (let i = 0; i < 7; i++) {
      const x = -40 + i * 12 + rand(-2, 2);
      if (Math.abs(x) < 11) continue; // keep the front of 770 clear
      const z = i % 2 ? 13.2 : 18.8;
      this.placeProp(cars[i], x, 0, z, { scale: 4.2 / 2.55, rotY: i % 2 ? Math.PI / 2 : -Math.PI / 2 });
    }
    // trees + lamp posts on the sidewalk
    for (let x = -42; x <= 42; x += 10.5) {
      if (Math.abs(x) < 7) continue;
      this.placeProp(Math.abs(x) % 2 ? 'tree_oak' : 'tree_fat', x, 0, 10.5, { height: 6, trunk: true });
    }
    for (let x = -36; x <= 36; x += 14) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 4, 8), new THREE.MeshStandardMaterial({ color: 0x1f2937 }));
      pole.position.set(x + 5, 2, 11.8);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 8), new THREE.MeshStandardMaterial({ color: 0xfff7d6, emissive: 0xffd27a, emissiveIntensity: evening ? 3 : 0.4 }));
      lamp.position.set(x + 5, 4.1, 11.8);
      this.add(pole, lamp);
    }
    // a little park behind
    for (let i = 0; i < 14; i++) {
      const x = rand(-42, 42), z = rand(-40, -14);
      if (Math.abs(x) < 12 && z > -16) continue;
      this.placeProp(['tree_oak', 'tree_fat', 'tree_pine_tall', 'tree_autumn'][i % 4], x, 0, z, { height: rand(5, 7.5), rotY: rand(0, 6), trunk: true });
    }
  }

  // ---------------------------------------------------------------- 5: Didan Notzach
  async buildCelebration() {
    const L = this.L;
    this.applySky('evening');
    this.buildStreet({ evening: true });
    this.buildNav();
    L.spawn = this.navPoint(0, 22);
    L.camYaw = 0;
    // string lights across the front of 770
    const bulbColors = [0xfde047, 0xf472b6, 0x60a5fa, 0x4ade80, 0xfb923c];
    for (let i = 0; i < 40; i++) {
      const t = i / 39;
      const x = -12 + t * 24;
      const y = 8.6 - Math.sin(t * Math.PI) * 1.6;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), new THREE.MeshStandardMaterial({ color: bulbColors[i % 5], emissive: bulbColors[i % 5], emissiveIntensity: 3 }));
      bulb.position.set(x, y, 2.4);
      this.add(bulb);
    }
    // dancing circles in front of 770
    L.danceCenter = { x: 0, y: 0, z: 9 };
    for (let i = 0; i < 18; i++) {
      const ring = i < 10 ? 0 : 1;
      const p = this.L.query.findClosestPoint({ x: rand(-6, 6), y: 0, z: 9 + rand(-3, 3) }).point;
      const npc = this.addNpc(p, { role: 'dancer', speed: 2.4, look: ['chassid', 'chassid2', 'chassid3'][i % 3] });
      npc.ring = ring;
      npc.slot = ring === 0 ? i / 10 : (i - 10) / 8;
    }
    // a glowing ring in the middle of the dancers: step in to join the dance
    L.zoneDance = this.addZone(L.danceCenter.x, 0, L.danceCenter.z, 1.4, 1.4, 'dance', 0xf472b6);
    L.confetti = 0;
    L.phase = 'walk';
    L.objectives = [{ key: 'joinDance', have: 0, need: 1 }];
    L.isDone = () => L.phase === 'rhythm' && L.rhythm && L.rhythm.round >= 7 && L.rhythm.roundDone;
  }

  // ---------------------------------------------------------------- intro cutscene
  async buildIntro() {
    const L = this.L;
    this.applySky('evening');
    this.buildStreet({ evening: true });
    this.buildNav();
    L.spawn = this.navPoint(0, 22);
    L.danceCenter = { x: 0, y: 0, z: 9 };
    for (let i = 0; i < 16; i++) {
      const p = L.query.findClosestPoint({ x: rand(-6, 6), y: 0, z: 9 + rand(-3, 3) }).point;
      const npc = this.addNpc(p, { role: 'dancer', speed: 2.4, look: ['chassid', 'chassid2', 'chassid3'][i % 3] });
      npc.ring = i < 9 ? 0 : 1;
      npc.slot = npc.ring === 0 ? i / 9 : (i - 9) / 7;
    }
    buildIntroSets(this);
    L.objectives = [];
    L.isDone = () => false;
  }

  startCinematic() {
    this.sfx.unlock();
    this.music.play('intro');
    this.setState('cinematic');
  }

  setIntroScene(i, dur) {
    if (this.L?.id === 'intro') setIntroScene(this, i, dur);
  }

  fade() {
    const f = this.fadeEl;
    if (!f) return;
    f.style.transition = 'none';
    f.style.opacity = '1';
    void f.offsetWidth;
    f.style.transition = 'opacity 0.8s ease';
    f.style.opacity = '0';
  }

  scatterTrees(count, kind, range, avoid = []) {
    const L = this.L;
    let n = 0;
    for (let tries = 0; tries < count * 30 && n < count; tries++) {
      const x = rand(-range, range), z = rand(-range, range);
      if (Math.hypot(x, z) < 9) continue;
      if (avoid.some((o) => Math.hypot(o.x - x, o.z - z) < 7)) continue;
      const y = L.heightAt(x, z);
      const s = rand(0.8, 1.3);
      const t = buildTree(kind, s);
      t.position.set(x, y - 0.1, z);
      this.staticBox(x, y + 1.2, z, 0.3 * s, 1.4, 0.3 * s, { mesh: t, occlude: false });
      avoid.push({ x, z });
      n++;
    }
  }

  navPoint(x, z) {
    const r = this.L.query.findClosestPoint({ x, y: this.L.heightAt(x, z), z }, { halfExtents: { x: 8, y: 10, z: 8 } });
    return r.success ? r.point : { x, y: this.L.heightAt(x, z), z };
  }

  spawnPlayer() {
    const J = this.Jolt;
    const s = this.L.spawn;
    const shape = new J.SphereShapeSettings(R).Create().Get();
    this.player = this.addBody(shape, s.x, s.y + R + 0.3, s.z, J.EMotionType_Dynamic, MOVING, { friction: 0.2, mass: 70, linearCast: true });
    this.player.SetAllowSleeping(false);
    this.hero.group.visible = true;
    this.hero.group.position.set(s.x, s.y, s.z);
    this.prevVy = 0;
    this.heroYaw = this.L.camYaw === 0 ? Math.PI : 0;
    this.updateCarryVisual();
  }

  teleportPlayer(p) {
    this.rv3.Set(p.x, p.y + R + 0.5, p.z);
    this.bi.SetPositionAndRotation(this.player.GetID(), this.rv3, this.quat, this.Jolt.EActivation_Activate);
    this.v3.Set(0, 0, 0);
    this.bi.SetLinearVelocity(this.player.GetID(), this.v3);
  }

  disposeLevel() {
    const L = this.L;
    if (!L) return;
    for (const b of L.bodies) {
      const id = b.GetID();
      this.bi.RemoveBody(id);
      this.bi.DestroyBody(id);
    }
    this.player = null;
    for (const n of L.npcs) n.c.dispose();
    for (const o of L.objects) {
      this.scene.remove(o);
      disposeTree(o, this._crateMat);
    }
    L.crowd?.destroy();
    L.query?.destroy();
    L.navMesh?.destroy();
    this.L = null;
    this.dove.group.visible = false;
    this.guide = null;
    this.guideAnchor = null;
  }

  // ================================================================ flow
  setState(s) {
    // the dove shows only while the hero walks (and stays put while paused or reading)
    if (this.dove && !['playing', 'paused', 'reading'].includes(s)) { this.dove.group.visible = false; this.guideAnchor = null; }
    // leaving play: drop any joystick/jump input so nothing carries over when play resumes
    if (s !== 'playing') {
      this.input.joyX = 0;
      this.input.joyY = 0;
      this.input.jumpQueued = false;
    }
    this.state = s;
    this.emitHud(true);
  }

  start() {
    if (this.state === 'paused' && this.pausedRhythm) {
      this.resumeRhythm();
      return;
    }
    this.sfx.unlock();
    if (this.state === 'reading' && this.L?.phase === 'rhythm' && this.L.rhythm?.roundDone && this.L.rhythm.round < 7) {
      this.startRhythmRound();
      return;
    }
    if (this.L) this.music.play(this.L.id);
    this.renderer.domElement.focus();
    if (this.state === 'intro' || this.state === 'paused' || this.state === 'reading') this.setState('playing');
  }

  pause() {
    if (this.state === 'playing') this.setState('paused');
    else if (this.state === 'rhythm') this.pauseRhythm();
  }

  togglePause() {
    if (this.state === 'playing' || this.state === 'rhythm') this.pause();
    else if (this.state === 'paused') {
      if (this.pausedRhythm) this.resumeRhythm();
      else this.setState('playing');
    }
  }

  /**
   * The dance runs on the music's clock (the audio context), so pausing it suspends the audio:
   * the music and the books in the lane stop exactly where they are and carry on from there.
   */
  pauseRhythm() {
    this.pausedRhythm = true;
    this.sfx.ctx?.suspend?.();
    this.setState('paused');
  }

  /** Leaving from the pause screen: give the audio back (a paused dance had suspended it). */
  releasePause() {
    if (!this.pausedRhythm) return;
    this.pausedRhythm = false;
    this.sfx.ctx?.resume?.();
  }

  resumeRhythm() {
    this.pausedRhythm = false;
    this.sfx.ctx?.resume?.();
    this.setState('rhythm');
  }

  toggleMute() {
    this.sfx.muted = !this.sfx.muted;
    this.emitHud(true);
  }

  /** Facts appear as a banner while play continues; `blocking` pauses (used between rhythm rounds). */
  showFact(index, { blocking = false, inline = false } = {}) {
    if (index === null || index === undefined) return;
    (this.L.seen ||= new Set()).add(index);
    if (blocking) this.setState('reading');
    this.onEvent({ type: 'fact', chapter: this.L.id, index, blocking, inline });
  }

  emitHud(force = false) {
    if (!force && this.hudTimer > 0) return;
    this.hudTimer = 0.15;
    const L = this.L;
    this.onHud({
      state: this.state,
      chapter: L?.id,
      objectives: L ? L.objectives.map((o) => ({ ...o })) : [],
      carried: L?.carried || 0,
      score: L?.score || 0,
      timeLeft: L?.timeLimit ? Math.max(0, Math.ceil(L.timeLimit - L.time)) : null,
      muted: this.sfx.muted,
    });
  }

  whistle() {
    this.sfx.tone({ freq: 880, to: 900, dur: 0.5, type: 'square', gain: 0.05 });
    this.sfx.tone({ freq: 1100, to: 1120, dur: 0.5, type: 'square', gain: 0.04, delay: 0.05 });
  }

  complete() {
    const L = this.L;
    let stars;
    if (L.rhythm) {
      const acc = L.rhythm.points / Math.max(1, L.rhythm.maxPoints);
      stars = acc >= 0.7 ? 3 : acc >= 0.4 ? 2 : 1;
    } else if (L.ship) {
      const score = L.saved - (L.hits || 0) * 1.5;
      stars = score >= 7 ? 3 : score >= 4 ? 2 : 1;
    }
    else {
      const par = PAR_TIME[L.id] || 200;
      stars = L.time < par ? 3 : L.time < par * 1.7 ? 2 : 1;
    }
    let bonus = null;
    if (L.bonusMode) {
      const b = L.objectives.find((o) => o.key === 'bonus');
      if (L.bonusPhase && b.have >= b.need) stars = 3; // every tower book collected: top rating
      else if (L.firstStars) stars = Math.max(stars, L.firstStars);
      if (!L.bonusPhase) L.firstStars = stars;
      const missed = (L.towerFacts || []).filter((i) => !L.seen?.has(i));
      bonus = { have: b.have, need: b.need, missedFacts: missed, canResume: !L.bonusPhase && b.have < b.need };
    }
    this.sfx.win();
    this.hero.play('emote-yes', 0.2);
    this.burst(this.hero.group.position, 160, 0xffd54a);
    this.setState('complete');
    this.onEvent({ type: 'complete', chapter: L.id, stars, saved: L.saved, lost: L.lost, bonus });
  }

  /** After the chapter is complete: go back and try for the optional tower books. */
  resumeBonus() {
    const L = this.L;
    if (this.state !== 'complete' || !L?.bonusMode) return;
    L.bonusPhase = true;
    this.setState('playing');
    this.onEvent({ type: 'toast', key: 'bonusGo' });
  }

  burst(p, count = 80, color = 0xffd54a) {
    this.particles.emit({ x: p.x, y: p.y + 1, z: p.z, count, speed: 8, color, size: 0.5, life: 1.2, gravity: 5, drag: 2 });
  }

  // ================================================================ input
  bindInput() {
    const el = this.renderer.domElement;
    // Physical key, not the typed character: with a Hebrew keyboard layout W/A/S/D type ' ש ד ג,
    // and switching layout while a key is held would otherwise leave it stuck (hero runs alone).
    const keyName = (e) => {
      const c = e.code || '';
      if (c.startsWith('Key')) return c.slice(3).toLowerCase();
      if (c === 'Space') return ' ';
      if (c.startsWith('Arrow')) return c.toLowerCase();
      if (c.startsWith('Shift')) return 'shift';
      return (e.key || '').toLowerCase();
    };
    this.onKeyDown = (e) => {
      const k = keyName(e);
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k) && this.state === 'playing') e.preventDefault();
      if (k === ' ' && !this.input.keys.has(' ')) {
        if (this.state === 'rhythm') this.rhythmHit(e.timeStamp);
        else this.input.jumpQueued = true;
      }
      if ((k === 'escape' || k === 'p') && !e.repeat) this.togglePause();
      if (k === 'h' && !e.repeat && this.state === 'playing') this.callDove();
      this.input.keys.add(k);
    };
    this.onKeyUp = (e) => {
      this.input.keys.delete(keyName(e));
      this.input.keys.delete((e.key || '').toLowerCase());
    };
    this.onBlur = () => { this.input.keys.clear(); this.pause(); };
    let drag = null;
    this.onPointerDown = (e) => {
      if (e.pointerType === 'touch') return;
      drag = { x: e.clientX, y: e.clientY };
      el.setPointerCapture(e.pointerId);
      el.focus();
    };
    this.onPointerMove = (e) => {
      if (!drag) return;
      this.camYaw -= (e.clientX - drag.x) * 0.006;
      this.camPitch = THREE.MathUtils.clamp(this.camPitch + (e.clientY - drag.y) * 0.004, 0.1, 1.1);
      drag = { x: e.clientX, y: e.clientY };
      this.lastDrag = this.time;
    };
    this.onPointerUp = () => { drag = null; };
    this.onWheel = (e) => {
      e.preventDefault();
      this.camDist = THREE.MathUtils.clamp(this.camDist + e.deltaY * 0.01, 5, 18);
    };
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    el.addEventListener('pointerdown', this.onPointerDown);
    el.addEventListener('pointermove', this.onPointerMove);
    el.addEventListener('pointerup', this.onPointerUp);
    el.addEventListener('wheel', this.onWheel, { passive: false });
  }

  rotateCamera(d) {
    this.camYaw += d;
    this.lastDrag = this.time;
  }

  // ================================================================ loop
  loop = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const raw = this.clock.getDelta();
    // up to 1/20 s per frame, so the game keeps its real speed on a slow phone (physics
    // takes extra sub-steps below); longer gaps (a hiccup, a tab switch) are capped
    const dt = Math.min(raw, 1 / 20);
    this.adaptQuality(raw);
    this.time += dt;
    this.hudTimer -= dt;
    const L = this.L;
    if (L && this.player) {
      if (this.state === 'playing') this.update(dt);
      else if (this.state === 'rhythm') this.updateRhythm(dt);
      else if (this.state === 'cinematic') {
        L.time += dt;
        this.updateNpcs(dt);
        updateCinematic(this, dt);
      }
      else if (this.state === 'intro' || this.state === 'complete') {
        // establishing shot: a crane move from high above the village down to the hero,
        // then a slow orbit with the sky filling the top of the screen
        this.flyT = (this.flyT ?? 0) + dt;
        const k = Math.min(1, this.flyT / 5);
        const e = 1 - Math.pow(1 - k, 3); // ease-out
        this.camYaw += dt * (0.1 + (1 - e) * 0.35);
        this.updateCamera(dt, true, 15 + (1 - e) * 42, 0.3 + (1 - e) * 0.75);
        const P = this.hero.group.position;
        this.camera.lookAt(P.x, P.y + 4.5 * e, P.z);
      } else this.updateCamera(dt);
      this.animate(dt);
    }
    this.hero?.update(dt);
    if (this.L?.learners) for (const ln of this.L.learners) ln.update(dt);
    this.styleParticles(dt);
    this.particles.update(dt);
    this.composer.render();
  };

  update(dt) {
    const L = this.L;
    const J = this.Jolt;
    const id = this.player.GetID();
    L.time += dt;
    if (L.timeLimit) {
      const left = L.timeLimit - L.time;
      if (!L.warned && left < 40) {
        L.warned = true;
        this.whistle();
        this.onEvent({ type: 'toast', key: 'hurry' });
      }
      if (!L.timeUp && left <= 0) {
        L.timeUp = true;
        this.whistle();
        this.onEvent({ type: 'toast', key: 'trainWaits' });
      }
    }

    // ship: waves tilt gravity so crates slide
    if (L.ship) {
      L.tilt = Math.sin(L.time * 0.55) * 0.34 + Math.sin(L.time * 1.3) * 0.08;
      L.pitch = Math.sin(L.time * 0.4 + 1) * 0.08;
      this.setGravity(Math.sin(L.tilt) * 20, -20, Math.sin(L.pitch) * 20);
    }

    // ---- movement relative to camera
    const k = this.input.keys;
    let ix = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0) + this.input.joyX;
    let iz = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0) + this.input.joyY;
    if (k.has('q')) this.rotateCamera(dt * 2);
    if (k.has('e')) this.rotateCamera(-dt * 2);
    const len = Math.hypot(ix, iz);
    if (len > 1) { ix /= len; iz /= len; }
    const fx = -Math.sin(this.camYaw), fz = -Math.cos(this.camYaw);
    const dx = fx * iz - fz * ix, dz = fz * iz + fx * ix;
    if (L.ship && L.phase === 'crates' && L.saved + L.lost >= L.crateTotal) this.startSteer();
    if (L.phase === 'steer') {
      this.updateSteer(dt, ix);
      this.dove.group.visible = false;
      this.guideAnchor = null;
      return;
    }

    const p = this.player.GetPosition();
    const px = p.GetX(), py = p.GetY(), pz = p.GetZ();
    const v = this.player.GetLinearVelocity();
    let vx = v.GetX(), vy = v.GetY(), vz = v.GetZ();
    const gap = py - R - L.heightAt(px, pz);
    const grounded = gap < 0.25 || (Math.abs(vy) < 0.3 && Math.abs(this.prevVy) < 0.3);
    this.prevVy = vy;
    const speed = (k.has('shift') ? 8 : 6) + (this.powers.runner ? 1.6 : 0);
    const blend = Math.min(1, (grounded ? 10 : 6) * dt);
    if (len > 0.05) {
      vx += (dx * speed - vx) * blend;
      vz += (dz * speed - vz) * blend;
    } else if (grounded) {
      vx *= 1 - Math.min(1, 8 * dt);
      vz *= 1 - Math.min(1, 8 * dt);
    }
    if (grounded) this.airJumps = this.powers.doubleJump ? 1 : 0;
    if (this.input.jumpQueued && (grounded || this.airJumps > 0)) {
      if (!grounded) {
        this.airJumps -= 1;
        this.particles.emit({ x: px, y: py - R, z: pz, count: 24, speed: 4, color: 0x93c5fd, size: 0.35, life: 0.5, gravity: 2 });
      }
      vy = 8.5;
      this.sfx.jump();
      this.particles.emit({ x: px, y: py - R, z: pz, count: 12, speed: 3, color: 0xffffff, size: 0.3, life: 0.4, gravity: 5, up: 1 });
      this.hero.jumpT = 0.5;
    }
    this.input.jumpQueued = false;
    this.lastHeroVX = vx;
    this.lastHeroVZ = vz;
    this.v3.Set(vx, vy, vz);
    this.bi.SetLinearVelocity(id, this.v3);
    this.v3.Set(0, 0, 0);
    this.bi.SetAngularVelocity(id, this.v3);

    this.updateLifts(dt);
    this.jolt.Step(dt, dt > 1 / 40 ? 3 : dt > 1 / 55 ? 2 : 1);

    // ---- sync hero
    const np = this.player.GetPosition();
    const H = this.hero.group;
    H.position.set(np.GetX(), np.GetY() - R, np.GetZ());
    const hs = Math.hypot(vx, vz);
    if (hs > 0.4) {
      const target = Math.atan2(vx, vz);
      let d = target - this.heroYaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.heroYaw += d * Math.min(1, dt * 12);
    }
    H.rotation.y = this.heroYaw;
    this.hero.jumpT = Math.max(0, (this.hero.jumpT || 0) - dt);
    const air = !grounded || this.hero.jumpT > 0;
    if (this.wasAir && !air && this.lastVy < -7) this.sfx.land();
    this.wasAir = air;
    this.lastVy = vy;
    if (!air && hs > 0.8) {
      this.stepT = (this.stepT || 0) - dt;
      if (this.stepT <= 0) { this.sfx.step(); this.stepT = hs > 6.5 ? 0.24 : 0.34; }
    }
    if (air) this.hero.play(vy > 0.5 ? 'jump' : 'fall', 0.12, { once: vy > 0.5 });
    else if (hs > 6.5) this.hero.play('sprint', 0.15, { timeScale: hs / 7 });
    else if (hs > 0.5) this.hero.play('walk', 0.15, { timeScale: Math.max(0.7, hs / 3.4) });
    else this.hero.play(L.carried > 0 ? 'holding-both' : 'idle', 0.2);
    if (!air && hs > 0.5) this.hero.setSpeed(hs > 6.5 ? hs / 7 : Math.max(0.7, hs / 3.4));
    // auto-turn the camera behind the hero when walking (kid-friendly)
    if (hs > 2 && this.time - this.lastDrag > 2 && iz > 0.2) {
      const behind = this.heroYaw + Math.PI;
      let d = behind - this.camYaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.camYaw += d * Math.min(1, dt * 0.8);
    }

    for (const c of L.crates) {
      if (c.done) continue;
      const cp = c.body.GetPosition();
      const cr = c.body.GetRotation();
      c.mesh.position.set(cp.GetX(), cp.GetY(), cp.GetZ());
      c.mesh.quaternion.set(cr.GetX(), cr.GetY(), cr.GetZ(), cr.GetW());
    }

    // fell off the ship / out of the world
    if (H.position.y < (L.ship ? -1.5 : -6)) {
      this.sfx.splash();
      this.particles.emit({ x: H.position.x, y: this.water.position.y + 0.2, z: H.position.z, count: 40, speed: 5, up: 4, color: 0xdbeafe, size: 0.45, life: 0.9, gravity: 12 });
      this.teleportPlayer(L.spawn);
    }

    this.updateQuestGiver(dt);
    this.updateItems();
    this.updateCrates();
    this.updateZones();
    this.updateReadingCorner();
    this.updateNpcs(dt);
    this.updateGuide(dt);
    if (L.snow) {
      const P = H.position;
      this.particles.emit({ x: P.x + rand(-18, 18), y: P.y + 12, z: P.z + rand(-18, 18), count: 3, speed: 0.3, color: 0xffffff, size: 0.28, life: 6, gravity: 0.6, drag: 0.2, colorVar: 0 });
    }
    if (L.id === 'celebration') this.celebrate(dt);
    if (L.ship && Math.random() < 0.6) {
      const side = Math.random() < 0.5 ? -7.3 : 7.3;
      this.particles.emit({ x: side, y: -2, z: rand(-16, 14), count: 2, speed: 1.2, up: 1, color: 0xffffff, size: 0.5, life: 1, gravity: 2 });
    }
    this.updateCamera(dt);
    if (this.state === 'playing' && L.isDone()) this.complete();
    this.emitHud();
  }

  updateItems() {
    const L = this.L;
    const P = this.hero.group.position;
    for (const it of L.items) {
      if (!it.alive || it.hidden) continue;
      const d = Math.hypot(it.mesh.position.x - P.x, it.mesh.position.z - P.z);
      const dy = Math.abs(it.mesh.position.y - (P.y + 0.9));
      if (d > 1.3 || dy > 1.4) continue;
      it.alive = false;
      it.mesh.visible = it.glow.visible = it.beam.visible = false;
      this.particles.emit({ x: it.mesh.position.x, y: it.mesh.position.y, z: it.mesh.position.z, count: 70, speed: 7, color: it.kind === 'camera' ? 0x93c5fd : 0xffd54a, size: 0.5, life: 1, gravity: 4 });
      // score with a combo for quick pickups
      const now = performance.now() / 1000;
      L.combo = now - (L.lastPick || -99) < 6 ? (L.combo || 1) + 1 : 1;
      L.lastPick = now;
      const pts = 100 * L.combo;
      L.score = (L.score || 0) + pts;
      this.onEvent({ type: 'pop', text: `+${pts}`, combo: L.combo });
      this.shake = 0.25;
      this.particles.emit({ x: it.mesh.position.x, y: it.mesh.position.y, z: it.mesh.position.z, count: 40, speed: 3, up: 4, color: 0xffffff, size: 0.35, life: 1.4, gravity: -0.5 });
      this.sfx.collect(L.combo + L.objectives[0].have);
      if (it.kind === 'camera') {
        L.objectives.find((o) => o.key === 'camera').have = 1;
        L.items.forEach((o) => {
          if (o.kind === 'book') {
            this.setItemVisible(o, true);
            o.beam.visible = false; // detective work: find them by the clues, not by beams
          }
        });
        // show what the hidden camera saw (clue card), then the fact
        this.setState('reading');
        this.onEvent({ type: 'clues', chapter: L.id, clues: L.clues, factIndex: 2 });
        return;
      } else if (it.carry) {
        L.carried += 1;
        if (it.clue !== undefined) {
          const obj = L.objectives.find((o) => o.key === 'returned');
          if (obj?.found) obj.found[it.clue] = true;
        }
        this.updateCarryVisual();
      } else if (it.bonus) {
        const obj = L.objectives.find((o) => o.key === 'bonus');
        obj.have += 1;
        L.score = (L.score || 0) + 200;
        this.onEvent({ type: 'pop', text: '+200 ⭐', combo: 1 });
      } else {
        const obj = L.objectives.find((o) => o.key === 'books' || o.key === 'stars');
        obj.have += 1;
      }
      this.showFact(it.factIndex);
      return;
    }
  }

  updateCarryVisual() {
    const carry = this.hero.carry;
    while (carry.children.length) carry.remove(carry.children[0]);
    const n = this.L?.carried || 0;
    for (let i = 0; i < n; i++) {
      const b = buildBook(i, 0.55);
      b.rotation.set(Math.PI / 2, 0, rand(-0.2, 0.2));
      b.position.y = i * 0.13;
      carry.add(b);
    }
  }

  updateCrates() {
    const L = this.L;
    const zone = L.zoneCrates;
    for (const c of L.crates) {
      if (c.done) continue;
      const p = c.mesh.position;
      c.cooldown = Math.max(0, c.cooldown - 1 / 60);
      const inZone = zone && Math.abs(p.x - zone.x) < zone.hx + 0.3 && Math.abs(p.z - zone.z) < zone.hz + 0.3 && p.y < zone.y + 1.6;
      if (inZone && c.volume !== null && c.volume !== L.nextVolume) {
        if (c.cooldown <= 0) {
          // wrong volume: bounce it back out of the loading area
          this.v3.Set(0, 5, -6);
          this.bi.SetLinearVelocity(c.body.GetID(), this.v3);
          c.cooldown = 1.2;
          this.sfx.tone({ freq: 220, to: 160, dur: 0.25, type: 'square', gain: 0.06 });
          this.onEvent({ type: 'toast', key: 'wrongOrder', need: HEB_LETTERS[L.nextVolume], n: L.nextVolume + 1 });
        }
        continue;
      }
      if (inZone) {
        if (c.volume !== null) {
          L.nextVolume += 1;
          const obj = L.objectives.find((o) => o.key === 'crates');
          obj.next = HEB_LETTERS[L.nextVolume] && L.nextVolume < 4 ? HEB_LETTERS[L.nextVolume] : null;
          this.onEvent({ type: 'toast', key: 'loaded', v: HEB_LETTERS[c.volume], n: c.volume + 1 });
        }
        c.done = true;
        this.removeBody(c.body);
        this.sfx.collect(3);
        this.burst(p, 60, 0x4ade80);
        if (L.ship) {
          L.saved += 1;
          L.objectives[0].have = L.saved;
          L.animations.push({ mesh: c.mesh, from: p.clone(), to: new THREE.Vector3(zone.x, -3, zone.z), t: 0 });
          const fi = L.factAt.indexOf(L.saved);
          if (fi >= 0) this.showFact(fi);
        } else {
          const slot = L.wagonSlots++;
          const to = new THREE.Vector3(3.7 + (slot % 2) * 1.6, 2.1, 16 + (slot < 2 ? -0.6 : 0.6));
          L.animations.push({ mesh: c.mesh, from: p.clone(), to, t: 0 });
          L.objectives.find((o) => o.key === 'crates').have += 1;
        }
      } else if (p.y < (L.ship ? -2.5 : -8)) {
        c.done = true;
        this.removeBody(c.body);
        c.mesh.visible = false;
        if (L.ship) {
          L.lost += 1;
          L.objectives[1].have = L.lost;
          this.sfx.splash();
          this.particles.emit({ x: p.x, y: this.water.position.y + 0.2, z: p.z, count: 40, speed: 5, up: 4, color: 0xdbeafe, size: 0.45, life: 0.9, gravity: 12 });
          if (L.lost === 1) this.showFact(L.factAt.length > 0 ? 3 : null);
        }
      }
    }
  }

  updateZones() {
    const L = this.L;
    if (L.zoneDance && L.phase === 'walk') {
      const P = this.hero.group.position;
      if (Math.hypot(P.x - L.danceCenter.x, P.z - L.danceCenter.z) < 2) {
        this.startRhythm();
        return;
      }
    }
    if (L.phase === 'street' && L.zoneDoor) {
      const P = this.hero.group.position;
      const d = L.zoneDoor;
      if (Math.abs(P.x - d.x) < d.hx + 0.4 && Math.abs(P.z - d.z) < d.hz + 0.6) {
        this.enterLibrary();
        return;
      }
    }
    const z = L.zoneShelf;
    if (!z || L.carried === 0) return;
    const P = this.hero.group.position;
    if (Math.abs(P.x - z.x) < z.hx + 0.5 && Math.abs(P.z - z.z) < z.hz + 0.5) {
      const obj = L.objectives.find((o) => o.key === 'returned');
      for (let i = 0; i < L.carried; i++) {
        const b = buildBook(L.shelfBooks, 0.7);
        const n = L.shelfBooks++;
        b.position.set(-1.5 + (n % 5) * 0.7, 0.6 + Math.floor(n / 5) * 0.95, 0.35);
        L.shelf.add(b);
      }
      obj.have += L.carried;
      L.carried = 0;
      this.updateCarryVisual();
      this.sfx.win();
      this.burst({ x: z.x, y: 0.5, z: z.z }, 90, 0x60a5fa);
    }
  }

  updateNpcs(dt) {
    const L = this.L;
    if (!L.crowd) return;
    for (const n of L.npcs) {
      n.retarget -= dt;
      if (n.role === 'dancer') {
        if (n.retarget <= 0) {
          const c = L.danceCenter;
          const radius = n.ring === 0 ? 3.2 : 5.6;
          const dir = n.ring === 0 ? 1 : -1;
          const a = n.slot * Math.PI * 2 + dir * L.time * 0.45 + dir * 0.6;
          const t = L.query.findClosestPoint({ x: c.x + Math.cos(a) * radius, y: 0, z: c.z + Math.sin(a) * radius });
          if (t.success) n.agent.requestMoveTarget(t.point);
          n.retarget = 0.3;
        }
      } else if (n.retarget <= 0 || !n.target) {
        const r = L.query.findRandomPointAroundCircle(n.agent.position(), 14);
        if (r.success) { n.target = r.randomPoint; n.agent.requestMoveTarget(r.randomPoint); }
        n.retarget = rand(5, 10);
      }
    }
    L.crowd.update(dt);
  }

  /** Where the hero should go next (an item, a zone or a crate), or null. */
  guideTarget() {
    const L = this.L;
    const P = this.hero.group.position;
    let target = null;
    if (L.carried > 0 && L.zoneShelf) target = L.zoneShelf;
    else {
      let best = Infinity;
      for (const it of L.items) {
        if (!it.alive || it.hidden || it.noArrow) continue;
        if (it.bonus && !L.bonusPhase) continue;
        if (L.phase === 'street') continue;
        const d = it.mesh.position.distanceTo(P);
        if (d < best) { best = d; target = it.mesh.position; }
      }
      if (L.phase === 'street' && L.zoneDoor) target = L.zoneDoor;
      if (!target && L.zoneCrates && L.crates.some((c) => !c.done)) {
        // point at the nearest crate, or at the zone if a crate is close to the hero
        let nearest = null;
        best = Infinity;
        for (const c of L.crates) {
          if (c.done) continue;
          if (L.nextVolume !== undefined && c.volume !== null && c.volume !== L.nextVolume) continue; // point at the next volume
          const d = c.mesh.position.distanceTo(P);
          if (d < best) { best = d; nearest = c.mesh.position; }
        }
        target = best < 2.5 ? L.zoneCrates : nearest;
      }
    }
    return target;
  }


  // ---------------------------------------------------------------- the dove
  // The dove replaces the old yellow arrow. It shows the way along the real walking route
  // (the navmesh path, not a straight line through walls), keeps a few metres ahead of the
  // hero and lands to wait when the hero stops. It leads at the start of a chapter, when the
  // hero has made no progress for a while, and when the player presses the dove button;
  // otherwise it just flies around the hero, so finding things alone stays fun.
  callDove() {
    if (!this.L || !this.guide || !this.guide.target) return false;
    this.startLead();
    return true;
  }

  startLead() {
    const G = this.guide;
    if (!G || G.lead) return;
    G.lead = true;
    G.pathT = 0;
    this.sfx.tone({ freq: 2300, to: 2900, dur: 0.07, type: 'sine', gain: 0.05 });
    this.sfx.tone({ freq: 2500, to: 3200, dur: 0.08, type: 'sine', gain: 0.05, delay: 0.11 });
  }

  updateGuide(dt) {
    const L = this.L;
    const D = this.dove;
    const H = this.hero.group.position;
    if (!this.guide || this.guide.L !== L) {
      this.guide = { L, pos: new THREE.Vector3(H.x + 1, H.y + 2.6, H.z - 0.6), vel: new THREE.Vector3(), target: null, first: true,
        best: Infinity, lastProgress: L.time, lead: false, path: null, pathT: 0, still: 0, perched: false, yaw: 0, sparkT: 0 };
    }
    const G = this.guide;
    const target = L.id === 'celebration' ? null : this.guideTarget();
    if (L.id === 'celebration') { D.group.visible = false; this.guideAnchor = null; return; }
    D.group.visible = true;

    if (target !== G.target) {
      G.target = target;
      G.best = Infinity;
      G.lastProgress = L.time;
      G.path = null;
      G.lead = false;
      if (target && G.first) { G.first = false; G.lead = true; } // show the way to the first goal of the chapter
    }
    const ty = target ? (target.y ?? H.y) : H.y;
    if (target) {
      const dist = Math.hypot(target.x - H.x, target.z - H.z) + Math.abs(ty - H.y) * 0.5;
      if (dist < G.best - 1) { G.best = dist; G.lastProgress = L.time; }
      if (!G.lead && L.time - G.lastProgress > 8) this.startLead();
      if (G.lead && Math.hypot(target.x - H.x, target.z - H.z) < 2.2 && Math.abs(ty - H.y) < 1.5) G.lead = false; // arrived
    }

    // where the dove wants to be
    const heroSpeed = Math.hypot(this.lastHeroVX || 0, this.lastHeroVZ || 0);
    G.still = heroSpeed < 0.5 ? G.still + dt : 0;
    let goal;
    let perch = false;
    if (G.lead && target) {
      G.pathT -= dt;
      if (!G.path || G.pathT <= 0) {
        G.pathT = 0.4;
        let pts = [];
        try {
          const r = L.query?.computePath({ x: H.x, y: H.y, z: H.z }, { x: target.x, y: ty, z: target.z });
          if (r?.success) pts = r.path.map((p) => new THREE.Vector3(p.x, p.y, p.z));
        } catch { /* no route: fly straight */ }
        if (!pts.length) pts = [new THREE.Vector3(H.x, H.y, H.z)];
        const last = pts[pts.length - 1];
        // the route can't reach a roof or a tower top: the last leg is a flight up to it
        if (Math.hypot(last.x - target.x, last.z - target.z) > 0.8 || Math.abs(last.y - ty) > 1.2) pts.push(new THREE.Vector3(target.x, ty, target.z));
        G.path = pts;
      }
      // the point about 5 m ahead of the hero along the route
      const AHEAD = 5;
      const pts = G.path;
      let left = AHEAD;
      goal = pts[pts.length - 1].clone();
      let atEnd = true;
      for (let i = 0; i < pts.length - 1; i++) {
        const seg = pts[i].distanceTo(pts[i + 1]);
        if (seg >= left) { goal = pts[i].clone().lerp(pts[i + 1], left / seg); atEnd = false; break; }
        left -= seg;
      }
      if (atEnd) {
        goal.y = ty + 0.55; // sits on the book or the zone
        perch = G.still > 0.4 || goal.distanceTo(G.pos) < 1.2;
      } else if (G.still > 0.6) {
        perch = true; // the hero stopped: land on the route and wait, looking back
      } else goal.y += 1.7;
    } else {
      // free: circles lazily around the hero's head
      const a = this.time * 0.7;
      goal = new THREE.Vector3(H.x + Math.cos(a) * 1.5, H.y + 2.7 + Math.sin(this.time * 1.3) * 0.2, H.z + Math.sin(a) * 1.5);
    }

    // fly there
    if (G.pos.distanceTo(H) > 30) G.pos.set(H.x + 1, H.y + 2.6, H.z); // the hero was moved (respawn)
    const to = goal.clone().sub(G.pos);
    const d = to.length();
    const maxSp = G.lead ? 10 : 8;
    const want = d > 0.001 ? to.multiplyScalar(Math.min(maxSp, d * 2.8) / d) : to;
    G.vel.lerp(want, Math.min(1, dt * 5));
    G.pos.addScaledVector(G.vel, dt);
    const landed = perch && d < 0.35;
    if (landed) G.pos.lerp(goal, Math.min(1, dt * 6));
    D.group.position.copy(G.pos);

    // heading: along the flight, or towards the hero when landed
    const sp = Math.hypot(G.vel.x, G.vel.z);
    let yawTo = G.yaw;
    if (landed) yawTo = Math.atan2(H.x - G.pos.x, H.z - G.pos.z);
    else if (sp > 0.3) yawTo = Math.atan2(G.vel.x, G.vel.z);
    let dy = yawTo - G.yaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    G.yaw += dy * Math.min(1, dt * 6);
    D.group.rotation.set(0, G.yaw, landed ? 0 : -dy * 0.6, 'YXZ');
    D.animate(dt, landed ? 'perch' : (G.vel.y > 0.4 || sp > 3.5 || d > 1.2 ? 'flap' : 'glide'), this.time);

    // a golden trail while it leads, so it is easy to spot (also against snow)
    if (G.lead && !landed) {
      G.sparkT -= dt;
      if (G.sparkT <= 0) {
        G.sparkT = 0.06;
        this.particles.emit({ x: G.pos.x, y: G.pos.y, z: G.pos.z, count: 1, speed: 0.2, color: 0xffd54a, size: 0.3, life: 0.9, drag: 1, colorVar: 0.1 });
      }
    }

    // for the edge-of-screen marker
    if (G.lead) {
      const v = G.pos.clone().project(this.camera);
      this.guideAnchor = { x: (v.x + 1) / 2, y: (1 - v.y) / 2, behind: v.z > 1 };
    } else this.guideAnchor = null;
  }

  /** Ambient particles that carry the style: golden dust, fireflies or drifting petals. */
  styleParticles(dt) {
    const kind = STYLES[this.styleName]?.particles;
    if (!kind || !this.L || !this.hero) return;
    this._ambT = (this._ambT || 0) - dt;
    if (this._ambT > 0) return;
    this._ambT = 0.05;
    const P = this.hero.group.position;
    const x = P.x + (Math.random() - 0.5) * 30, z = P.z + (Math.random() - 0.5) * 30;
    const y = (this.L.heightAt?.(x, z) ?? 0) + 0.5 + Math.random() * 4;
    if (kind === 'dust') this.particles.emit({ x, y, z, count: 2, speed: 0.25, up: 0.1, color: 0xffd08a, size: 0.22, life: 4, drag: 0.3, colorVar: 0.2 });
    else if (kind === 'fireflies') this.particles.emit({ x, y, z, count: 1, speed: 0.6, up: 0.2, color: 0xfff27a, size: 0.4, life: 3.5, drag: 0.4, colorVar: 0.1 });
    else if (kind === 'petals') this.particles.emit({ x, y: y + 4, z, count: 1, speed: 0.4, color: [0xf9a8d4, 0xfde68a, 0xffffff][Math.floor(Math.random() * 3)], size: 0.35, life: 5, gravity: 0.35, drag: 0.6 });
  }

  celebrate(dt) {
    const L = this.L;
    L.confetti -= dt;
    if (L.confetti <= 0) {
      L.confetti = 0.5;
      const c = L.danceCenter;
      const colors = [0xfde047, 0xf472b6, 0x60a5fa, 0x4ade80, 0xfb923c];
      this.particles.emit({ x: c.x + rand(-8, 8), y: rand(6, 10), z: c.z + rand(-6, 6), count: 40, speed: 5, color: colors[Math.floor(Math.random() * 5)], size: 0.4, life: 2.2, gravity: 3, drag: 1.2 });
    }
  }

  // ================================================================ visuals
  animate(dt) {
    const L = this.L;
    for (const it of L.items) {
      if (!it.alive || it.hidden) continue;
      it.mesh.rotation.y += dt * 1.8;
      it.mesh.position.y = it.base + Math.sin(this.time * 2.4 + it.phase) * 0.18;
      it.glow.position.copy(it.mesh.position);
      it.glow.material.opacity = 0.7 + Math.sin(this.time * 3 + it.phase) * 0.2;
    }
    for (const n of L.npcs) {
      const a = n.agent.interpolatedPosition;
      const v = n.agent.velocity();
      const g = n.c.group;
      const sp = Math.hypot(v.x, v.z);
      g.position.set(a.x, a.y, a.z);
      if (sp > 0.2) g.rotation.y = Math.atan2(v.x, v.z);
      n.phase += dt * (2 + sp * 2.5);
      n.c.update(dt);
      if (n.role === 'dancer') {
        n.c.play(sp > 0.4 ? 'sprint' : 'emote-yes', 0.25, { timeScale: sp > 0.4 ? 0.75 : 1 });
        g.position.y += Math.abs(Math.sin(n.phase * 1.2)) * 0.22;
      } else {
        n.c.play(sp > 0.3 ? 'walk' : 'idle', 0.3, { timeScale: sp > 0.3 ? Math.max(0.6, sp / 2.4) : 1 });
      }
    }
    for (const an of L.animations) {
      if (an.t >= 1) continue;
      an.t = Math.min(1, an.t + dt * 1.5);
      an.mesh.position.lerpVectors(an.from, an.to, an.t);
      an.mesh.position.y += Math.sin(an.t * Math.PI) * 2;
      an.mesh.rotation.set(0, an.t * Math.PI, 0);
      if (L.ship && an.t >= 1) an.mesh.visible = false;
    }
    for (const z of L.zones) z.mesh.material.opacity = 0.25 + Math.sin(this.time * 4) * 0.12;
    if (this.water.visible) this.water.position.y = -2.2 + Math.sin(this.time * 0.9) * 0.12;
  }

  /** True while the player is pushing the hero somewhere (keys or joystick). */
  movingInput() {
    const k = this.input.keys;
    return Math.abs(this.input.joyX) > 0.05 || Math.abs(this.input.joyY) > 0.05
      || ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].some((x) => k.has(x));
  }

  /** Dialogue shot: speaker and hero side by side, angled to show the speaker's face. */
  updateTalkCamera(dt, g) {
    const P = this.hero.group.position, G = g.c.group.position;
    const V = THREE.Vector3;
    const mid = new V((P.x + G.x) / 2, (P.y + G.y) / 2, (P.z + G.z) / 2);
    const along = new V(G.x - P.x, 0, G.z - P.z);
    const sep = Math.max(1, along.length());
    along.normalize();
    const side = new V(-along.z, 0, along.x);
    if (side.dot(new V().subVectors(this.camera.position, mid)) < 0) side.negate(); // stay on the camera's side
    const dist = Math.max(2.8, sep * 1.1);
    const target = mid.clone().addScaledVector(side, dist).addScaledVector(along, -0.9); // a bit behind the hero
    target.y = mid.y + 1.6;
    const look = new V(mid.x + along.x * sep * 0.25, mid.y + 1.3, mid.z + along.z * sep * 0.25);
    if (this.L?.occluders.length) {
      const dir = target.clone().sub(look);
      const full = dir.length();
      this.ray = this.ray || new THREE.Raycaster();
      this.ray.set(look, dir.normalize());
      this.ray.far = full;
      const hit = this.ray.intersectObjects(this.L.occluders, true)[0];
      if (hit) target.copy(look).addScaledVector(dir, Math.max(1.8, hit.distance - 0.4));
    }
    const k = Math.min(1, 1 - Math.pow(0.02, dt));
    this.camera.position.lerp(target, k);
    this.lookPt = (this.lookPt || look.clone()).lerp(look, k);
    this.camera.lookAt(this.lookPt);
    // the normal orbit resumes from where this shot ends
    this.camYaw = Math.atan2(this.camera.position.x - P.x, this.camera.position.z - P.z);
    if (this.sunOffset) this.sun.position.set(P.x + this.sunOffset.x, P.y + this.sunOffset.y, P.z + this.sunOffset.z);
    this.sun.target.position.copy(P);
  }

  updateCamera(dt, snap = false, dist = this.camDist, pitch = this.camPitch) {
    const P = this.hero.group.position;
    const L = this.L;
    const g = this.talkCam;
    if (g && this.state === 'playing' && !snap) {
      if (this.movingInput()) g.camReleased = true;
      else return this.updateTalkCamera(dt, g);
    }
    const cx = P.x + Math.sin(this.camYaw) * Math.cos(pitch) * dist;
    const cz = P.z + Math.cos(this.camYaw) * Math.cos(pitch) * dist;
    let cy = P.y + 1.4 + Math.sin(pitch) * dist;
    if (L) cy = Math.max(cy, L.heightAt(cx, cz) + 1.2);
    const target = new THREE.Vector3(cx, cy, cz);
    if (L?.occluders.length) {
      const head = this._head || (this._head = new THREE.Vector3());
      head.set(P.x, P.y + 1.3, P.z);
      const dir = target.clone().sub(head);
      const full = dir.length();
      this.ray = this.ray || new THREE.Raycaster();
      this.ray.set(head, dir.normalize());
      this.ray.far = full;
      const hit = this.ray.intersectObjects(L.occluders, true)[0];
      if (hit) target.copy(head).addScaledVector(dir, Math.max(1.5, hit.distance - 0.4));
    }
    if (snap) this.camera.position.copy(target);
    else this.camera.position.lerp(target, Math.min(1, 1 - Math.pow(0.0005, dt)));
    // look at the hero; eased, so leaving a dialogue shot does not jump
    const lk = this._lk || (this._lk = new THREE.Vector3());
    lk.set(P.x, P.y + 1.2, P.z);
    if (snap || !this.lookPt) this.lookPt = lk.clone();
    else this.lookPt.lerp(lk, Math.min(1, 1 - Math.pow(0.0005, dt)));
    this.camera.lookAt(this.lookPt);
    // a small kick on pickups
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt);
      const k = this.shake * 0.25;
      this.camera.position.x += (Math.random() - 0.5) * k;
      this.camera.position.y += (Math.random() - 0.5) * k;
    }
    if (L?.ship && this.state === 'playing') this.camera.rotateZ(-(L.tilt || 0) * 0.12);
    if (this.sunOffset) this.sun.position.set(P.x + this.sunOffset.x, P.y + this.sunOffset.y, P.z + this.sunOffset.z);
    else this.sun.position.set(P.x - 30, P.y + 45, P.z + 35);
    this.sun.target.position.copy(P);
  }

  // ================================================================ cleanup
  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    this.resizeObserver?.disconnect();
    if (this.jolt) {
      this.disposeLevel();
      this.Jolt.destroy(this.v3);
      this.Jolt.destroy(this.rv3);
      this.Jolt.destroy(this.quat);
      this.Jolt.destroy(this.jolt);
    }
    this.music.stop();
    this.sfx.dispose();
    this.scene?.traverse((o) => {
      o.geometry?.dispose();
      if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { m.map?.dispose(); m.dispose(); });
    });
    this._crateMat?.map?.dispose();
    this._crateMat?.dispose();
    this.composer?.dispose();
    this.renderer?.dispose();
    this.renderer?.domElement.remove();
    this.fadeEl?.remove();
  }
}
