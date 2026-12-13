// Arcade car physics on the track spline.
// One job: move one racer along the track from throttle / brake / steer.
// Model: distance-along-track `s`, lateral offset `d`, speed, yaw offset.
// Corners punish late braking: above the corner speed the car slides wide
// and scrubs speed — braking early is rewarded, exactly criterion 2.

import { RACE } from './config.js';

const KMH = 1000 / 3600; // km/h -> m/s

export class Racer {
  constructor(track, def, isPlayer) {
    this.track = track;
    this.def = def;
    this.isPlayer = isPlayer;
    this.s = 0; this.d = 0; this.speed = 0; // m/s
    this.yaw = 0; // visual yaw offset from the tangent, radians
    this.lap = 1;
    this.finished = false;
    this.finishTime = 0;
    this.lapStart = 0;
    this.lastLap = 0;
    this.bestLap = 0;
    this.timed = false; // lap clock starts at first line crossing (grid sits before the line)
    this.offTrack = false;
    this.drifting = false;
    this.driftScore = 0;
    this.spin = 0; // slide velocity sideways (m/s)
    this.prevS = 0;
    this.x = 0; this.z = 0; this.y = 0; this.heading = 0;
  }

  placeAtGrid(slot) {
    this.x = slot.x; this.z = slot.z; this.y = slot.y;
    this.heading = slot.heading;
    const near = this.track.nearest(slot.x, slot.z);
    this.s = near.dist;
    this.d = near.lateral;
    this.speed = 0; this.lap = 1; this.finished = false;
  }

  get progress() { return (this.lap - 1) * this.track.length + this.s; }

  // input: {throttle 0..1, brake 0..1, steer -1..1, drift bool}, dt seconds.
  step(input, dt, raceTime) {
    if (this.finished) { // coast to a stop after the line
      this.speed = Math.max(0, this.speed - 18 * dt);
      this.advance(dt);
      return;
    }
    const top = this.def.top * KMH;
    const accel = this.def.accel * KMH;
    const grip = this.def.grip;
    const at = this.track.at(this.s + Math.max(8, this.speed * 0.5));
    const cornerLimit = this.track.cornerSpeed(this.s + this.speed * 0.6) * KMH;

    // Throttle / brake / drag.
    if (input.throttle > 0) this.speed += accel * input.throttle * dt * (1 - this.speed / (top * 1.06));
    if (input.brake > 0) this.speed -= 34 * input.brake * dt;
    this.speed -= this.speed * 0.12 * dt; // rolling drag
    if (this.speed < 0) this.speed = 0;

    // Corner overspeed: slide wide + scrub speed (early braking wins).
    if (this.speed > cornerLimit) {
      const over = this.speed - cornerLimit;
      this.spin += over * 0.9 * dt * (1.15 - grip);
      this.speed -= over * 0.55 * dt;
    }
    // Drifting: hold SPACE while steering — big slide, small speed cost, points.
    this.drifting = input.drift && Math.abs(input.steer) > 0.4 && this.speed > 14;
    if (this.drifting) {
      this.spin += input.steer * this.def.drift * 26 * dt;
      this.speed -= 2.5 * dt;
      this.driftScore += Math.abs(input.steer) * this.speed * dt * 0.12;
    }
    // Steering moves the car sideways; grip pulls the slide back.
    const steerRate = 11 * (1 - Math.min(1, this.speed / (top * 1.4)) * 0.45);
    this.d += input.steer * steerRate * dt * Math.min(1, this.speed / 8 + 0.25);
    this.d += this.spin * dt;
    this.spin *= Math.max(0, 1 - (2.2 + grip * 4.5) * dt);
    this.d = Math.max(-16, Math.min(16, this.d));

    // Off-track: beyond the road edge the car crawls (grass/gravel/sand).
    const half = RACE.roadWidth / 2;
    this.offTrack = Math.abs(this.d) > half + 0.6;
    if (this.offTrack) {
      this.speed = Math.min(this.speed, 16);
      this.speed -= 6 * dt;
      if (this.speed < 4) this.speed = 4;
    }

    // Visual yaw: points into the slide / steer.
    const targetYaw = -input.steer * 0.22 * Math.min(1, this.speed / 20) - this.spin * 0.028;
    this.yaw += (targetYaw - this.yaw) * Math.min(1, 8 * dt);

    this.advance(dt);

    // Lap counting: s wraps past the line. The grid sits just BEFORE the
    // line, so the first wrap only starts lap 1's clock — the grid-to-line
    // stub is not a timed lap (else BEST shows ~0.5s and the race runs a
    // lap short: stub + 2 full laps instead of 3 full laps).
    if (this.prevS > this.track.length * 0.75 && this.s < this.track.length * 0.25) {
      if (!this.timed) {
        this.timed = true;
        this.lapStart = raceTime;
      } else {
        const lapTime = raceTime - this.lapStart;
        this.lastLap = lapTime;
        if (!this.bestLap || lapTime < this.bestLap) this.bestLap = lapTime;
        this.lap += 1;
        this.lapStart = raceTime;
        if (this.lap > RACE.laps) {
          this.finished = true;
          this.finishTime = raceTime;
          this.lap = RACE.laps;
        }
      }
    }
  }

  advance(dt) {
    this.prevS = this.s;
    this.s += this.speed * dt;
    if (this.s >= this.track.length) this.s -= this.track.length;
    const at = this.track.at(this.s);
    this.x = at.point.x + at.normal.x * this.d;
    this.z = at.point.z + at.normal.z * this.d;
    this.y = at.point.y;
    this.heading = Math.atan2(at.tangent.x, at.tangent.z) + this.yaw;
  }
}
