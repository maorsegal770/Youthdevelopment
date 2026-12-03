// Spark Island — a small 3D collect-and-escape game.
//
// Library roles:
//   FastNoiseLite  → island heightfield (see terrain.js)
//   meshoptimizer  → simplifies the dense terrain into an adaptive low-poly mesh
//   Jolt Physics   → rolling ball, crates, trees, rocks, terrain collision
//   Recast/Detour  → navmesh + crowd simulation for the shadow creatures
//   three.js       → rendering, bloom post-processing, particles
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import initJolt from 'jolt-physics/wasm-compat';
import { init as initRecast, NavMeshQuery, Crowd } from '@recast-navigation/core';
import { generateSoloNavMesh } from '@recast-navigation/generators';
import { buildIsland, terrainColor, WORLD_SIZE } from './terrain';
import { ParticleSystem } from './particles';
import { Sfx } from './sfx';

let libsPromise = null;
function loadLibraries() {
  if (!libsPromise) {
    libsPromise = Promise.all([initJolt(), initRecast()]).then(([Jolt]) => ({ Jolt }));
  }
  return libsPromise;
}

const LAYER_STATIC = 0;
const LAYER_MOVING = 1;
const PLAYER_RADIUS = 0.8;
const BEST_KEY = 'spark-island-best';

const rand = (a, b) => a + Math.random() * (b - a);

function makeCanvasTexture(size, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  draw(canvas.getContext('2d'), size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function readBest() {
  try { return Number(localStorage.getItem(BEST_KEY)) || 0; } catch { return 0; }
}

function writeBest(v) {
  try { localStorage.setItem(BEST_KEY, String(v)); } catch { /* storage unavailable */ }
}

export class SparkIslandGame {
  constructor(container, { onHud } = {}) {
    this.container = container;
    this.onHud = onHud || (() => {});
    this.state = 'loading';
    this.level = 1;
    this.score = 0;
    this.lives = 3;
    this.best = readBest();
    this.collected = 0;
    this.totalSparks = 0;
    this.levelTime = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.invulnerable = 0;
    this.message = '';
    this.disposed = false;
    this.input = { keys: new Set(), joyX: 0, joyY: 0, jumpQueued: false };
    this.camYaw = Math.PI;
    this.camPitch = 0.42;
    this.camDist = 14;
    this.level_ = null; // per-level objects
    this.sfx = new Sfx();
    this.hudTimer = 0;
    this.clock = new THREE.Clock();
    this.time = 0;
  }

  // ------------------------------------------------------------------ setup
  async init() {
    this.setupRenderer();
    this.setupScene();
    this.bindInput();
    this.emitHud();
    const { Jolt } = await loadLibraries();
    if (this.disposed) return;
    this.Jolt = Jolt;
    this.setupPhysics();
    await this.buildLevel(1);
    if (this.disposed) return;
    this.setState('ready');
    this.loop();
  }

  setupRenderer() {
    const r = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.domElement.style.display = 'block';
    r.domElement.style.width = '100%';
    r.domElement.style.height = '100%';
    r.domElement.style.touchAction = 'none';
    r.domElement.tabIndex = 0;
    this.container.appendChild(r.domElement);
    this.renderer = r;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(55, 1, 0.1, 900);
    this.camera.position.set(0, 20, -20);

    this.composer = new EffectComposer(r);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.55, 0.5, 0.9);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.container);
    this.resize();
  }

  resize() {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.particles) this.particles.setViewportHeight(h * this.renderer.getPixelRatio());
  }

  setupScene() {
    const scene = this.scene;
    const horizon = new THREE.Color(0xffc9a3);
    scene.fog = new THREE.Fog(horizon, 70, 300);

    // gradient sky dome with a sun glow
    this.sunDir = new THREE.Vector3(-0.5, 0.45, 0.75).normalize();
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(600, 32, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          top: { value: new THREE.Color(0x3a5bd9) },
          mid: { value: new THREE.Color(0x9bb7ff) },
          bottom: { value: horizon },
          sunDir: { value: this.sunDir },
        },
        vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `
          uniform vec3 top; uniform vec3 mid; uniform vec3 bottom; uniform vec3 sunDir; varying vec3 vDir;
          void main(){
            float h = vDir.y;
            vec3 c = mix(bottom, mid, smoothstep(-0.02, 0.25, h));
            c = mix(c, top, smoothstep(0.25, 0.9, h));
            float s = max(dot(normalize(vDir), sunDir), 0.0);
            c += vec3(1.0, 0.8, 0.55) * (pow(s, 600.0) * 4.0 + pow(s, 12.0) * 0.35);
            gl_FragColor = vec4(c, 1.0);
          }`,
      }),
    );
    sky.renderOrder = -1;
    scene.add(sky);
    this.sky = sky;

    scene.add(new THREE.HemisphereLight(0xbfd8ff, 0x7a6248, 1.1));
    const sun = new THREE.DirectionalLight(0xfff0dd, 2.6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera;
    sc.left = -45; sc.right = 45; sc.top = 45; sc.bottom = -45; sc.near = 1; sc.far = 200;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.04;
    scene.add(sun);
    scene.add(sun.target);
    this.sun = sun;

    // water + seabed
    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(1400, 1400),
      new THREE.MeshStandardMaterial({ color: 0x1fb5c7, transparent: true, opacity: 0.8, roughness: 0.4, metalness: 0.1 }),
    );
    water.rotation.x = -Math.PI / 2;
    water.receiveShadow = true;
    scene.add(water);
    this.water = water;
    const seabed = new THREE.Mesh(
      new THREE.PlaneGeometry(1400, 1400),
      new THREE.MeshStandardMaterial({ color: 0x3c8f8f, roughness: 1 }),
    );
    seabed.rotation.x = -Math.PI / 2;
    seabed.position.y = -3.3;
    scene.add(seabed);

    // drifting low-poly clouds
    this.clouds = new THREE.Group();
    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 1, emissive: 0xffe4d0, emissiveIntensity: 0.25 });
    const puff = new THREE.IcosahedronGeometry(1, 0);
    for (let c = 0; c < 14; c++) {
      const cloud = new THREE.Group();
      const parts = 4 + Math.floor(Math.random() * 4);
      for (let p = 0; p < parts; p++) {
        const m = new THREE.Mesh(puff, cloudMat);
        m.position.set(p * 3 - parts * 1.5 + rand(-1, 1), rand(-0.6, 0.8), rand(-1.5, 1.5));
        m.scale.setScalar(rand(2.2, 4));
        cloud.add(m);
      }
      cloud.position.set(rand(-220, 220), rand(38, 60), rand(-220, 220));
      cloud.userData.speed = rand(1.5, 3.5);
      this.clouds.add(cloud);
    }
    scene.add(this.clouds);

    // particles
    this.particles = new ParticleSystem(5000);
    this.particles.setViewportHeight(this.container.clientHeight * this.renderer.getPixelRatio());
    scene.add(this.particles.points);

    // player
    const ballTex = makeCanvasTexture(256, (g, s) => {
      const grd = g.createLinearGradient(0, 0, s, s);
      grd.addColorStop(0, '#7df9ff');
      grd.addColorStop(1, '#3b82f6');
      g.fillStyle = grd;
      g.fillRect(0, 0, s, s);
      g.fillStyle = '#ffffff';
      for (let i = 0; i < 4; i++) g.fillRect(0, i * s / 4 + s / 16, s, s / 22);
      g.fillStyle = '#fde047';
      for (let i = 0; i < 10; i++) {
        g.beginPath();
        g.arc((i * 53) % s, (i * 97) % s, s / 28, 0, Math.PI * 2);
        g.fill();
      }
    });
    this.playerMesh = new THREE.Mesh(
      new THREE.SphereGeometry(PLAYER_RADIUS, 40, 24),
      new THREE.MeshStandardMaterial({ map: ballTex, roughness: 0.3, metalness: 0.1, emissive: 0x3cc8ff, emissiveIntensity: 0.25 }),
    );
    this.playerMesh.castShadow = true;
    scene.add(this.playerMesh);
    this.playerLight = new THREE.PointLight(0x7df9ff, 12, 9, 2);
    scene.add(this.playerLight);

    // arrow pointing at the nearest spark
    const arrow = new THREE.Mesh(
      new THREE.ConeGeometry(0.28, 0.8, 4),
      new THREE.MeshBasicMaterial({ color: 0xffd54a, transparent: true, opacity: 0.9 }),
    );
    arrow.geometry.rotateX(Math.PI / 2);
    this.arrow = arrow;
    scene.add(arrow);

    // shared assets
    this.assets = {
      sparkGeo: new THREE.OctahedronGeometry(0.55, 0),
      sparkMat: new THREE.MeshStandardMaterial({ color: 0xffd54a, emissive: 0xffb300, emissiveIntensity: 3.2, roughness: 0.3 }),
      beamGeo: new THREE.CylinderGeometry(0.08, 0.35, 14, 8, 1, true),
      beamMat: new THREE.MeshBasicMaterial({ color: 0xffd54a, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
      crateGeo: new THREE.BoxGeometry(1, 1, 1),
      crateMat: new THREE.MeshStandardMaterial({
        roughness: 0.8,
        map: makeCanvasTexture(128, (g, s) => {
          g.fillStyle = '#b7793f'; g.fillRect(0, 0, s, s);
          g.strokeStyle = '#7c4a1f'; g.lineWidth = s / 10; g.strokeRect(s / 20, s / 20, s * 0.9, s * 0.9);
          g.beginPath(); g.moveTo(s / 10, s / 10); g.lineTo(s * 0.9, s * 0.9); g.stroke();
          g.fillStyle = 'rgba(0,0,0,0.12)';
          for (let i = 0; i < 6; i++) g.fillRect(0, i * s / 6, s, 2);
        }),
      }),
      enemyGeo: new THREE.IcosahedronGeometry(0.85, 1),
      enemyMat: new THREE.MeshStandardMaterial({ color: 0x2b1550, emissive: 0x7c3aed, emissiveIntensity: 0.5, roughness: 0.5, flatShading: true }),
      eyeGeo: new THREE.SphereGeometry(0.16, 12, 8),
      eyeMat: new THREE.MeshBasicMaterial({ color: 0xff4fd8 }),
      hornGeo: new THREE.ConeGeometry(0.16, 0.6, 6),
      trunkGeo: new THREE.CylinderGeometry(0.22, 0.32, 1.8, 6),
      trunkMat: new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 1, flatShading: true }),
      leafGeo: new THREE.ConeGeometry(1.4, 2.4, 7),
      leafMat: new THREE.MeshStandardMaterial({ color: 0x2f8f46, roughness: 0.9, flatShading: true }),
      rockGeo: new THREE.DodecahedronGeometry(1, 0),
      rockMat: new THREE.MeshStandardMaterial({ color: 0x8a8580, roughness: 1, flatShading: true }),
    };
  }

  setupPhysics() {
    const Jolt = this.Jolt;
    const settings = new Jolt.JoltSettings();
    const objectFilter = new Jolt.ObjectLayerPairFilterTable(2);
    objectFilter.EnableCollision(LAYER_STATIC, LAYER_MOVING);
    objectFilter.EnableCollision(LAYER_MOVING, LAYER_MOVING);
    const bpStatic = new Jolt.BroadPhaseLayer(0);
    const bpMoving = new Jolt.BroadPhaseLayer(1);
    const bpInterface = new Jolt.BroadPhaseLayerInterfaceTable(2, 2);
    bpInterface.MapObjectToBroadPhaseLayer(LAYER_STATIC, bpStatic);
    bpInterface.MapObjectToBroadPhaseLayer(LAYER_MOVING, bpMoving);
    settings.mObjectLayerPairFilter = objectFilter;
    settings.mBroadPhaseLayerInterface = bpInterface;
    settings.mObjectVsBroadPhaseLayerFilter = new Jolt.ObjectVsBroadPhaseLayerFilterTable(
      settings.mBroadPhaseLayerInterface, 2, settings.mObjectLayerPairFilter, 2,
    );
    this.jolt = new Jolt.JoltInterface(settings);
    Jolt.destroy(settings);
    this.physics = this.jolt.GetPhysicsSystem();
    this.bodyInterface = this.physics.GetBodyInterface();
    this.tmpVec = new Jolt.Vec3(0, -22, 0);
    this.physics.SetGravity(this.tmpVec);
    this.tmpRVec = new Jolt.RVec3(0, 0, 0);
    this.tmpQuat = new Jolt.Quat(0, 0, 0, 1);
  }

  addBody(shape, x, y, z, motion, layer, opts = {}) {
    const Jolt = this.Jolt;
    const pos = new Jolt.RVec3(x, y, z);
    const rot = opts.rotation
      ? new Jolt.Quat(opts.rotation.x, opts.rotation.y, opts.rotation.z, opts.rotation.w)
      : new Jolt.Quat(0, 0, 0, 1);
    const s = new Jolt.BodyCreationSettings(shape, pos, rot, motion, layer);
    if (opts.friction !== undefined) s.mFriction = opts.friction;
    if (opts.restitution !== undefined) s.mRestitution = opts.restitution;
    if (opts.linearCast) s.mMotionQuality = Jolt.EMotionQuality_LinearCast;
    if (opts.angularDamping !== undefined) s.mAngularDamping = opts.angularDamping;
    const body = this.bodyInterface.CreateBody(s);
    this.bodyInterface.AddBody(body.GetID(), Jolt.EActivation_Activate);
    Jolt.destroy(s);
    Jolt.destroy(pos);
    Jolt.destroy(rot);
    return body;
  }

  // ------------------------------------------------------------------ level
  async buildLevel(level) {
    this.disposeLevel();
    const Jolt = this.Jolt;
    const seed = Math.floor(Math.random() * 1e6);
    const island = await buildIsland(seed);
    if (this.disposed) return;
    const { positions, indices, heightAt } = island;
    const L = { seed, heightAt, bodies: [], objects: [], sparks: [], enemies: [], crates: [] };
    this.level_ = L;
    this.level = level;

    // render mesh — flat-shaded, colored per face
    const triCount = indices.length / 3;
    const pos = new Float32Array(triCount * 9);
    const col = new Float32Array(triCount * 9);
    const c = [0, 0, 0];
    const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), n = new THREE.Vector3();
    for (let t = 0; t < triCount; t++) {
      for (let v = 0; v < 3; v++) {
        const src = indices[t * 3 + v] * 3;
        pos[t * 9 + v * 3] = positions[src];
        pos[t * 9 + v * 3 + 1] = positions[src + 1];
        pos[t * 9 + v * 3 + 2] = positions[src + 2];
      }
      a.fromArray(pos, t * 9); b.fromArray(pos, t * 9 + 3); d.fromArray(pos, t * 9 + 6);
      n.subVectors(d, b).cross(a.clone().sub(b)).normalize();
      const h = (a.y + b.y + d.y) / 3;
      terrainColor(h, Math.abs(n.y), c, 0.92 + Math.random() * 0.16);
      for (let v = 0; v < 3; v++) col.set(c, t * 9 + v * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const terrain = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 }));
    terrain.receiveShadow = true;
    terrain.castShadow = true;
    this.scene.add(terrain);
    L.objects.push(terrain);

    // Jolt static mesh collider from the same simplified triangles
    const tris = new Jolt.TriangleList();
    tris.resize(triCount);
    for (let t = 0; t < triCount; t++) {
      const tri = tris.at(t);
      for (let v = 0; v < 3; v++) {
        const p = tri.get_mV(v);
        p.x = pos[t * 9 + v * 3];
        p.y = pos[t * 9 + v * 3 + 1];
        p.z = pos[t * 9 + v * 3 + 2];
      }
    }
    const materials = new Jolt.PhysicsMaterialList();
    const terrainShape = new Jolt.MeshShapeSettings(tris, materials).Create().Get();
    Jolt.destroy(tris);
    Jolt.destroy(materials);
    L.bodies.push(this.addBody(terrainShape, 0, 0, 0, Jolt.EMotionType_Static, LAYER_STATIC, { friction: 0.9 }));

    // Navmesh input: land triangles + tree trunk boxes
    const navPos = [];
    const navIdx = [];
    for (let t = 0; t < triCount; t++) {
      const y0 = pos[t * 9 + 1], y1 = pos[t * 9 + 4], y2 = pos[t * 9 + 7];
      if (Math.max(y0, y1, y2) < 0.35) continue;
      const base = navPos.length / 3;
      for (let v = 0; v < 9; v++) navPos.push(pos[t * 9 + v]);
      navIdx.push(base, base + 1, base + 2);
    }

    // decorations: trees + rocks (static colliders)
    const trees = [];
    const rocks = [];
    const treeShape = new Jolt.CylinderShapeSettings(1.6, 0.4, 0.05).Create().Get();
    for (let tries = 0; tries < 2500 && trees.length < 110; tries++) {
      const x = rand(-WORLD_SIZE * 0.45, WORLD_SIZE * 0.45);
      const z = rand(-WORLD_SIZE * 0.45, WORLD_SIZE * 0.45);
      if (Math.hypot(x, z) < 10) continue;
      const h = heightAt(x, z);
      if (h < 1.6 || h > 11) continue;
      const slope = Math.abs(heightAt(x + 1, z) - h) + Math.abs(heightAt(x, z + 1) - h);
      if (slope > 0.9) continue;
      if (trees.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < 9)) continue;
      trees.push({ x, z, h, s: rand(0.8, 1.35) });
    }
    for (let tries = 0; tries < 1500 && rocks.length < 50; tries++) {
      const x = rand(-WORLD_SIZE * 0.47, WORLD_SIZE * 0.47);
      const z = rand(-WORLD_SIZE * 0.47, WORLD_SIZE * 0.47);
      if (Math.hypot(x, z) < 10) continue;
      const h = heightAt(x, z);
      if (h < 0.3 || h > 16) continue;
      if (trees.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < 6)) continue;
      rocks.push({ x, z, h, s: rand(0.5, 1.3) });
    }

    const trunks = new THREE.InstancedMesh(this.assets.trunkGeo, this.assets.trunkMat, trees.length);
    const leaves = new THREE.InstancedMesh(this.assets.leafGeo, this.assets.leafMat, trees.length * 2);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const sVec = new THREE.Vector3();
    const leafColor = new THREE.Color();
    trees.forEach((t, i) => {
      m4.compose(new THREE.Vector3(t.x, t.h + 0.9 * t.s, t.z), q.setFromEuler(new THREE.Euler(0, rand(0, 6), 0)), sVec.setScalar(t.s));
      trunks.setMatrixAt(i, m4);
      for (let k = 0; k < 2; k++) {
        const sc = t.s * (1 - k * 0.3);
        m4.compose(new THREE.Vector3(t.x, t.h + (2.6 + k * 1.3) * t.s, t.z), q, sVec.set(sc, sc, sc));
        leaves.setMatrixAt(i * 2 + k, m4);
        leaves.setColorAt(i * 2 + k, leafColor.setHSL(0.3 + rand(-0.04, 0.05), 0.55, 0.3 + rand(-0.05, 0.08)));
      }
      L.bodies.push(this.addBody(treeShape, t.x, t.h + 1.2, t.z, Jolt.EMotionType_Static, LAYER_STATIC));
      // a 1x1 box around the trunk carves the navmesh
      const base = navPos.length / 3;
      const r = 0.6, y0 = t.h - 0.5, y1 = t.h + 3;
      navPos.push(
        t.x - r, y0, t.z - r, t.x + r, y0, t.z - r, t.x + r, y0, t.z + r, t.x - r, y0, t.z + r,
        t.x - r, y1, t.z - r, t.x + r, y1, t.z - r, t.x + r, y1, t.z + r, t.x - r, y1, t.z + r,
      );
      navIdx.push(
        base + 4, base + 6, base + 5, base + 4, base + 7, base + 6,
        base, base + 1, base + 5, base, base + 5, base + 4,
        base + 1, base + 2, base + 6, base + 1, base + 6, base + 5,
        base + 2, base + 3, base + 7, base + 2, base + 7, base + 6,
        base + 3, base, base + 4, base + 3, base + 4, base + 7,
      );
    });
    trunks.castShadow = leaves.castShadow = true;
    trunks.receiveShadow = leaves.receiveShadow = true;
    this.scene.add(trunks, leaves);
    L.objects.push(trunks, leaves);

    const rockMesh = new THREE.InstancedMesh(this.assets.rockGeo, this.assets.rockMat, rocks.length);
    rocks.forEach((r, i) => {
      m4.compose(new THREE.Vector3(r.x, r.h - r.s * 0.25, r.z), q.setFromEuler(new THREE.Euler(rand(0, 3), rand(0, 3), 0)), sVec.set(r.s * 1.2, r.s * 0.8, r.s));
      rockMesh.setMatrixAt(i, m4);
      const shape = new Jolt.SphereShapeSettings(r.s * 0.8).Create().Get();
      L.bodies.push(this.addBody(shape, r.x, r.h - r.s * 0.25, r.z, Jolt.EMotionType_Static, LAYER_STATIC));
    });
    rockMesh.castShadow = rockMesh.receiveShadow = true;
    this.scene.add(rockMesh);
    L.objects.push(rockMesh);

    // Recast navmesh (cs/ch in world units, the rest in voxels)
    const { success, navMesh, error } = generateSoloNavMesh(new Float32Array(navPos), new Uint32Array(navIdx), {
      cs: 0.35,
      ch: 0.2,
      walkableSlopeAngle: 40,
      walkableHeight: 8,
      walkableClimb: 4,
      walkableRadius: 2,
      maxEdgeLen: 24,
      maxSimplificationError: 1.3,
      minRegionArea: 12,
      mergeRegionArea: 24,
      maxVertsPerPoly: 6,
      detailSampleDist: 6,
      detailSampleMaxError: 0.5,
    });
    if (!success) throw new Error(`Navmesh generation failed: ${error}`);
    L.navMesh = navMesh;
    L.query = new NavMeshQuery(navMesh);
    L.crowd = new Crowd(navMesh, { maxAgents: 24, maxAgentRadius: 1.2 });
    L.navStats = { navTriangles: navIdx.length / 3 };

    // spawn point = closest navmesh point to the meadow
    const spawn = L.query.findClosestPoint({ x: 0, y: heightAt(0, 0), z: 0 }, { halfExtents: { x: 10, y: 10, z: 10 } });
    L.spawn = spawn.success ? spawn.point : { x: 0, y: heightAt(0, 0), z: 0 };

    const reachable = (p) => {
      const r = L.query.computePath(L.spawn, p);
      if (!r.success || !r.path.length) return false;
      const last = r.path[r.path.length - 1];
      return Math.hypot(last.x - p.x, last.z - p.z) < 1;
    };
    const randomReachable = (minDist, avoid = [], avoidDist = 0) => {
      for (let i = 0; i < 200; i++) {
        const { success: ok, randomPoint: p } = L.query.findRandomPoint();
        if (!ok) continue;
        if (Math.hypot(p.x - L.spawn.x, p.z - L.spawn.z) < minDist) continue;
        if (avoid.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < avoidDist)) continue;
        if (!reachable(p)) continue;
        return p;
      }
      return null;
    };

    // sparks
    const sparkCount = 8 + level * 2;
    const sparkPoints = [];
    for (let i = 0; i < sparkCount; i++) {
      const p = randomReachable(8, sparkPoints, 9);
      if (!p) continue;
      sparkPoints.push(p);
      const mesh = new THREE.Mesh(this.assets.sparkGeo, this.assets.sparkMat);
      mesh.position.set(p.x, p.y + 1.3, p.z);
      const beam = new THREE.Mesh(this.assets.beamGeo, this.assets.beamMat);
      beam.position.set(p.x, p.y + 7, p.z);
      this.scene.add(mesh, beam);
      L.objects.push(mesh, beam);
      L.sparks.push({ mesh, beam, base: p.y + 1.3, phase: Math.random() * 6, alive: true });
    }
    this.totalSparks = L.sparks.length;
    this.collected = 0;

    // shadow creatures (Recast crowd agents)
    const enemyCount = Math.min(14, 2 + level);
    const enemyPoints = [];
    for (let i = 0; i < enemyCount; i++) {
      const p = randomReachable(28, enemyPoints, 10);
      if (!p) continue;
      enemyPoints.push(p);
      const agent = L.crowd.addAgent(p, {
        radius: 0.8,
        height: 1.6,
        maxAcceleration: 14,
        maxSpeed: Math.min(7.2, 3.3 + level * 0.45),
        collisionQueryRange: 4,
        pathOptimizationRange: 12,
        separationWeight: 2.5,
      });
      const group = new THREE.Group();
      const body = new THREE.Mesh(this.assets.enemyGeo, this.assets.enemyMat);
      body.castShadow = true;
      group.add(body);
      for (const sx of [-0.3, 0.3]) {
        const eye = new THREE.Mesh(this.assets.eyeGeo, this.assets.eyeMat);
        eye.position.set(sx, 0.25, 0.72);
        group.add(eye);
        const horn = new THREE.Mesh(this.assets.hornGeo, this.assets.enemyMat);
        horn.position.set(sx * 1.6, 0.85, 0);
        horn.rotation.z = -sx * 1.2;
        group.add(horn);
      }
      group.position.set(p.x, p.y + 1, p.z);
      this.scene.add(group);
      L.objects.push(group);
      L.enemies.push({ agent, group, mode: 'wander', repath: 0, wanderTarget: null, phase: Math.random() * 6 });
    }

    // physics crates: a pyramid near spawn plus scattered stacks
    const crateShape = new Jolt.BoxShapeSettings(new Jolt.Vec3(0.5, 0.5, 0.5), 0.05).Create().Get();
    const addCrate = (x, y, z) => {
      const body = this.addBody(crateShape, x, y, z, Jolt.EMotionType_Dynamic, LAYER_MOVING, { friction: 0.7, restitution: 0.1 });
      const mesh = new THREE.Mesh(this.assets.crateGeo, this.assets.crateMat);
      mesh.castShadow = mesh.receiveShadow = true;
      this.scene.add(mesh);
      L.objects.push(mesh);
      L.bodies.push(body);
      L.crates.push({ body, mesh });
    };
    const pyramid = (cx, cz) => {
      const gy = heightAt(cx, cz);
      for (let row = 0; row < 3; row++) {
        for (let k = 0; k < 3 - row; k++) addCrate(cx + (k - (2 - row) / 2) * 1.05, gy + 0.6 + row * 1.02, cz);
      }
    };
    pyramid(L.spawn.x + 5, L.spawn.z + 6);
    for (let i = 0; i < 4; i++) {
      const p = randomReachable(14);
      if (p) pyramid(p.x, p.z);
    }

    // player
    this.respawnPlayer(true);
    this.levelTime = 0;
    this.invulnerable = 2;
    this.particles.clear();
    this.message = '';
    this.emitHud(true);
  }

  respawnPlayer(create = false) {
    const Jolt = this.Jolt;
    const L = this.level_;
    const s = L.spawn;
    if (create || !this.playerBody) {
      const shape = new Jolt.SphereShapeSettings(PLAYER_RADIUS).Create().Get();
      this.playerBody = this.addBody(shape, s.x, s.y + 2, s.z, Jolt.EMotionType_Dynamic, LAYER_MOVING, {
        friction: 1,
        restitution: 0.25,
        linearCast: true,
        angularDamping: 0.4,
      });
      this.playerBody.SetAllowSleeping(false);
      L.bodies.push(this.playerBody);
    } else {
      const id = this.playerBody.GetID();
      this.tmpRVec.Set(s.x, s.y + 2, s.z);
      this.bodyInterface.SetPositionAndRotation(id, this.tmpRVec, this.tmpQuat, Jolt.EActivation_Activate);
      this.tmpVec.Set(0, 0, 0);
      this.bodyInterface.SetLinearVelocity(id, this.tmpVec);
      this.bodyInterface.SetAngularVelocity(id, this.tmpVec);
    }
    this.prevVy = 0;
  }

  disposeLevel() {
    const L = this.level_;
    if (!L) return;
    const bi = this.bodyInterface;
    for (const body of L.bodies) {
      const id = body.GetID();
      bi.RemoveBody(id);
      bi.DestroyBody(id);
    }
    this.playerBody = null;
    for (const o of L.objects) {
      this.scene.remove(o);
      if (o.isInstancedMesh) o.dispose();
      if (o === L.objects[0]) {
        o.geometry.dispose();
        o.material.dispose();
      }
    }
    L.crowd?.destroy();
    L.query?.destroy();
    L.navMesh?.destroy();
    this.level_ = null;
  }

  // ------------------------------------------------------------------ input
  bindInput() {
    const el = this.renderer.domElement;
    this.onKeyDown = (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      if (k === ' ' && !this.input.keys.has(' ')) this.input.jumpQueued = true;
      if ((k === 'p' || k === 'escape') && !e.repeat) this.togglePause();
      this.input.keys.add(k);
    };
    this.onKeyUp = (e) => this.input.keys.delete(e.key.toLowerCase());
    this.onBlur = () => {
      this.input.keys.clear();
      if (this.state === 'playing') this.togglePause();
    };
    let dragging = null;
    this.onPointerDown = (e) => {
      if (e.pointerType === 'touch') return; // touch uses on-screen controls
      dragging = { x: e.clientX, y: e.clientY };
      el.setPointerCapture(e.pointerId);
      el.focus();
    };
    this.onPointerMove = (e) => {
      if (!dragging) return;
      this.camYaw -= (e.clientX - dragging.x) * 0.006;
      this.camPitch = THREE.MathUtils.clamp(this.camPitch + (e.clientY - dragging.y) * 0.004, 0.12, 1.2);
      dragging = { x: e.clientX, y: e.clientY };
    };
    this.onPointerUp = () => { dragging = null; };
    this.onWheel = (e) => {
      e.preventDefault();
      this.camDist = THREE.MathUtils.clamp(this.camDist + e.deltaY * 0.01, 7, 26);
    };
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    el.addEventListener('pointerdown', this.onPointerDown);
    el.addEventListener('pointermove', this.onPointerMove);
    el.addEventListener('pointerup', this.onPointerUp);
    el.addEventListener('wheel', this.onWheel, { passive: false });
  }

  rotateCamera(delta) {
    this.camYaw += delta;
  }

  // ------------------------------------------------------------------ flow
  setState(s) {
    this.state = s;
    this.emitHud(true);
  }

  start() {
    this.sfx.unlock();
    this.renderer.domElement.focus();
    if (this.state === 'ready') {
      this.score = 0;
      this.lives = 3;
      this.setState('playing');
    } else if (this.state === 'gameOver') {
      this.score = 0;
      this.lives = 3;
      this.setState('loading');
      this.buildLevel(1).then(() => !this.disposed && this.setState('playing'));
    } else if (this.state === 'levelComplete') {
      this.setState('loading');
      this.buildLevel(this.level + 1).then(() => !this.disposed && this.setState('playing'));
    } else if (this.state === 'paused') {
      this.setState('playing');
    }
  }

  togglePause() {
    if (this.state === 'playing') this.setState('paused');
    else if (this.state === 'paused') this.setState('playing');
  }

  toggleMute() {
    this.sfx.muted = !this.sfx.muted;
    this.emitHud(true);
    return this.sfx.muted;
  }

  emitHud(force = false) {
    if (!force && this.hudTimer > 0) return;
    this.hudTimer = 0.1;
    this.onHud({
      state: this.state,
      level: this.level,
      score: this.score,
      best: this.best,
      lives: this.lives,
      collected: this.collected,
      total: this.totalSparks,
      combo: this.combo,
      time: this.levelTime,
      message: this.message,
      muted: this.sfx.muted,
      stats: this.level_ ? { ...this.level_.navStats, enemies: this.level_.enemies.length } : null,
    });
  }

  loseLife(reason) {
    this.lives -= 1;
    this.combo = 0;
    this.message = reason;
    this.messageTimer = 1.8;
    this.sfx.hit();
    if (this.lives <= 0) {
      this.lives = 0;
      if (this.score > this.best) {
        this.best = this.score;
        writeBest(this.best);
      }
      this.sfx.lose();
      this.setState('gameOver');
    }
  }

  // ------------------------------------------------------------------ loop
  loop = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(this.clock.getDelta(), 1 / 30);
    this.time += dt;
    this.hudTimer -= dt;
    if (this.state === 'playing' && this.level_) this.update(dt);
    else if (this.level_ && this.playerBody) this.idle(dt);
    this.animateWorld(dt);
    this.composer.render();
  };

  idle(dt) {
    // slow orbit for menus
    if (this.state !== 'paused') {
      this.camYaw += dt * 0.12;
      this.updateCamera(dt, 0.04, 30, 0.62);
    } else {
      this.updateCamera(dt, 0.04);
    }
  }

  update(dt) {
    const Jolt = this.Jolt;
    const L = this.level_;
    const bi = this.bodyInterface;
    const id = this.playerBody.GetID();
    this.levelTime += dt;
    this.invulnerable = Math.max(0, this.invulnerable - dt);
    this.comboTimer -= dt;
    if (this.comboTimer <= 0) this.combo = 0;
    if (this.messageTimer > 0) {
      this.messageTimer -= dt;
      if (this.messageTimer <= 0) this.message = '';
    }

    // --- input → desired direction relative to camera
    const k = this.input.keys;
    let ix = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0);
    let iz = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0);
    ix += this.input.joyX;
    iz += this.input.joyY;
    if (k.has('q')) this.camYaw += dt * 2.2;
    if (k.has('e')) this.camYaw -= dt * 2.2;
    const len = Math.hypot(ix, iz);
    if (len > 1) { ix /= len; iz /= len; }
    const fx = -Math.sin(this.camYaw), fz = -Math.cos(this.camYaw);
    const rx = -fz, rz = fx;
    const dx = fx * iz + rx * ix;
    const dz = fz * iz + rz * ix;

    // --- player physics
    const p = this.playerBody.GetPosition();
    const px = p.GetX(), py = p.GetY(), pz = p.GetZ();
    const v = this.playerBody.GetLinearVelocity();
    let vx = v.GetX(), vy = v.GetY(), vz = v.GetZ();
    const ground = L.heightAt(px, pz);
    const grounded = py - PLAYER_RADIUS - ground < 0.45 || (Math.abs(vy) < 0.25 && Math.abs(this.prevVy) < 0.25);
    this.prevVy = vy;
    const maxSpeed = k.has('shift') ? 13 : 10;
    const accel = grounded ? 7 : 2.2;
    const blend = Math.min(1, accel * dt);
    if (len > 0.05) {
      vx += (dx * maxSpeed - vx) * blend;
      vz += (dz * maxSpeed - vz) * blend;
    } else if (grounded) {
      vx *= 1 - Math.min(1, 1.8 * dt);
      vz *= 1 - Math.min(1, 1.8 * dt);
    }
    if (this.input.jumpQueued && grounded) {
      vy = 10.5;
      this.sfx.jump();
      this.particles.emit({ x: px, y: py - PLAYER_RADIUS, z: pz, count: 18, speed: 4, color: 0xffffff, size: 0.35, life: 0.5, gravity: 6, up: 1 });
    }
    this.input.jumpQueued = false;
    this.tmpVec.Set(vx, vy, vz);
    bi.SetLinearVelocity(id, this.tmpVec);
    // visual roll that matches movement
    this.tmpVec.Set(vz / PLAYER_RADIUS, 0, -vx / PLAYER_RADIUS);
    if (grounded) bi.SetAngularVelocity(id, this.tmpVec);

    this.jolt.Step(dt, dt > 1 / 55 ? 2 : 1);

    // --- sync
    const np = this.playerBody.GetPosition();
    const nr = this.playerBody.GetRotation();
    this.playerMesh.position.set(np.GetX(), np.GetY(), np.GetZ());
    this.playerMesh.quaternion.set(nr.GetX(), nr.GetY(), nr.GetZ(), nr.GetW());
    this.playerMesh.visible = this.invulnerable <= 0 || Math.floor(this.time * 12) % 2 === 0;
    for (const c of L.crates) {
      const cp = c.body.GetPosition();
      const cr = c.body.GetRotation();
      c.mesh.position.set(cp.GetX(), cp.GetY(), cp.GetZ());
      c.mesh.quaternion.set(cr.GetX(), cr.GetY(), cr.GetZ(), cr.GetW());
    }
    const P = this.playerMesh.position;
    const speed = Math.hypot(vx, vz);
    if (speed > 6 && Math.random() < speed / 25) {
      this.particles.emit({ x: P.x, y: P.y, z: P.z, count: 1, speed: 0.4, color: 0x7df9ff, size: 0.5, life: 0.7, drag: 2, radius: 0.5 });
    }

    // --- fell in the sea
    if (P.y < -0.6) {
      this.sfx.splash();
      this.particles.emit({ x: P.x, y: 0.1, z: P.z, count: 50, speed: 6, up: 5, color: 0xbff6ff, size: 0.5, life: 1, gravity: 14 });
      this.loseLife('נפלת למים! 🌊');
      if (this.state === 'playing') {
        this.respawnPlayer();
        this.invulnerable = 2;
      }
      return;
    }

    // --- sparks
    let nearest = null;
    let nearestD = Infinity;
    for (const s of L.sparks) {
      if (!s.alive) continue;
      const d = s.mesh.position.distanceTo(P);
      if (d < 1.9) {
        s.alive = false;
        s.mesh.visible = false;
        s.beam.visible = false;
        this.collected += 1;
        this.combo = this.comboTimer > 0 ? this.combo + 1 : 1;
        this.comboTimer = 6;
        this.score += 100 * this.combo;
        this.sfx.collect(this.combo);
        const sp = s.mesh.position;
        this.particles.emit({ x: sp.x, y: sp.y, z: sp.z, count: 90, speed: 9, color: 0xffd54a, size: 0.55, life: 1.1, gravity: 4, drag: 2 });
        this.particles.emit({ x: sp.x, y: sp.y, z: sp.z, count: 30, speed: 3, up: 3, color: 0xffffff, size: 0.35, life: 1.5, gravity: -1 });
        if (this.collected >= this.totalSparks) {
          const timeBonus = Math.max(0, Math.round(300 - this.levelTime)) * 5;
          this.score += timeBonus + this.lives * 150;
          if (this.score > this.best) {
            this.best = this.score;
            writeBest(this.best);
          }
          this.message = `בונוס זמן \u200E+${timeBonus}`;
          this.sfx.win();
          this.setState('levelComplete');
          return;
        }
      } else if (d < nearestD) {
        nearestD = d;
        nearest = s;
      }
    }
    if (nearest) {
      const t = nearest.mesh.position;
      this.arrow.visible = true;
      this.arrow.position.set(P.x, P.y + 2.1 + Math.sin(this.time * 4) * 0.12, P.z);
      this.arrow.lookAt(t.x, P.y + 2.1, t.z);
    } else {
      this.arrow.visible = false;
    }

    // --- shadow creatures
    const onLand = P.y > 0.4;
    const chaseRange = 20 + this.level * 2;
    for (const e of L.enemies) {
      const ap = e.agent.position();
      const dist = Math.hypot(ap.x - P.x, ap.z - P.z);
      e.repath -= dt;
      if (onLand && dist < chaseRange) {
        if (e.mode !== 'chase') {
          e.mode = 'chase';
          this.particles.emit({ x: ap.x, y: ap.y + 2.2, z: ap.z, count: 12, speed: 2, color: 0xff4fd8, size: 0.4, life: 0.6 });
        }
        if (e.repath <= 0) {
          const target = L.query.findClosestPoint({ x: P.x, y: P.y - PLAYER_RADIUS, z: P.z }, { halfExtents: { x: 2, y: 4, z: 2 } });
          if (target.success) e.agent.requestMoveTarget(target.point);
          e.repath = 0.25;
        }
      } else {
        e.mode = 'wander';
        const reached = e.wanderTarget && Math.hypot(ap.x - e.wanderTarget.x, ap.z - e.wanderTarget.z) < 2;
        if (!e.wanderTarget || reached || e.repath < -6) {
          const r = L.query.findRandomPointAroundCircle(ap, 18);
          if (r.success) {
            e.wanderTarget = r.randomPoint;
            e.agent.requestMoveTarget(r.randomPoint);
          }
          e.repath = 0;
        }
      }
      if (dist < 1.6 && Math.abs(ap.y + 1 - P.y) < 2 && this.invulnerable <= 0) {
        // knock the player away
        const nx = (P.x - ap.x) / (dist || 1), nz = (P.z - ap.z) / (dist || 1);
        this.tmpVec.Set(nx * 14, 8, nz * 14);
        bi.SetLinearVelocity(id, this.tmpVec);
        this.invulnerable = 2;
        this.particles.emit({ x: P.x, y: P.y, z: P.z, count: 60, speed: 8, color: 0xc026d3, size: 0.5, life: 0.8, gravity: 3 });
        this.loseLife('יצור צל תפס אותך! 👾');
        if (this.state !== 'playing') return;
      }
    }
    L.crowd.update(dt);
    for (const e of L.enemies) {
      const ap = e.agent.interpolatedPosition;
      const vel = e.agent.velocity();
      const bob = Math.sin(this.time * 5 + e.phase) * 0.18;
      e.group.position.set(ap.x, ap.y + 1.05 + bob, ap.z);
      if (Math.hypot(vel.x, vel.z) > 0.3) {
        const targetYaw = Math.atan2(vel.x, vel.z);
        let dy = targetYaw - e.group.rotation.y;
        dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        e.group.rotation.y += dy * Math.min(1, dt * 8);
      }
      const sc = e.mode === 'chase' ? 1.12 : 1;
      e.group.scale.setScalar(sc + Math.sin(this.time * 9 + e.phase) * 0.04);
      if (Math.random() < 0.35) {
        this.particles.emit({ x: ap.x, y: ap.y + 0.8, z: ap.z, count: 1, speed: 0.5, up: 0.8, color: e.mode === 'chase' ? 0xff4fd8 : 0x8b5cf6, size: 0.6, life: 0.9, radius: 0.5 });
      }
    }

    this.updateCamera(dt, 0.12);
    this.emitHud();
  }

  updateCamera(dt, follow, dist = this.camDist, pitch = this.camPitch) {
    const P = this.playerMesh.position;
    const L = this.level_;
    const cx = P.x + Math.sin(this.camYaw) * Math.cos(pitch) * dist;
    const cz = P.z + Math.cos(this.camYaw) * Math.cos(pitch) * dist;
    let cy = P.y + Math.sin(pitch) * dist + 1.5;
    if (L) cy = Math.max(cy, L.heightAt(cx, cz) + 1.5, 1);
    const t = 1 - Math.pow(follow * 0.001, dt);
    this.camera.position.lerp(new THREE.Vector3(cx, cy, cz), Math.min(1, t));
    this.camera.lookAt(P.x, P.y + 1, P.z);
    this.playerLight.position.set(P.x, P.y + 1.2, P.z);
    this.sun.position.set(P.x + this.sunDir.x * 80, P.y + this.sunDir.y * 80, P.z + this.sunDir.z * 80);
    this.sun.target.position.copy(P);
  }

  animateWorld(dt) {
    const L = this.level_;
    if (L) {
      for (const s of L.sparks) {
        if (!s.alive) continue;
        s.mesh.rotation.y += dt * 2.2;
        s.mesh.position.y = s.base + Math.sin(this.time * 2.5 + s.phase) * 0.25;
        s.beam.material.opacity = 0.14 + Math.sin(this.time * 3 + s.phase) * 0.05;
      }
      // ambient fireflies around the player
      if (Math.random() < 0.5) {
        const P = this.playerMesh.position;
        const x = P.x + rand(-25, 25), z = P.z + rand(-25, 25);
        const h = L.heightAt(x, z);
        if (h > 0.5) this.particles.emit({ x, y: h + rand(0.5, 3), z, count: 1, speed: 0.5, up: 0.3, color: 0xfff3a0, size: 0.35, life: 3, drag: 0.5 });
      }
    }
    this.water.position.y = Math.sin(this.time * 0.8) * 0.06;
    for (const c of this.clouds.children) {
      c.position.x += c.userData.speed * dt;
      if (c.position.x > 240) c.position.x = -240;
    }
    this.particles.update(dt);
  }

  // ------------------------------------------------------------------ cleanup
  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    this.resizeObserver?.disconnect();
    if (this.Jolt && this.jolt) {
      this.disposeLevel();
      this.Jolt.destroy(this.tmpVec);
      this.Jolt.destroy(this.tmpRVec);
      this.Jolt.destroy(this.tmpQuat);
      this.Jolt.destroy(this.jolt);
    }
    this.sfx.dispose();
    this.particles?.dispose();
    this.scene?.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((m) => { m.map?.dispose(); m.dispose(); });
      }
    });
    Object.values(this.assets || {}).forEach((a) => { a.map?.dispose(); a.dispose?.(); });
    this.composer?.dispose();
    this.renderer?.dispose();
    this.renderer?.domElement.remove();
  }
}
