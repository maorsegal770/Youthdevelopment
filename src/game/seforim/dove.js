// The dove that shows the hero the way: a small procedural bird (no model file) with flapping
// wings, a gliding pose and a landed pose. Movement and the route are decided by the game;
// this file only builds the bird and animates its body.
import * as THREE from 'three';

function wingGeometry() {
  // a rounded wing outline, root at x = 0, tip at x = 0.5
  const s = new THREE.Shape();
  s.moveTo(0, 0.07);
  s.bezierCurveTo(0.18, 0.11, 0.38, 0.1, 0.52, 0.02);
  s.lineTo(0.47, -0.03);
  s.lineTo(0.42, -0.02);
  s.lineTo(0.38, -0.07);
  s.lineTo(0.32, -0.06);
  s.lineTo(0.27, -0.11);
  s.lineTo(0.2, -0.09);
  s.bezierCurveTo(0.12, -0.12, 0.04, -0.1, 0, -0.07);
  s.closePath();
  const g = new THREE.ShapeGeometry(s, 6);
  g.rotateX(-Math.PI / 2); // lie flat, the long side across the bird
  return g;
}

export function createDove() {
  const white = new THREE.MeshStandardMaterial({ color: 0xf8f7f2, roughness: 0.75, emissive: 0xfff3d0, emissiveIntensity: 0.18 });
  const grey = new THREE.MeshStandardMaterial({ color: 0xd9dbe0, roughness: 0.8, side: THREE.DoubleSide, emissive: 0xfff3d0, emissiveIntensity: 0.12 });
  const beakMat = new THREE.MeshStandardMaterial({ color: 0xe8a07a, roughness: 0.6 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x111111 });

  const group = new THREE.Group(); // position and heading (faces +z)
  const body = new THREE.Group(); // bob and tilt
  group.add(body);

  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), white);
  torso.scale.set(1, 0.95, 1.75);
  body.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.068, 14, 10), white);
  head.position.set(0, 0.08, 0.15);
  body.add(head);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.06, 8), beakMat);
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, 0.07, 0.235);
  body.add(beak);
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 6), eyeMat);
    eye.position.set(sx * 0.045, 0.1, 0.19);
    body.add(eye);
  }
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.2, 4, 1, true), grey);
  tail.rotation.x = -Math.PI / 2;
  tail.scale.set(1.3, 0.25, 1);
  tail.position.set(0, 0.01, -0.24);
  body.add(tail);

  const wg = wingGeometry();
  const wings = [];
  for (const sx of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(sx * 0.06, 0.05, 0.02);
    const w = new THREE.Mesh(wg, grey);
    w.scale.x = sx;
    w.castShadow = true;
    pivot.add(w);
    body.add(pivot);
    wings.push({ pivot, side: sx });
  }
  torso.castShadow = true;

  group.scale.setScalar(1.7);
  let phase = Math.random() * 6;

  return {
    group,
    /** mode: 'flap' (flying, climbing), 'glide', 'perch' (landed). */
    animate(dt, mode, t) {
      if (mode === 'perch') {
        // wings folded along the body, a little head bob
        for (const w of wings) {
          w.pivot.rotation.set(0, w.side * 1.4, w.side * 0.2);
          w.pivot.scale.setScalar(0.62); // folded: tucked along the back
        }
        body.position.y = 0.12;
        body.rotation.x = -0.15 + Math.sin(t * 3) * 0.04;
        head.position.y = 0.08 + Math.max(0, Math.sin(t * 5)) * 0.015;
        return;
      }
      head.position.y = 0.08;
      phase += dt * (mode === 'flap' ? 15 : 3);
      const a = mode === 'flap' ? Math.sin(phase) * 0.85 : Math.sin(phase) * 0.1 + 0.08;
      for (const w of wings) { w.pivot.rotation.set(0, 0, w.side * a); w.pivot.scale.setScalar(1); }
      body.position.y = mode === 'flap' ? -Math.sin(phase) * 0.03 : 0;
      body.rotation.x = 0.05;
    },
    dispose() {
      group.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
      for (const m of [white, grey, beakMat, eyeMat]) m.dispose();
    },
  };
}
