// Lightweight GPU-point particle system for bursts, trails and fireflies.
import * as THREE from 'three';

const VERT = /* glsl */`
  attribute float size;
  attribute float alpha;
  attribute vec3 tint;
  varying vec3 vTint;
  varying float vAlpha;
  uniform float uScale;
  void main() {
    vTint = tint;
    vAlpha = alpha;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = size * uScale / max(0.1, -mv.z);
    gl_Position = projectionMatrix * mv;
  }
`;

const FRAG = /* glsl */`
  varying vec3 vTint;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.0, d);
    a *= a;
    if (a * vAlpha < 0.003) discard;
    gl_FragColor = vec4(vTint * (1.0 + a * 1.5), a * vAlpha);
  }
`;

export class ParticleSystem {
  constructor(capacity = 4000) {
    this.capacity = capacity;
    this.count = 0;
    this.pos = new Float32Array(capacity * 3);
    this.vel = new Float32Array(capacity * 3);
    this.col = new Float32Array(capacity * 3);
    this.size = new Float32Array(capacity);
    this.baseSize = new Float32Array(capacity);
    this.alpha = new Float32Array(capacity);
    this.life = new Float32Array(capacity);
    this.maxLife = new Float32Array(capacity);
    this.gravity = new Float32Array(capacity);
    this.drag = new Float32Array(capacity);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('tint', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setDrawRange(0, 0);
    this.geometry = geo;
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: { uScale: { value: 300 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(geo, this.material);
    this.points.frustumCulled = false;
  }

  setViewportHeight(px) {
    this.material.uniforms.uScale.value = px * 0.5;
  }

  emit({ x, y, z, count = 20, speed = 4, spread = 1, up = 0, color = 0xffffff, colorVar = 0.15, size = 0.4, life = 1, gravity = 0, drag = 1.5, radius = 0 }) {
    const c = new THREE.Color(color);
    for (let n = 0; n < count; n++) {
      if (this.count >= this.capacity) return;
      const i = this.count++;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      const s = speed * (0.4 + Math.random() * 0.6);
      const dx = Math.sin(ph) * Math.cos(th), dy = Math.cos(ph), dz = Math.sin(ph) * Math.sin(th);
      this.pos[i * 3] = x + dx * radius;
      this.pos[i * 3 + 1] = y + dy * radius;
      this.pos[i * 3 + 2] = z + dz * radius;
      this.vel[i * 3] = dx * s * spread;
      this.vel[i * 3 + 1] = dy * s * spread + up;
      this.vel[i * 3 + 2] = dz * s * spread;
      const v = 1 + (Math.random() * 2 - 1) * colorVar;
      this.col[i * 3] = c.r * v;
      this.col[i * 3 + 1] = c.g * v;
      this.col[i * 3 + 2] = c.b * v;
      this.baseSize[i] = size * (0.6 + Math.random() * 0.8);
      this.maxLife[i] = this.life[i] = life * (0.6 + Math.random() * 0.6);
      this.gravity[i] = gravity;
      this.drag[i] = drag;
    }
  }

  update(dt) {
    let i = 0;
    while (i < this.count) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.kill(i);
        continue;
      }
      const d = Math.max(0, 1 - this.drag[i] * dt);
      const o = i * 3;
      this.vel[o] *= d;
      this.vel[o + 1] = this.vel[o + 1] * d - this.gravity[i] * dt;
      this.vel[o + 2] *= d;
      this.pos[o] += this.vel[o] * dt;
      this.pos[o + 1] += this.vel[o + 1] * dt;
      this.pos[o + 2] += this.vel[o + 2] * dt;
      const t = this.life[i] / this.maxLife[i];
      this.alpha[i] = Math.min(1, t * 2.5) * Math.min(1, (1 - t) * 10);
      this.size[i] = this.baseSize[i] * (0.4 + 0.6 * t);
      i++;
    }
    const g = this.geometry;
    g.attributes.position.needsUpdate = true;
    g.attributes.tint.needsUpdate = true;
    g.attributes.size.needsUpdate = true;
    g.attributes.alpha.needsUpdate = true;
    g.setDrawRange(0, this.count);
  }

  kill(i) {
    const last = --this.count;
    if (i === last) return;
    const copy3 = (arr) => {
      arr[i * 3] = arr[last * 3];
      arr[i * 3 + 1] = arr[last * 3 + 1];
      arr[i * 3 + 2] = arr[last * 3 + 2];
    };
    copy3(this.pos); copy3(this.vel); copy3(this.col);
    this.size[i] = this.size[last];
    this.baseSize[i] = this.baseSize[last];
    this.alpha[i] = this.alpha[last];
    this.life[i] = this.life[last];
    this.maxLife[i] = this.maxLife[last];
    this.gravity[i] = this.gravity[last];
    this.drag[i] = this.drag[last];
  }

  clear() {
    this.count = 0;
    this.geometry.setDrawRange(0, 0);
  }

  dispose() {
    this.geometry.dispose();
    this.material.dispose();
  }
}
