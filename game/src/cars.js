// Car meshes: six silhouettes, one per body style.
// One job: turn a car definition into a recognisable 3D car group.
//
// v1.7: bodies are no longer stacks of 90-degree boxes. Each body is a 2D
// side profile extruded across the car (ExtrudeGeometry, small bevel, so
// the hood / windshield / roof / tail read as ONE sloped shape), with a
// separate glossy-glass greenhouse, wheel-arch fenders, detailed wheels
// (tyre + rim + 5 spokes), mirrors, bumpers and shaped lamps. Bounding
// boxes stay the v1.6a ones — physics never reads the mesh (fixed s/d
// constants in ai.js), so handling, camera and game times cannot change.

import * as THREE from 'three';

// Soft radial glow (headlight halos). Local copy — no new files.
function glowTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 2, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
let _glowTex = null;

// Shared materials — one instance per kind, reused by all 12 cars.
let _mats = null;
function materials(color) {
  if (!_mats) {
    _mats = {
      trim: new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.55, metalness: 0.35, envMapIntensity: 0.5 }),
      glass: new THREE.MeshStandardMaterial({ color: 0x0a1218, roughness: 0.12, metalness: 0.9, envMapIntensity: 1.4 }),
      lampW: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff6d8, emissiveIntensity: 1.4, roughness: 0.3 }),
      lampR: new THREE.MeshStandardMaterial({ color: 0xff2222, emissive: 0xff2222, emissiveIntensity: 1.2, roughness: 0.3 }),
      tyre: new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.9, metalness: 0.1, envMapIntensity: 0.4 }),
      rim: new THREE.MeshStandardMaterial({ color: 0xbbbbbb, roughness: 0.35, metalness: 0.8, envMapIntensity: 0.8 }),
      spoke: new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.5, metalness: 0.6 }),
    };
  }
  return _mats;
}
function paint(color) {
  // v1.6: envMapIntensity so paint reflects the procedural sky (Forza).
  return new THREE.MeshStandardMaterial({ color, roughness: 0.32, metalness: 0.55, envMapIntensity: 0.9 });
}

function box(w, h, d, color, x = 0, y = 0, z = 0, roughness = 0.35) {
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.55, envMapIntensity: 0.9 }),
  );
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

function cyl(rt, rb, h, color, x = 0, y = 0, z = 0, rotZ = Math.PI / 2) {
  const m = new THREE.Mesh(
    new THREE.CylinderGeometry(rt, rb, h, 18),
    new THREE.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0.1, envMapIntensity: 0.4 }),
  );
  m.rotation.z = rotZ;
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

// Side profile -> solid body. pts are [u, v] (u = length, front +, v =
// height); an entry ['q', cx, cy, u, v] is a quadratic curve to (u, v).
// The shape is extruded across the car width with a small bevel, then
// rotated so shape-X becomes world-Z (cars face +Z). Profile points are
// drawn ~0.03 inside the v1.6a extents so the bevel lands ON them.
function extrude(pts, width, mat, bevel = 0.04) {
  const sh = new THREE.Shape();
  sh.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i];
    if (p[0] === 'q') sh.quadraticCurveTo(p[1], p[2], p[3], p[4]);
    else sh.lineTo(p[0], p[1]);
  }
  sh.closePath();
  const depth = Math.max(0.1, width - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(sh, {
    depth, steps: 1, bevelEnabled: true,
    bevelThickness: bevel, bevelSize: bevel * 0.8, bevelSegments: 2, curveSegments: 8,
  });
  const m = new THREE.Mesh(geo, mat);
  m.rotation.y = -Math.PI / 2;
  m.position.x = depth / 2;
  m.castShadow = true;
  return m;
}

// Half-torus wheel arch, standing in the wheel plane (YZ), opening down.
function fender(g, x, y, z, r, mat, tube = 0.07) {
  const m = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 8, 14, Math.PI), mat);
  m.rotation.y = Math.PI / 2;
  m.position.set(x, y, z);
  m.castShadow = true;
  g.add(m);
}

// Tyre + rim disc + 5 spokes on the outer face, per wheel.
function wheels(g, y, zFront, zBack, r, w) {
  const M = materials();
  for (const [x, z] of [[-0.95, zFront], [0.95, zFront], [-0.95, zBack], [0.95, zBack]]) {
    const tyre = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 18), M.tyre);
    tyre.rotation.z = Math.PI / 2;
    tyre.position.set(x, y, z);
    tyre.castShadow = true;
    g.add(tyre);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.62, r * 0.62, w + 0.03, 18), M.rim);
    hub.rotation.z = Math.PI / 2;
    hub.position.set(x, y, z);
    g.add(hub);
    const side = Math.sign(x);
    for (let k = 0; k < 5; k++) {
      const sp = new THREE.Mesh(new THREE.BoxGeometry(0.04, r * 1.05, 0.13), M.spoke);
      sp.position.set(x + side * (w / 2 + 0.015), y, z);
      sp.rotation.x = (k / 5) * Math.PI * 2;
      g.add(sp);
    }
  }
}

function mirrors(g, halfW, y, z) {
  const M = materials();
  for (const s of [-1, 1]) {
    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.04), M.trim);
    stalk.position.set(s * (halfW + 0.07), y, z);
    g.add(stalk);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.13, 0.2), M.trim);
    head.position.set(s * (halfW + 0.18), y + 0.02, z);
    head.castShadow = true;
    g.add(head);
  }
}

function bumper(g, z, w, y) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.16, 0.14), materials().trim);
  m.position.set(0, y, z);
  m.castShadow = true;
  g.add(m);
}

// Rounded rear fascia panel (faces -Z): a dark slab with bevelled edges that
// breaks the flat extruded tail into a shaped face — the tail reads as a
// designed rear, not a slab. Geometry spans z -0.02..0.08 from its plane.
function roundedPanel(w, h, r, mat) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2 + r, -h / 2);
  s.lineTo(w / 2 - r, -h / 2);
  s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
  s.lineTo(w / 2, h / 2 - r);
  s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
  s.lineTo(-w / 2 + r, h / 2);
  s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
  s.lineTo(-w / 2, -h / 2 + r);
  s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.06, steps: 1, bevelEnabled: true,
    bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2, curveSegments: 6,
  });
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  return m;
}

// Dark rounded fascia across the rear face; lamps mount proud of it so red
// reads on dark instead of red-on-red. Positioned to embed 0.05 into the
// body face and protrude 0.05 behind it (inside the existing mesh extents).
function fascia(g, z, w, y, h) {
  const m = roundedPanel(w, h, 0.08, materials().trim);
  m.position.set(0, y, z - 0.03);
  g.add(m);
}

// Round rear bumper bar (axis X) — a tube, not a flat box.
function rearBumper(g, z, w, y) {
  const m = new THREE.Mesh(
    new THREE.CylinderGeometry(0.13, 0.13, w, 16),
    materials().trim,
  );
  m.rotation.z = Math.PI / 2;
  m.position.set(0, y, z);
  m.castShadow = true;
  g.add(m);
}

// Two front lamps (white) + two tail lamps (red), flanking the centre.
function lamps(g, y, zF, zB, w) {
  const M = materials();
  for (const s of [-1, 1]) {
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.13, 0.08), M.lampW);
    f.position.set(s * w * 0.32, y, zF);
    g.add(f);
    const r = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.13, 0.08), M.lampR);
    r.position.set(s * w * 0.32, y, zB);
    g.add(r);
  }
}

// Cars face +Z. Lengths differ per silhouette so the field reads at a glance.
export function buildCarMesh(def) {
  const g = new THREE.Group();
  const c = def.color;
  const M = materials(c);
  const dark = new THREE.Color(c).multiplyScalar(0.55).getHex();
  const paintMat = paint(c);

  if (def.body === 'gt') {
    // Low, wide supercar: extruded wedge body, glass canopy, rear wing.
    const L = 4.6;
    g.add(extrude([
      [2.27, 0.20], [2.27, 0.42], ['q', 1.55, 0.52, 0.55, 0.57],
      [-0.10, 0.57], [-1.60, 0.60], [-2.27, 0.60], [-2.27, 0.20],
    ], 2.0, paintMat));
    g.add(extrude([ // glass canopy: sloped windshield, roof, fast rear glass
      [0.55, 0.55], [0.30, 0.62], [-0.20, 0.90], [-0.90, 0.90],
      [-1.45, 0.68], [-1.45, 0.55],
    ], 1.5, M.glass, 0.03));
    g.add(extrude([ // v1.8 roof cap: body-colour shell hugging the canopy top
      // line — the roof no longer mirrors the sunset sky white from behind
      // and above; side glass below the cap is untouched.
      [0.30, 0.63], [-0.20, 0.91], [-0.90, 0.91], [-1.45, 0.69],
      [-1.45, 0.63], [-0.90, 0.85], [-0.20, 0.85], [0.30, 0.57],
    ], 1.5, paintMat, 0.02));
    g.add(box(1.9, 0.06, 0.5, dark, 0, 0.95, -2.1)); // wing
    g.add(box(0.12, 0.3, 0.12, dark, -0.8, 0.78, -2.1));
    g.add(box(0.12, 0.3, 0.12, dark, 0.8, 0.78, -2.1));
    g.add(box(1.9, 0.14, 0.3, 0xffffff, 0, 0.35, 2.28)); // light bar
    g.add(box(1.9, 0.08, 0.25, 0x16181c, 0, 0.16, 2.26)); // front splitter
    for (const s of [-1, 1]) g.add(box(0.08, 0.1, 3.6, 0x16181c, s * 0.98, 0.2, 0)); // skirts
    for (const s of [-1, 1]) for (const z of [1.55, -1.55]) fender(g, s * 0.96, 0.36, z, 0.42, paintMat);
    mirrors(g, 1.0, 0.72, 0.35);
    fascia(g, -2.3, 1.7, 0.40, 0.38);
    lamps(g, 0.42, 2.3, -2.39, 1.9);
    bumper(g, 2.3, 1.85, 0.3);
    rearBumper(g, -2.3, 1.85, 0.28);
    wheels(g, 0.36, 1.55, -1.55, 0.36, 0.3);
    g.userData.length = L;
  } else if (def.body === 'rally') {
    // Tall hatch: upright extruded body, tall glasshouse, roof rack, flaps.
    const L = 4.0;
    g.add(extrude([
      [1.97, 0.24], [1.97, 0.70], [1.05, 0.84], [0.45, 0.88],
      [-0.25, 0.88], [-1.35, 0.92], [-1.97, 0.95], [-1.97, 0.24],
    ], 1.9, paintMat));
    g.add(extrude([
      [0.45, 0.86], [0.10, 0.95], [-0.30, 1.36], [-1.25, 1.36],
      [-1.75, 1.02], [-1.75, 0.86],
    ], 1.55, M.glass, 0.03));
    g.add(extrude([ // v1.8 roof cap: body-colour shell over the glass roof
      [0.10, 0.96], [-0.30, 1.37], [-1.25, 1.37], [-1.75, 1.03],
      [-1.75, 0.97], [-1.25, 1.31], [-0.30, 1.31], [0.10, 0.90],
    ], 1.55, paintMat, 0.02));
    g.add(box(1.5, 0.08, 1.8, 0x222222, 0, 1.46, -0.2)); // roof rack
    g.add(box(0.5, 0.12, 0.6, dark, 0, 0.9, 1.3)); // hood scoop
    g.add(box(1.86, 0.3, 0.12, 0xffffff, 0, 0.5, 2.0)); // front lamps
    g.add(box(1.86, 0.22, 0.1, 0xff2222, 0, 0.62, -2.12));
    for (const s of [-1, 1]) for (const z of [0.93, -1.87]) // mud flaps
      g.add(box(0.34, 0.3, 0.04, 0x16181c, s * 0.8, 0.3, z));
    for (const s of [-1, 1]) for (const z of [1.4, -1.4]) fender(g, s * 0.93, 0.42, z, 0.48, paintMat);
    fascia(g, -2.0, 1.6, 0.52, 0.4);
    mirrors(g, 0.95, 1.0, 0.3);
    bumper(g, 2.02, 1.75, 0.32);
    rearBumper(g, -2.02, 1.75, 0.28);
    wheels(g, 0.42, 1.4, -1.4, 0.42, 0.34);
    g.userData.length = L;
  } else if (def.body === 'openwheel') {
    // Open-wheel single seater: narrow dart body, sidepods, halo, big wings.
    const L = 4.4;
    g.add(extrude([
      [2.17, 0.26], [2.17, 0.48], [0.9, 0.60], [0.2, 0.62],
      [-1.0, 0.60], [-2.17, 0.54], [-2.17, 0.26],
    ], 1.1, paintMat));
    for (const s of [-1, 1]) // sidepods
      g.add(box(0.42, 0.32, 1.7, c, s * 0.72, 0.42, -0.3));
    g.add(box(0.7, 0.12, 1.0, 0x16181c, 0, 0.62, -0.5)); // cockpit opening
    g.add(box(0.5, 0.3, 0.5, 0x16181c, 0, 0.72, -0.6)); // seat + headrest
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 }));
    helmet.position.set(0, 1.05, -0.5); g.add(helmet);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.045, 8, 16, Math.PI),
      new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.4, metalness: 0.6 }));
    halo.rotation.x = Math.PI / 2; // ring in XZ plane, arc over the front
    halo.position.set(0, 1.0, -0.5);
    g.add(halo);
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.4, 0.03), M.glass);
    shield.position.set(0, 0.92, 0.08);
    shield.rotation.x = -0.45; // sloped windscreen ahead of the helmet
    g.add(shield);
    g.add(box(2.2, 0.08, 0.55, dark, 0, 0.85, -2.15)); // rear wing
    for (const s of [-1, 1]) g.add(box(0.04, 0.35, 0.5, dark, s * 1.05, 0.72, -2.15)); // endplates
    g.add(box(2.0, 0.06, 0.4, c, 0, 0.28, 2.2)); // front wing
    for (const s of [-1, 1]) g.add(box(0.04, 0.25, 0.4, c, s * 0.95, 0.22, 2.2)); // endplates
    g.add(box(1.0, 0.06, 4.2, 0x16181c, 0, 0.2, 0)); // floor / diffuser
    fascia(g, -2.2, 0.9, 0.40, 0.24);
    const rain = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 0.06), M.lampR);
    rain.position.set(0, 0.40, -2.29); // F1 rain light on the fascia
    g.add(rain);
    wheels(g, 0.4, 1.6, -1.6, 0.4, 0.42);
    g.userData.length = L;
  } else if (def.body === 'pickup') {
    // Pickup truck: slab body, sloped-windshield cab, open bed + roll bar.
    const L = 4.6;
    g.add(extrude([
      [2.27, 0.28], [2.27, 0.72], [1.2, 0.80], [0.2, 0.82],
      [-0.4, 0.82], [-2.27, 0.82], [-2.27, 0.28],
    ], 2.0, paintMat));
    g.add(extrude([ // cab: upright front, windshield slope, flat roof
      [1.52, 0.80], [1.52, 1.12], [1.02, 1.50], [-0.12, 1.50], [-0.12, 0.80],
    ], 1.8, paintMat));
    const shield = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.63, 0.04), M.glass);
    shield.position.set(0, 1.31, 1.27);
    shield.rotation.x = -0.65; // windshield slope, top leaning back
    g.add(shield);
    for (const s of [-1, 1]) // side windows
      g.add(box(0.02, 0.35, 0.9, 0x0a1218, s * 0.91, 1.28, 0.7));
    g.add(box(1.9, 0.18, 1.9, 0x222222, 0, 0.86, -1.2)); // bed floor
    for (const s of [-1, 1]) // bed walls
      g.add(box(0.1, 0.28, 1.9, c, s * 0.93, 1.0, -1.2));
    g.add(box(1.9, 0.4, 0.1, c, 0, 1.02, -2.18)); // tailgate
    g.add(box(1.7, 0.14, 0.04, 0x16181c, 0, 0.95, -2.24)); // tailgate lamp strip
    for (const s of [-1, 1]) { // tail lamps on the dark strip
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.05), M.lampR);
      tl.position.set(s * 0.55, 0.95, -2.27);
      g.add(tl);
    }
    g.add(box(0.1, 0.55, 0.1, 0xdddddd, -0.85, 1.15, -0.9));
    g.add(box(0.1, 0.55, 0.1, 0xdddddd, 0.85, 1.15, -0.9));
    g.add(box(1.8, 0.1, 0.1, 0xdddddd, 0, 1.42, -0.9)); // roll bar
    g.add(box(1.7, 0.3, 0.08, 0x16181c, 0, 0.55, 2.28)); // grille
    for (const s of [-1, 1]) { // round headlamps
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.08, 14), M.lampW);
      lamp.rotation.x = Math.PI / 2;
      lamp.position.set(s * 0.6, 0.55, 2.3);
      g.add(lamp);
    }
    for (const s of [-1, 1]) for (const z of [1.55, -1.55]) fender(g, s * 0.96, 0.45, z, 0.51, paintMat);
    fascia(g, -2.3, 1.7, 0.42, 0.3);
    mirrors(g, 1.0, 1.15, 0.9);
    bumper(g, 2.3, 1.85, 0.32);
    rearBumper(g, -2.3, 1.85, 0.28);
    wheels(g, 0.45, 1.55, -1.55, 0.45, 0.36);
    g.userData.length = L;
  } else if (def.body === 'coupe') {
    // Classic coupe: long hood, fastback glasshouse sloping to the tail.
    const L = 4.4;
    g.add(extrude([
      [2.17, 0.22], [2.17, 0.48], [1.15, 0.60], [0.5, 0.64],
      [-0.3, 0.64], [-1.5, 0.66], [-2.17, 0.62], [-2.17, 0.22],
    ], 1.9, paintMat));
    g.add(extrude([
      [0.5, 0.62], [0.15, 0.72], [-0.35, 1.08], [-1.15, 1.0],
      [-1.45, 0.78], [-1.45, 0.62],
    ], 1.5, M.glass, 0.03));
    g.add(extrude([ // v1.8 roof cap: body-colour shell over the glass roof
      [0.15, 0.73], [-0.35, 1.09], [-1.15, 1.01], [-1.45, 0.79],
      [-1.45, 0.73], [-1.15, 0.95], [-0.35, 1.03], [0.15, 0.67],
    ], 1.5, paintMat, 0.02));
    g.add(box(1.7, 0.1, 0.6, dark, 0, 0.72, 2.0)); // hood scoop line
    g.add(box(1.85, 0.16, 0.14, 0xffffff, 0, 0.45, 2.2));
    for (const s of [-1, 1]) for (const z of [1.5, -1.5]) fender(g, s * 0.93, 0.38, z, 0.44, paintMat);
    fascia(g, -2.22, 1.6, 0.41, 0.36);
    mirrors(g, 0.95, 0.78, 0.3);
    lamps(g, 0.45, 2.22, -2.31, 1.8);
    bumper(g, 2.22, 1.75, 0.3);
    rearBumper(g, -2.22, 1.75, 0.28);
    wheels(g, 0.38, 1.5, -1.5, 0.38, 0.3);
    g.userData.length = L;
  } else {
    // 'drift': wide-body tuner, huge wing, side skirts, neon underglow disc.
    const L = 4.3;
    g.add(extrude([
      [2.12, 0.20], [2.12, 0.46], [1.0, 0.56], [0.45, 0.58],
      [-0.3, 0.58], [-1.2, 0.62], [-2.12, 0.60], [-2.12, 0.20],
    ], 2.1, paintMat));
    g.add(extrude([
      [0.45, 0.56], [0.10, 0.66], [-0.30, 1.0], [-0.95, 1.0],
      [-1.35, 0.72], [-1.35, 0.56],
    ], 1.55, M.glass, 0.03));
    g.add(extrude([ // v1.8 roof cap: body-colour shell over the glass roof
      [0.10, 0.67], [-0.30, 1.01], [-0.95, 1.01], [-1.35, 0.73],
      [-1.35, 0.67], [-0.95, 0.95], [-0.30, 0.95], [0.10, 0.61],
    ], 1.55, paintMat, 0.02));
    g.add(box(2.0, 0.07, 0.6, dark, 0, 1.05, -2.05)); // big wing
    g.add(box(0.12, 0.42, 0.12, dark, -0.85, 0.82, -2.05));
    g.add(box(0.12, 0.42, 0.12, dark, 0.85, 0.82, -2.05));
    g.add(box(2.14, 0.1, 4.3, 0x222222, 0, 0.18, 0)); // skirts
    const glow = new THREE.Mesh(new THREE.CircleGeometry(1.6, 24),
      new THREE.MeshBasicMaterial({ color: 0x66ffff, transparent: true, opacity: 0.35 }));
    glow.rotation.x = -Math.PI / 2; glow.position.y = 0.06; glow.scale.set(1, 1.6, 1);
    g.add(glow);
    for (const s of [-1, 1]) for (const z of [1.5, -1.5]) fender(g, s * 1.0, 0.37, z, 0.43, paintMat, 0.08);
    fascia(g, -2.17, 1.75, 0.40, 0.36);
    mirrors(g, 1.05, 0.72, 0.3);
    lamps(g, 0.42, 2.17, -2.26, 1.9);
    bumper(g, 2.17, 1.95, 0.3);
    rearBumper(g, -2.17, 1.95, 0.28);
    wheels(g, 0.37, 1.5, -1.5, 0.37, 0.34);
    g.userData.length = L;
  }
  // v1.6, shared by every body: brake light strip (rear), headlight glow
  // (front), boost flame (hidden until full throttle at speed), blob shadow
  // (grounds the car on the road — no more floating). v1.7: anchored to
  // each body's own length, so nothing floats behind a shorter car.
  const L = g.userData.length;
  const brake = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 0.16, 0.1),
    new THREE.MeshStandardMaterial({
      color: 0xff2222, emissive: 0xff2222, emissiveIntensity: 1.4, roughness: 0.4,
    }),
  );
  brake.position.set(0, 0.55, -(L / 2) - 0.10);
  g.add(brake);
  g.userData.brake = brake;
  if (!_glowTex) _glowTex = glowTexture();
  for (const sx of [-0.6, 0.6]) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({
      map: _glowTex, color: 0xfff2cc, transparent: true, opacity: 0.5,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    s.position.set(sx, 0.5, (L / 2) + 0.08);
    s.scale.set(1.1, 1.1, 1);
    g.add(s);
  }
  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.22, 0.9, 8),
    new THREE.MeshBasicMaterial({ color: 0xff8a00, transparent: true, opacity: 0.9 }),
  );
  flame.rotation.x = -Math.PI / 2; // point backwards (-z)
  flame.position.set(0, 0.4, -(L / 2) - 0.35);
  flame.visible = false;
  g.add(flame);
  g.userData.flame = flame;
  const blob = new THREE.Mesh(
    new THREE.CircleGeometry(1.5, 24),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false }),
  );
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.05;
  blob.scale.set(1, (L / 2 + 0.25) / 1.5, 1);
  g.add(blob);
  return g;
}
