// AI drivers: follow the spline, brake for corners, rubber-band to the
// player so the field stays close for the whole race (criterion 2).
// Each AI also makes occasional small mistakes in corners.

import { mulberry32 } from './tracks.js';

const KMH = 1000 / 3600;

export class AiDriver {
  constructor(racer, seed, skill) {
    this.racer = racer;
    this.rng = mulberry32(seed);
    this.skill = skill; // 0.9 .. 1.05 pace multiplier
    this.lane = null; // set lazily from the grid slot, so the AI never
    this.laneTarget = null; // swerves across the pack at the start
    this.mistakeAt = 12 + this.rng() * 40; // seconds until first mistake
    this.mistakeUntil = 0;
    this.wanderAt = 0;
  }

  step(dt, raceTime, playerProgress, others) {
    const r = this.racer;
    const track = r.track;
    if (this.lane === null) { this.lane = r.d; this.laneTarget = r.d; }
    // Wander the racing line slowly, and never far: ±5.5 keeps the car
    // on the road (half-width 7) without crawling on the grass.
    if (raceTime > this.wanderAt) {
      this.laneTarget = Math.max(-5.5, Math.min(5.5, this.lane + (this.rng() - 0.5) * 3));
      this.wanderAt = raceTime + 5 + this.rng() * 6;
    }
    this.lane += (this.laneTarget - this.lane) * Math.min(1, 0.25 * dt);
    // Mistakes: brief lift-off in a corner, seeded.
    if (raceTime > this.mistakeAt) {
      this.mistakeUntil = raceTime + 0.9 + this.rng() * 0.9;
      this.mistakeAt = raceTime + 18 + this.rng() * 45;
    }
    const mistake = raceTime < this.mistakeUntil;

    // Rubber-band: gap to the player in metres of progress.
    const gap = playerProgress - r.progress;
    let band = 1;
    if (gap > 60) band = 1.10; // far behind: catch up
    else if (gap > 25) band = 1.05;
    else if (gap < -60) band = 0.94; // far ahead: let the player close in
    else if (gap < -25) band = 0.97;

    // Target speed: corner limit ahead, scaled by skill + band, minus mistakes.
    const ahead = track.cornerSpeed(r.s + Math.max(10, r.speed * 0.7));
    let target = Math.min(r.def.top, ahead) * this.skill * band * KMH;
    if (mistake) target *= 0.55;

    const input = { throttle: 0, brake: 0, steer: 0, drift: false };
    if (r.speed < target) input.throttle = 1;
    else if (r.speed > target + 2) input.brake = 0.9;

    // Steer gently toward the racing line (small gain: a lane change
    // takes seconds, not a snap across the car next door).
    const err = this.lane - r.d;
    input.steer = Math.max(-0.5, Math.min(0.5, err * 0.12));
    // Avoid the car directly ahead: steer to the open side, lift a touch.
    if (others) {
      for (const o of others) {
        if (o === r || o.finished) continue;
        let ds = o.s - r.s;
        if (ds < -track.length / 2) ds += track.length;
        if (ds > track.length / 2) ds -= track.length;
        if (ds > 2 && ds < 16 && Math.abs(o.d - r.d) < 3.2) {
          const side = o.d >= r.d ? -1 : 1;
          input.steer = Math.max(-0.6, Math.min(0.6, input.steer + side * 0.35));
          if (r.speed > 28) input.throttle = 0.55;
        }
      }
    }

    r.step(input, dt, raceTime);
    return input;
  }
}

// Simple car-to-car shove: cars genuinely overlapping push apart laterally
// and trade a little speed. Threshold is tight (real overlap only), so a
// side-by-side start never becomes a demolition derby.
export function resolveCollisions(racers) {
  for (let i = 0; i < racers.length; i++) {
    for (let j = i + 1; j < racers.length; j++) {
      const a = racers[i];
      const b = racers[j];
      if (a.finished && b.finished) continue;
      const ds = Math.abs(a.s - b.s);
      const wrapped = Math.min(ds, a.track.length - ds);
      if (wrapped > 5.5) continue;
      const dd = a.d - b.d;
      if (Math.abs(dd) > 2.8) continue;
      const push = (2.8 - Math.abs(dd)) * 0.5;
      const dir = dd >= 0 ? 1 : -1;
      a.d += push * dir;
      b.d -= push * dir;
      // The slower car loses a touch more speed in the bump.
      if (a.speed > b.speed) b.speed = Math.max(0, b.speed - 0.4);
      else a.speed = Math.max(0, a.speed - 0.4);
    }
  }
}
