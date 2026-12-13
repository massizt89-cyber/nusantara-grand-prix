// Track math: closed spline sampling, distance lookups, curvature.
// One job: turn a list of control points into a drivable ribbon the
// physics, the AI and the world builder all share.

import * as THREE from 'three';

const SAMPLES = 800;

export class Track {
  constructor(def) {
    this.def = def;
    const pts = def.points.map((p) => new THREE.Vector3(p[0], p[2] ?? 0, p[1]));
    this.curve = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.6);
    // Dense samples with cumulative distance.
    this.samples = [];
    let total = 0;
    let prev = this.curve.getPointAt(0);
    for (let i = 0; i <= SAMPLES; i++) {
      const u = i / SAMPLES;
      const p = this.curve.getPointAt(u);
      if (i > 0) total += p.distanceTo(prev);
      this.samples.push({ u, point: p.clone(), dist: total });
      prev = p;
    }
    this.length = total;
    // Per-sample tangent + left normal (XZ plane) + curvature.
    for (let i = 0; i <= SAMPLES; i++) {
      const a = this.samples[Math.max(0, i - 2)].point;
      const b = this.samples[Math.min(SAMPLES, i + 2)].point;
      const t = b.clone().sub(a).normalize();
      const s = this.samples[i];
      s.tangent = t;
      s.normal = new THREE.Vector3(-t.z, 0, t.x); // left of travel
      const a2 = this.samples[Math.max(0, i - 6)].point;
      const b2 = this.samples[Math.min(SAMPLES, i + 6)].point;
      const t2 = b2.clone().sub(a2).normalize();
      const turn = Math.atan2(t.x * t2.z - t.z * t2.x, t.x * t2.x + t.z * t2.z);
      const seg = Math.max(1, Math.abs(b2.distanceTo(a2)));
      s.curvature = Math.abs(turn) / seg; // 1/m, 0 on straights
    }
  }

  // Sample at a distance s along the loop (wraps).
  at(s) {
    const d = ((s % this.length) + this.length) % this.length;
    const f = (d / this.length) * SAMPLES;
    const i = Math.floor(f);
    const j = Math.min(SAMPLES, i + 1);
    const a = this.samples[i];
    const b = this.samples[j];
    const t = f - i;
    return {
      point: a.point.clone().lerp(b.point, t),
      tangent: a.tangent.clone().lerp(b.tangent, t).normalize(),
      normal: a.normal.clone().lerp(b.normal, t).normalize(),
      curvature: a.curvature + (b.curvature - a.curvature) * t,
      dist: d,
    };
  }

  // Nearest sample to a world position: returns {dist along, lateral, sample}.
  nearest(x, z) {
    let best = 0;
    let bestD2 = Infinity;
    // Coarse pass every 8th sample, then refine around the winner.
    for (let i = 0; i <= SAMPLES; i += 8) {
      const p = this.samples[i].point;
      const d2 = (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z);
      if (d2 < bestD2) { bestD2 = d2; best = i; }
    }
    for (let k = -10; k <= 10; k++) {
      const i = (best + k + SAMPLES + 1) % (SAMPLES + 1);
      const p = this.samples[i].point;
      const d2 = (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z);
      if (d2 < bestD2) { bestD2 = d2; best = i; }
    }
    const s = this.samples[best];
    const dx = x - s.point.x;
    const dz = z - s.point.z;
    const lateral = dx * s.normal.x + dz * s.normal.z;
    return { dist: s.dist, lateral, sample: s };
  }

  // Speed the road allows at distance s (km/h): slow for tight corners.
  cornerSpeed(s) {
    const c = this.at(s).curvature;
    if (c < 0.004) return 235;
    if (c < 0.009) return 185;
    if (c < 0.016) return 135;
    return 95;
  }

  // World position of the start/finish line (s = 0), plus grid slots behind it.
  gridSlot(row, side) {
    const back = 8 + row * 9;
    const s = this.at(-back);
    const lat = side === 0 ? -4 : 4;
    return {
      x: s.point.x + s.normal.x * lat,
      z: s.point.z + s.normal.z * lat,
      y: s.point.y,
      heading: Math.atan2(s.tangent.x, s.tangent.z),
    };
  }
}

// Deterministic RNG (mulberry32) — same seed, same race.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
