// World building: sky, ground, road ribbon, barriers, start gantry,
// finish line and the themed landmarks of each track (city / mountain / coast).
// One job: turn a Track into a dense, readable 3D scene — never an empty void.
//
// v1.6 visual polish (rendering / lighting / material only — no gameplay):
// gradient sky dome + ACES-ready procedural env map + canvas textures
// (asphalt, ground, facades, billboards) + low sun with a shadow camera
// that follows the player + emissive dressing + smoke/dust particles.

import * as THREE from 'three';
import { RACE } from './config.js';
import { mulberry32 } from './tracks.js';

const hex = (n) => '#' + n.toString(16).padStart(6, '0');

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

// Soft radial glow (sun sprite, lamp glow, headlight glow).
function glowTexture() {
  const c = makeCanvas(128, 128);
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

// 4-stop vertical sky gradient (top -> mid -> low -> horizon).
function skyTexture(def) {
  const c = makeCanvas(16, 512);
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, hex(def.skyTop));
  g.addColorStop(0.38, hex(def.skyMid));
  g.addColorStop(0.62, hex(def.skyLow));
  g.addColorStop(0.78, hex(def.horizon));
  g.addColorStop(1, hex(def.horizon));
  x.fillStyle = g; x.fillRect(0, 0, 16, 512);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Ground: base colour + variegation blotches + grain speckle, tiled.
function groundTexture(def, rng) {
  const c = makeCanvas(256, 256);
  const x = c.getContext('2d');
  x.fillStyle = hex(def.ground); x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 260; i++) {
    x.fillStyle = hex(def.groundVar[Math.floor(rng() * def.groundVar.length)]);
    x.globalAlpha = 0.25 + rng() * 0.4;
    x.beginPath();
    x.arc(rng() * 256, rng() * 256, 3 + rng() * 14, 0, Math.PI * 2);
    x.fill();
  }
  x.globalAlpha = 1;
  for (let i = 0; i < 900; i++) {
    x.fillStyle = rng() > 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.10)';
    x.fillRect(rng() * 256, rng() * 256, 1.5, 1.5);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(28, 28);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Asphalt: base + speckle + worn patches + cracks + tyre wear bands.
// Canvas x = across the road (u 0..1), y = along the road (v repeats / 24 m).
function roadTexture(def, rng) {
  const c = makeCanvas(256, 256);
  const x = c.getContext('2d');
  x.fillStyle = hex(def.road); x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1400; i++) {
    x.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.10)';
    x.fillRect(rng() * 256, rng() * 256, 2, 2);
  }
  for (let i = 0; i < 10; i++) {
    x.fillStyle = 'rgba(0,0,0,0.12)';
    x.fillRect(rng() * 256, rng() * 256, 20 + rng() * 50, 8 + rng() * 20);
  }
  x.strokeStyle = 'rgba(0,0,0,0.35)'; x.lineWidth = 1;
  for (let i = 0; i < 14; i++) {
    let px = rng() * 256, py = rng() * 256;
    x.beginPath(); x.moveTo(px, py);
    for (let k = 0; k < 5; k++) { px += (rng() - 0.5) * 24; py += (rng() - 0.5) * 24; x.lineTo(px, py); }
    x.stroke();
  }
  // Tyre wear bands (u ~0.29 and ~0.71).
  x.fillStyle = 'rgba(255,255,255,0.05)';
  x.fillRect(256 * 0.24, 0, 256 * 0.10, 256);
  x.fillRect(256 * 0.66, 0, 256 * 0.10, 256);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Shared city facade: colour map (light base + window grid, ~35% lit)
// + emissive map (black + lit windows only). One pair for all buildings.
function facadeTextures(rng) {
  const c = makeCanvas(128, 256);
  const e = makeCanvas(128, 256);
  const x = c.getContext('2d');
  const y = e.getContext('2d');
  x.fillStyle = '#aeb9c4'; x.fillRect(0, 0, 128, 256);
  y.fillStyle = '#000000'; y.fillRect(0, 0, 128, 256);
  for (let r = 0; r < 14; r++) {
    for (let col = 0; col < 6; col++) {
      const wx = 8 + col * 20, wy = 8 + r * 17;
      const lit = rng() < 0.35;
      x.fillStyle = lit ? '#ffd98a' : '#22303e';
      x.fillRect(wx, wy, 13, 10);
      if (lit) { y.fillStyle = '#ffca66'; y.fillRect(wx, wy, 13, 10); }
    }
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping; map.wrapT = THREE.RepeatWrapping;
  const emissive = new THREE.CanvasTexture(e);
  emissive.colorSpace = THREE.SRGBColorSpace;
  emissive.wrapS = THREE.RepeatWrapping; emissive.wrapT = THREE.RepeatWrapping;
  return { map, emissive };
}

// Billboard with real text (readable sponsor boards, GT7 style).
function textTexture(text, bg, fg) {
  const c = makeCanvas(512, 160);
  const x = c.getContext('2d');
  x.fillStyle = bg; x.fillRect(0, 0, 512, 160);
  x.fillStyle = fg; x.font = 'bold 58px Arial';
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(text, 256, 84);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// v1.8 Pixar: rounded-corner slab (buildings, boat hulls) — an extruded
// rounded-rect footprint with a bevel, so no 90-degree box edges remain.
// Shape lives in XY (footprint w x d), extruded h along Z, then rotated to
// stand up: base at y = 0, height h + 2 * bevel. Side-wall UVs are in
// metres, scaled so one facade tile spans ~16 m wide x ~22 m tall
// (shared RepeatWrapping facade texture). Material groups: 0 = lids
// (roof/bottom), 1 = side walls.
function roundedRectShape(w, d, r) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -d / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x + w, y + d - r); s.absarc(x + w - r, y + d - r, r, 0, Math.PI / 2, false);
  s.lineTo(x + r, y + d); s.absarc(x + r, y + d - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

function roundedSlab(w, h, d, r, mats) {
  const bevel = 0.5;
  const geo = new THREE.ExtrudeGeometry(roundedRectShape(w, d, r), {
    depth: h, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel,
    bevelSegments: 2, curveSegments: 4, steps: 1,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, bevel, 0);
  // Scale side-wall UVs (group 1) from metres to facade tiles.
  const uv = geo.attributes.uv;
  const groups = geo.groups;
  for (const g of groups) {
    if (g.materialIndex !== 1) continue;
    for (let i = g.start * 2; i < (g.start + g.count) * 2; i += 2) {
      uv.array[i] /= 16; uv.array[i + 1] /= 22;
    }
  }
  uv.needsUpdate = true;
  return new THREE.Mesh(geo, mats);
}

export class World {
  constructor(track) {
    this.track = track;
    this.def = track.def;
    this.scene = new THREE.Scene();
    const rng = mulberry32(1234 + track.def.points.length);
    this._glowTex = glowTexture();
    // Fog = horizon colour (aerial perspective). Bromo uses FogExp2.
    if (this.def.fogExp2) this.scene.fog = new THREE.FogExp2(this.def.horizon, this.def.fogExp2);
    else this.scene.fog = new THREE.Fog(this.def.horizon, this.def.fogNear ?? 180, this.def.fogFar ?? 620);

    const hemi = new THREE.HemisphereLight(0xffffff, 0x445566, this.def.hemi ?? 1.05);
    this.scene.add(hemi);
    // Low sun (~30 deg elevation, lower at Bali sunset) so shadows are long
    // and visible from the chase camera, not hidden under the objects.
    const sunDir = new THREE.Vector3(...this.def.sun).normalize();
    this.sunDir = sunDir;
    const sun = new THREE.DirectionalLight(this.def.sunColor ?? 0xfff2d0, this.def.sunIntensity ?? 1.7);
    sun.position.copy(sunDir).multiplyScalar(260);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -70; sun.shadow.camera.right = 70;
    sun.shadow.camera.top = 70; sun.shadow.camera.bottom = -70;
    sun.shadow.camera.near = 10; sun.shadow.camera.far = 700;
    sun.shadow.bias = -0.0005;
    this.scene.add(sun);
    this.scene.add(sun.target);
    this.sun = sun;
    // v1.8 Pixar: cool rim light from the opposite side so round shapes
    // get a bright edge against the warm key light (no shadows — cheap).
    const rim = new THREE.DirectionalLight(0x9ec8ff, 0.5);
    rim.position.set(-sunDir.x * 200, 120, -sunDir.z * 200);
    this.scene.add(rim);
    this.scene.add(rim.target);

    this.buildSky();
    this.buildGround(rng);
    this.buildRoad(rng);
    this.buildBarriers();
    this.buildStartLine();
    this.buildLandmarks(rng);
    this.buildClouds(rng);
    this.buildSmokePool();
    this.skidMarks = [];
  }

  // Procedural env map: PMREM from a small equirect canvas of the sky
  // gradient, so car paint and wet road reflect the sky (Forza effect).
  // Needs the renderer; call once after construction (and on rebuild).
  buildEnvMap(renderer) {
    if (this._envRT) this._envRT.dispose();
    const c = makeCanvas(64, 32);
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, 32);
    g.addColorStop(0, hex(this.def.skyTop));
    g.addColorStop(0.45, hex(this.def.skyMid));
    g.addColorStop(0.7, hex(this.def.skyLow));
    g.addColorStop(1, hex(this.def.horizon));
    x.fillStyle = g; x.fillRect(0, 0, 64, 32);
    const tex = new THREE.CanvasTexture(c);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    const pmrem = new THREE.PMREMGenerator(renderer);
    const rt = pmrem.fromEquirectangular(tex);
    this.scene.environment = rt.texture;
    this._envRT = rt;
    tex.dispose();
    pmrem.dispose();
  }

  buildSky() {
    const geo = new THREE.SphereGeometry(1500, 32, 16);
    const mat = new THREE.MeshBasicMaterial({
      map: skyTexture(this.def), side: THREE.BackSide, fog: false, depthWrite: false,
    });
    const sky = new THREE.Mesh(geo, mat);
    sky.renderOrder = -10;
    this.scene.add(sky);
    // Sun glow sprite in the sky, in the sun's direction (fake bloom).
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this._glowTex, color: this.def.sunColor ?? 0xfff3d6,
      transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending,
      fog: false, depthWrite: false, toneMapped: false,
    }));
    glow.position.copy(this.sunDir).multiplyScalar(1300);
    // v1.6a: Bali cover — lift the glow so the sun disc clears the finish
    // banner (it was >1/2 hidden behind it, only halo showed). Sprite-only:
    // light direction (sunDir) unchanged, so shadows are untouched.
    if (this.def.id === 'bali') glow.position.y += 80;
    glow.scale.set(300, 300, 1);
    this.scene.add(glow);
  }

  buildGround(rng) {
    const g = new THREE.Mesh(
      new THREE.PlaneGeometry(1400, 1400),
      new THREE.MeshStandardMaterial({ map: groundTexture(this.def, rng), roughness: 1 }),
    );
    g.rotation.x = -Math.PI / 2;
    g.position.y = -0.4;
    g.receiveShadow = true;
    this.scene.add(g);
    // Sea for the coast track: a big blue plane on the outer side.
    if (this.def.theme === 'coast') {
      const sea = new THREE.Mesh(
        new THREE.PlaneGeometry(1400, 700),
        new THREE.MeshStandardMaterial({
          color: this.def.sea ?? 0x1e6f9f, roughness: 0.15, metalness: 0.4, envMapIntensity: 1.2,
        }),
      );
      sea.rotation.x = -Math.PI / 2;
      sea.position.set(0, -0.2, 520);
      sea.receiveShadow = true;
      this.scene.add(sea);
      // Sun path on the water: an orange glow strip towards the low sun.
      const path = new THREE.Mesh(
        new THREE.PlaneGeometry(36, 600),
        new THREE.MeshBasicMaterial({
          color: 0xff8a4c, transparent: true, opacity: 0.45, toneMapped: false, depthWrite: false,
        }),
      );
      path.rotation.x = -Math.PI / 2;
      path.position.set(0, -0.12, 520);
      this.scene.add(path);
      const sand = new THREE.Mesh(
        new THREE.PlaneGeometry(1400, 120),
        new THREE.MeshStandardMaterial({ color: this.def.sand ?? 0xe8d29a, roughness: 1 }),
      );
      sand.rotation.x = -Math.PI / 2;
      sand.position.set(0, -0.1, 330);
      this.scene.add(sand);
      // Static wave lines on the sand edge.
      const waveMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45 });
      for (const [wx, wz, wl] of [[-320, 296, 90], [40, 306, 130], [380, 292, 80]]) {
        const w = new THREE.Mesh(new THREE.BoxGeometry(wl, 0.06, 1.6), waveMat);
        w.position.set(wx, -0.05, wz);
        this.scene.add(w);
      }
    }
  }

  // Ribbon strip along the spline between lateral offsets a..b.
  ribbon(a, b, y, mat) {
    const track = this.track;
    const n = track.samples.length - 1;
    const pos = [];
    const idx = [];
    for (let i = 0; i <= n; i++) {
      const s = track.samples[i];
      pos.push(s.point.x + s.normal.x * a, s.point.y + y, s.point.z + s.normal.z * a);
      pos.push(s.point.x + s.normal.x * b, s.point.y + y, s.point.z + s.normal.z * b);
      if (i < n) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mat);
    this.scene.add(m);
    return m;
  }

  buildRoad(rng) {
    const track = this.track;
    const half = RACE.roadWidth / 2;
    const n = track.samples.length - 1;
    const pos = [];
    const idx = [];
    const uv = [];
    for (let i = 0; i <= n; i++) {
      const s = track.samples[i];
      const y = s.point.y + 0.05;
      pos.push(s.point.x - s.normal.x * half, y, s.point.z - s.normal.z * half);
      pos.push(s.point.x + s.normal.x * half, y, s.point.z + s.normal.z * half);
      uv.push(0, s.dist / 24, 1, s.dist / 24);
      if (i < n) {
        const a = i * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const road = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      map: roadTexture(this.def, rng),
      roughness: this.def.roadRough ?? 0.85, metalness: 0.05,
      envMapIntensity: this.def.roadEnv ?? 0.6,
    }));
    road.receiveShadow = true;
    this.scene.add(road);
    // Centre dashes: small white boxes laid flat along the ribbon.
    const dashGeo = new THREE.BoxGeometry(0.5, 0.04, 3);
    const dashMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const dashes = new THREE.InstancedMesh(dashGeo, dashMat, 160);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < 160; i++) {
      const s = track.at((i / 160) * track.length);
      q.setFromAxisAngle(up, Math.atan2(s.tangent.x, s.tangent.z));
      m.compose(new THREE.Vector3(s.point.x, s.point.y + 0.09, s.point.z), q, new THREE.Vector3(1, 1, 1));
      dashes.setMatrixAt(i, m);
    }
    this.scene.add(dashes);
    // Red/white edge strips.
    for (const side of [-1, 1]) {
      const a = half - 0.4, b = half + 0.4;
      this.ribbon(a * side, b * side, 0.06, new THREE.MeshStandardMaterial({
        color: side < 0 ? 0xd21f2b : 0xf5f5f5, roughness: 0.8,
      }));
    }
    // Neon edge rails (MK8 style): glowing strips just outside the kerb.
    for (const side of [-1, 1]) {
      const a = half + 0.45, b = half + 0.65;
      this.ribbon(a * side, b * side, 0.07, new THREE.MeshBasicMaterial({
        color: this.def.rail, toneMapped: false,
      }));
    }
  }

  buildBarriers() {
    // v1.8 Pixar: chunky round guard pipes (Mario-Kart style) instead of
    // sharp white walls — same line, same height, soft silhouette.
    const track = this.track;
    const half = RACE.roadWidth / 2 + 1.1;
    const geo = new THREE.CylinderGeometry(0.5, 0.5, 6, 12);
    geo.rotateX(Math.PI / 2); // axis along the track (Z after instancing)
    const mat = new THREE.MeshStandardMaterial({ color: 0xe8e8e8, roughness: 0.8 });
    const count = 2 * 220;
    const inst = new THREE.InstancedMesh(geo, mat, count);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    let k = 0;
    for (const side of [-1, 1]) {
      for (let i = 0; i < 220; i++) {
        const s = track.at((i / 220) * track.length);
        const x = s.point.x + s.normal.x * half * side;
        const z = s.point.z + s.normal.z * half * side;
        q.setFromAxisAngle(up, Math.atan2(s.tangent.x, s.tangent.z));
        m.compose(new THREE.Vector3(x, s.point.y + 0.5, z), q, new THREE.Vector3(1, 1, 1));
        inst.setMatrixAt(k++, m);
      }
    }
    inst.castShadow = true;
    this.scene.add(inst);
  }

  buildStartLine() {
    const s0 = this.track.at(0);
    const half = RACE.roadWidth / 2;
    const yaw = Math.atan2(s0.tangent.x, s0.tangent.z);
    // Checkered finish strip across the road.
    const canvas = document.createElement('canvas');
    canvas.width = 128; canvas.height = 32;
    const ctx = canvas.getContext('2d');
    for (let y = 0; y < 4; y++) for (let x = 0; x < 16; x++) {
      ctx.fillStyle = (x + y) % 2 ? '#111111' : '#ffffff';
      ctx.fillRect(x * 8, y * 8, 8, 8);
    }
    const tex = new THREE.CanvasTexture(canvas);
    const strip = new THREE.Mesh(
      new THREE.PlaneGeometry(RACE.roadWidth, 3.4),
      new THREE.MeshBasicMaterial({ map: tex }),
    );
    strip.rotation.x = -Math.PI / 2;
    strip.rotation.z = yaw;
    strip.position.set(s0.point.x, s0.point.y + 0.08, s0.point.z);
    this.scene.add(strip);
    // Start gantry: two posts + banner "FINISH — NUSANTARA GRAND PRIX".
    const postMat = new THREE.MeshStandardMaterial({ color: 0xffd23e, roughness: 0.5 });
    for (const side of [-1, 1]) {
      // v1.8 Pixar: round gold posts instead of square ones.
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 8, 12), postMat);
      post.position.set(
        s0.point.x + s0.normal.x * (half + 1) * side,
        s0.point.y + 4,
        s0.point.z + s0.normal.z * (half + 1) * side,
      );
      post.castShadow = true;
      this.scene.add(post);
      // Glow lamp on top of each post (WipEout arch light).
      // v1.6a: scale 1.5 (was 5) — at ~19 units from the finish camera a
      // scale-5 additive sprite subtended ~15 deg and read as a second sun.
      const lamp = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this._glowTex, color: 0xffd23e, transparent: true, opacity: 0.6,
        blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
      }));
      lamp.position.set(
        s0.point.x + s0.normal.x * (half + 1) * side,
        s0.point.y + 8.4,
        s0.point.z + s0.normal.z * (half + 1) * side,
      );
      lamp.scale.set(1.5, 1.5, 1);
      this.scene.add(lamp);
    }
    // Glowing gold strip across the top of the arch.
    const arch = new THREE.Mesh(
      new THREE.BoxGeometry(12.5, 0.35, 0.5),
      new THREE.MeshBasicMaterial({ color: 0xffd23e, toneMapped: false }),
    );
    arch.position.set(s0.point.x, s0.point.y + 8.5, s0.point.z);
    arch.rotation.y = yaw;
    this.scene.add(arch);
    const bcanvas = document.createElement('canvas');
    bcanvas.width = 1024; bcanvas.height = 128;
    const b = bcanvas.getContext('2d');
    b.fillStyle = '#ffd23e'; b.fillRect(0, 0, 1024, 128);
    b.fillStyle = '#08222f'; b.font = 'bold 54px Arial';
    b.textAlign = 'center'; b.textBaseline = 'middle';
    b.fillText('FINISH · NUSANTARA GRAND PRIX', 512, 66);
    const btex = new THREE.CanvasTexture(bcanvas);
    const banner = new THREE.Mesh(
      new THREE.PlaneGeometry(12.5, 2.2),
      new THREE.MeshBasicMaterial({ map: btex, side: THREE.DoubleSide }),
    );
    banner.position.set(s0.point.x, s0.point.y + 7.2, s0.point.z);
    banner.rotation.y = yaw + Math.PI; // face the cars approaching the line
    this.scene.add(banner);
  }

  buildLandmarks(rng) {
    const track = this.track;
    const theme = this.def.theme;
    const put = (obj, s, lat) => {
      const at = track.at(s);
      obj.position.set(
        at.point.x + at.normal.x * lat,
        at.point.y + (obj.position.y || 0),
        at.point.z + at.normal.z * lat,
      );
      this.scene.add(obj);
    };
    if (theme === 'city') {
      // Skyscraper blocks with lit-window facades + text billboards
      // + street lamps + a grandstand crowd (GT7 dressing).
      const facade = facadeTextures(rng);
      const palette = [0x2b4a6f, 0x6f4a2b, 0x3a6f5d, 0x5d3a6f, 0x8a7a3a];
      const roofPalette = [0xd95f4b, 0x2e86ab, 0xe8a13c, 0x7fb069, 0x9d4edd];
      for (let i = 0; i < 46; i++) {
        const s = rng() * track.length;
        const lat = (rng() > 0.5 ? 1 : -1) * (16 + rng() * 60);
        const h = 18 + rng() * 55;
        const w = 10 + rng() * 14;
        // v1.8 Pixar: rounded-corner slab (extruded + bevel) instead of a
        // sharp box; solid saturated roof cap on top (lid group).
        const roofMat = new THREE.MeshStandardMaterial({
          color: roofPalette[i % roofPalette.length], roughness: 0.9,
        });
        const wallMat = new THREE.MeshStandardMaterial({
          map: facade.map, emissiveMap: facade.emissive,
          emissive: 0xffffff, emissiveIntensity: 1.1,
          color: palette[i % palette.length], roughness: 0.95,
        });
        const b = roundedSlab(w, h, w, Math.min(1.6, w * 0.16), [roofMat, wallMat]);
        b.position.y = 0;
        b.castShadow = true;
        put(b, s, lat);
      }
      const boards = [
        ['NUSANTARA', '#ff2e2e', '#ffffff'], ['KOMODO GT', '#1c7ed6', '#ffffff'],
        ['BALI', '#ffd23e', '#08222f'], ['GRAND PRIX', '#2ec4b6', '#08222f'],
        ['DRIFT', '#ff8a3d', '#ffffff'], ['TURBO', '#9d4edd', '#ffffff'],
        ['RACE', '#ff2e2e', '#ffffff'], ['BROMO', '#1c7ed6', '#ffffff'],
      ];
      for (let i = 0; i < 8; i++) {
        const s = (i / 8) * track.length + 40;
        const side = i % 2 ? 1 : -1;
        const [text, bg, fg] = boards[i];
        const board = new THREE.Mesh(
          new THREE.PlaneGeometry(13, 4.1),
          new THREE.MeshBasicMaterial({ map: textTexture(text, bg, fg), side: THREE.DoubleSide, toneMapped: false }),
        );
        const at = track.at(s);
        const yaw = Math.atan2(at.tangent.x, at.tangent.z);
        board.rotation.y = yaw + Math.PI;
        board.position.y = 9;
        put(board, s, side * 22);
        const back = new THREE.Mesh(
          new THREE.BoxGeometry(13.4, 4.5, 0.4),
          new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.9 }),
        );
        back.rotation.y = yaw + Math.PI;
        back.position.y = 9;
        put(back, s, side * 22.4);
      }
      // Street lamps: pole + round glowing bulb + warm glow sprite, alternating sides.
      for (let i = 0; i < 28; i++) {
        const s = (i / 28) * track.length;
        const side = i % 2 ? 1 : -1;
        const at = track.at(s);
        const pole = new THREE.Mesh(
          new THREE.CylinderGeometry(0.12, 0.16, 6, 6),
          new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.7 }),
        );
        pole.position.y = 3;
        put(pole, s, side * (RACE.roadWidth / 2 + 2.5));
        // v1.8 Pixar: round bulb on top of the pole (was a bare sprite).
        const bulb = new THREE.Mesh(
          new THREE.SphereGeometry(0.34, 10, 8),
          new THREE.MeshBasicMaterial({ color: 0xffe2a8, toneMapped: false }),
        );
        bulb.position.y = 6;
        put(bulb, s, side * (RACE.roadWidth / 2 + 2.5));
        const lamp = new THREE.Sprite(new THREE.SpriteMaterial({
          map: this._glowTex, color: 0xffd9a0, transparent: true, opacity: 0.85,
          blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
        }));
        lamp.position.set(
          at.point.x + at.normal.x * side * (RACE.roadWidth / 2 + 2.5),
          at.point.y + 6.2,
          at.point.z + at.normal.z * side * (RACE.roadWidth / 2 + 2.5),
        );
        lamp.scale.set(3.5, 3.5, 1);
        this.scene.add(lamp);
      }
      // Grandstands with a crowd (two stands, stepped + coloured dots).
      this.buildTribune(rng, track.length * 0.15, 1);
      this.buildTribune(rng, track.length * 0.6, -1);
    } else if (theme === 'mountain') {
      // Pine forest + grey rock walls + a volcano cone in the distance.
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 1 });
      // v1.8 Pixar: saturated greens, varied per tree.
      const leafMats = [0x2a7a35, 0x35923e, 0x1f6b2e].map((c) =>
        new THREE.MeshStandardMaterial({ color: c, roughness: 1 }));
      for (let i = 0; i < 160; i++) {
        const s = rng() * track.length;
        const lat = (rng() > 0.5 ? 1 : -1) * (15 + rng() * 90);
        const h = 6 + rng() * 9;
        const tree = new THREE.Group();
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 2.2, 6), trunkMat);
        trunk.position.y = 1.1;
        // v1.8 Pixar: two stacked round blobs instead of a sharp cone —
        // the classic storybook pine silhouette.
        const leafMat = leafMats[i % leafMats.length];
        const blob1 = new THREE.Mesh(new THREE.SphereGeometry(2.1, 10, 8), leafMat);
        blob1.position.y = 2 + h * 0.42; blob1.scale.set(1, 1.15, 1);
        blob1.castShadow = true;
        const blob2 = new THREE.Mesh(new THREE.SphereGeometry(1.5, 10, 8), leafMat);
        blob2.position.y = 2 + h * 0.72; blob2.scale.set(1, 1.25, 1);
        blob2.castShadow = true;
        tree.add(trunk, blob1, blob2);
        tree.position.y = 0;
        put(tree, s, lat);
      }
      for (let i = 0; i < 40; i++) {
        const s = rng() * track.length;
        const lat = (rng() > 0.5 ? 1 : -1) * (13 + rng() * 26);
        const r = 2 + rng() * 5;
        // v1.8 Pixar: smooth round boulder (icosahedron detail 1, squashed)
        // instead of a sharp dodecahedron; warm grey-brown.
        const rock = new THREE.Mesh(
          new THREE.IcosahedronGeometry(r, 1),
          new THREE.MeshStandardMaterial({ color: 0x9a8a7a, roughness: 1 }),
        );
        rock.scale.y = 0.7;
        rock.position.y = r * 0.4;
        rock.rotation.set(rng() * 3, rng() * 3, rng() * 3);
        rock.castShadow = true;
        put(rock, s, lat);
      }
      // Volcano dome on the horizon, crater glowing orange.
      // v1.8 Pixar: smooth squashed dome instead of a sharp cone.
      const cone = new THREE.Mesh(
        new THREE.SphereGeometry(120, 24, 16),
        new THREE.MeshStandardMaterial({ color: 0x7a5a48, roughness: 1 }),
      );
      cone.scale.y = 0.5;
      cone.position.set(-420, 35, -380);
      this.scene.add(cone);
      const crater = new THREE.Mesh(
        new THREE.CircleGeometry(26, 24),
        new THREE.MeshBasicMaterial({ color: 0xff7a2a, toneMapped: false }),
      );
      crater.rotation.x = -Math.PI / 2;
      crater.position.set(-420, 95.5, -380);
      this.scene.add(crater);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this._glowTex, color: 0xff8a3d, transparent: true, opacity: 0.7,
        blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
      }));
      glow.position.set(-420, 110, -380);
      glow.scale.set(120, 70, 1);
      this.scene.add(glow);
      const smoke = new THREE.Mesh(
        new THREE.SphereGeometry(26, 12, 10),
        new THREE.MeshStandardMaterial({ color: 0xdddddd, roughness: 1, transparent: true, opacity: 0.75 }),
      );
      smoke.position.set(-420, 105, -380);
      this.scene.add(smoke);
    } else {
      // Coast: palms, beach umbrellas, boats on the sea.
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7a5230, roughness: 1 });
      const leafMat = new THREE.MeshStandardMaterial({ color: 0x27a35c, roughness: 1 });
      for (let i = 0; i < 90; i++) {
        const s = rng() * track.length;
        const lat = (rng() > 0.5 ? 1 : -1) * (15 + rng() * 70);
        const palm = new THREE.Group();
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 7, 6), trunkMat);
        trunk.position.y = 3.5;
        trunk.rotation.z = 0.12;
        palm.add(trunk);
        for (let k = 0; k < 5; k++) {
          // v1.8 Pixar: plump ellipsoid fronds instead of flat box slabs.
          const leaf = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), leafMat);
          leaf.scale.set(0.55, 0.14, 2.2);
          leaf.position.set(Math.cos((k / 5) * Math.PI * 2) * 1.4, 7.1, Math.sin((k / 5) * Math.PI * 2) * 1.4);
          leaf.rotation.y = (k / 5) * Math.PI * 2;
          leaf.rotation.z = 0.35;
          leaf.castShadow = true;
          palm.add(leaf);
        }
        palm.position.y = 0;
        put(palm, s, lat);
      }
      for (let i = 0; i < 10; i++) {
        const s = rng() * track.length;
        const umb = new THREE.Group();
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.6, 6),
          new THREE.MeshStandardMaterial({ color: 0xdddddd }));
        pole.position.y = 1.3;
        // v1.8 Pixar: dome canopy instead of a sharp cone.
        const top = new THREE.Mesh(new THREE.SphereGeometry(2.2, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
          new THREE.MeshStandardMaterial({ color: [0xff2e2e, 0xffd23e, 0x1c7ed6][i % 3], roughness: 0.8 }));
        top.scale.y = 0.5;
        top.position.y = 2.9;
        umb.add(pole, top);
        put(umb, s, 20 + rng() * 40);
      }
      for (let i = 0; i < 5; i++) {
        const boat = new THREE.Group();
        // v1.8 Pixar: rounded hull (extruded rounded rect + bevel)
        // instead of a sharp box.
        const hullMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 });
        const hull = roundedSlab(3, 1, 9, 1.2, [hullMat, hullMat]);
        hull.position.y = 0;
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 7, 6),
          new THREE.MeshStandardMaterial({ color: 0x8a6a3a }));
        mast.position.y = 4;
        const sail = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 5),
          new THREE.MeshStandardMaterial({ color: 0xffd23e, side: THREE.DoubleSide }));
        sail.position.set(0, 4.4, 0.4);
        boat.add(hull, mast, sail);
        boat.position.set(-260 + i * 130, 0, 480);
        boat.rotation.y = rng() * Math.PI;
        this.scene.add(boat);
      }
    }
  }

  // Grandstand: 3 stepped rows + a coloured crowd (instanced dots).
  buildTribune(rng, s, side) {
    const at = this.track.at(s);
    const yaw = Math.atan2(at.tangent.x, at.tangent.z);
    const g = new THREE.Group();
    const stepMat = new THREE.MeshStandardMaterial({ color: 0x8a94a6, roughness: 0.9 });
    for (let k = 0; k < 3; k++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(30, 1.1, 2.2), stepMat);
      step.position.set(0, 0.55 + k * 1.1, -k * 2.2);
      step.castShadow = true;
      g.add(step);
    }
    const dotGeo = new THREE.SphereGeometry(0.34, 8, 6); // v1.8 Pixar: round heads
    const dotMat = new THREE.MeshStandardMaterial({ roughness: 0.8 });
    const crowd = new THREE.InstancedMesh(dotGeo, dotMat, 90);
    const m = new THREE.Matrix4();
    const col = new THREE.Color();
    const palette = [0xff2e2e, 0xffd23e, 0x1c7ed6, 0xffffff, 0x2ec4b6, 0xff8a3d];
    for (let i = 0; i < 90; i++) {
      const k = i % 3;
      m.makeTranslation((rng() - 0.5) * 28, 1.35 + k * 1.1, -k * 2.2);
      crowd.setMatrixAt(i, m);
      col.setHex(palette[Math.floor(rng() * palette.length)]);
      crowd.setColorAt(i, col);
    }
    crowd.instanceMatrix.needsUpdate = true;
    if (crowd.instanceColor) crowd.instanceColor.needsUpdate = true;
    g.add(crowd);
    g.rotation.y = yaw;
    g.position.set(
      at.point.x + at.normal.x * side * 26,
      at.point.y,
      at.point.z + at.normal.z * side * 26,
    );
    this.scene.add(g);
  }

  buildClouds(rng) {
    const mat = new THREE.MeshStandardMaterial({
      color: this.def.cloudTint ?? 0xffffff, roughness: 1, transparent: true, opacity: 0.8,
    });
    for (let i = 0; i < 14; i++) {
      const cloud = new THREE.Group();
      // v1.8 Pixar: fuller, puffier clouds (more puffs, rounder profile).
      const n = 4 + Math.floor(rng() * 3);
      for (let k = 0; k < n; k++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(5 + rng() * 7, 10, 8), mat);
        puff.position.set(k * 8 - n * 3.5, rng() * 2.5, rng() * 5 - 2.5);
        puff.scale.y = 0.62;
        cloud.add(puff);
      }
      cloud.position.set((rng() - 0.5) * 900, 95 + rng() * 45, (rng() - 0.5) * 900);
      this.scene.add(cloud);
    }
  }

  // Smoke / dust particle pool (drift smoke, high-speed dust).
  buildSmokePool() {
    this.smokePool = [];
    for (let i = 0; i < 36; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this._glowTex, color: 0xeeeeee, transparent: true, opacity: 0, depthWrite: false,
      }));
      sp.visible = false;
      this.scene.add(sp);
      this.smokePool.push({ sp, life: 0, max: 1, op: 0.35, grow: 3 });
    }
  }

  // Static puffs (life > 100) never rise or fade — for staged screenshots.
  addSmoke(x, y, z, scale, life, color, opacity) {
    const p = this.smokePool.find((q) => q.life <= 0) || this.smokePool[0];
    p.sp.position.set(x, y, z);
    p.sp.scale.set(scale, scale, 1);
    p.sp.material.color.setHex(color);
    p.life = life; p.max = life; p.op = opacity;
    p.grow = scale * 1.8;
    p.sp.visible = true;
    p.sp.material.opacity = opacity;
  }

  updateParticles(dt) {
    for (const p of this.smokePool) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) { p.sp.visible = false; p.sp.material.opacity = 0; continue; }
      const k = 1 - p.life / p.max;
      const s = p.grow * (0.6 + k);
      p.sp.scale.set(s, s, 1);
      if (p.life < 100) p.sp.position.y += dt * 1.2; // static puffs stay put
      p.sp.material.opacity = p.op * (1 - k);
    }
  }

  // Per-frame: shadow camera follows the player (tight, sharp shadows),
  // particles age. Call from the main loop.
  update(player, dt) {
    this.sun.position.set(
      player.x + this.sunDir.x * 260,
      player.y + this.sunDir.y * 260,
      player.z + this.sunDir.z * 260,
    );
    this.sun.target.position.set(player.x, player.y, player.z);
    this.sun.target.updateMatrixWorld();
    this.updateParticles(dt);
  }

  // Fading skid quads left while drifting (visual only, capped).
  addSkid(x, y, z, heading) {
    if (this.skidMarks.length > 220) {
      const old = this.skidMarks.shift();
      this.scene.remove(old);
    }
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(0.45, 2.6),
      new THREE.MeshBasicMaterial({ color: 0x111111, transparent: true, opacity: 0.55 }),
    );
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = heading;
    m.position.set(x, y + 0.07, z);
    this.scene.add(m);
    this.skidMarks.push(m);
  }
}
