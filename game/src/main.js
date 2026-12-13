// Nusantara Grand Prix — game entry point.
// One job: own the loop, the race states and the camera, and wire the
// modules (track, cars, physics, AI, world, HUD, sound, input) together.

import * as THREE from 'three';
import { RACE, TRACKS, CARS, AI_NAMES } from './config.js';
import { Track } from './tracks.js';
import { buildCarMesh } from './cars.js';
import { Racer } from './physics.js';
import { AiDriver, resolveCollisions } from './ai.js';
import { World } from './world.js';
import { Hud, fmtTime } from './hud.js';
import { Sound } from './audio.js';
import { Input } from './input.js';
import { parseShot, applyShot } from './shots.js';

window.__errors = [];
window.addEventListener('error', (e) => window.__errors.push(String(e.message || e.error)));

const params = parseShot();
const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
// ?lowfx=1 disables shadows (headless playtest speed; screenshots keep them).
renderer.shadowMap.enabled = params.lowfx !== 1;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
// v1.6: cinematic tone mapping (ACES) so the gradient sky + env map read
// as colour, not flat paint. Exposure ~1.1 per the visual research.
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;

function resize() {
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
}

const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 2000);
resize();
window.addEventListener('resize', resize);

const input = new Input();
const sound = new Sound();
const hud = new Hud();

class Game {
  constructor(trackIndex, carIndex) {
    this.trackDef = TRACKS[trackIndex % TRACKS.length];
    this.carDef = CARS[carIndex % CARS.length];
    this.track = new Track(this.trackDef);
    this.world = new World(this.track);
    this.world.buildEnvMap(renderer); // procedural sky env map (v1.6)
    this.scene = this.world.scene;
    this.state = 'menu'; // menu | countdown | racing | finishing | finished | paused
    this.raceTime = 0;
    this.countdownAt = 0;
    this.countdownShown = 0;
    this.finishAt = 0;
    this.turbo = params.turbo || 1;
    this.racers = [];
    this.aiDrivers = [];
    this.shotCam = null;
    this.lastLapShown = 1;
    this.buildRacers();
  }

  buildRacers() {
    // Player + 11 AI, each a different car silhouette.
    const order = [this.carDef, ...CARS.filter((c) => c !== this.carDef)];
    const defs = [this.carDef];
    for (let i = 0; i < RACE.racers - 1; i++) defs.push(order[(i + 1) % order.length]);
    this.racers = defs.map((def, i) => {
      const r = new Racer(this.track, def, i === 0);
      r.name = i === 0 ? 'YOU' : AI_NAMES[i - 1];
      r.mesh = buildCarMesh(def);
      this.scene.add(r.mesh);
      return r;
    });
    this.player = this.racers[0];
    this.aiDrivers = this.racers.slice(1).map((r, i) =>
      new AiDriver(r, 1000 + i * 77 + params.seed, 0.92 + (i % 5) * 0.025));
    // Grid: player starts 12th (last) — the comeback is the game.
    this.racers.forEach((r, i) => {
      const slot = this.track.gridSlot(Math.floor(i / 2), i % 2);
      r.placeAtGrid(slot);
    });
    // Reverse grid order so the player is at the back.
    this.racers.reverse();
    this.racers.forEach((r, i) => {
      const slot = this.track.gridSlot(Math.floor(i / 2), i % 2);
      r.placeAtGrid(slot);
    });
    this.racers.reverse();
  }

  startRace() {
    document.getElementById('menu').classList.add('hidden');
    document.getElementById('results').classList.add('hidden');
    hud.show();
    this.state = 'countdown';
    this.countdownAt = performance.now();
    this.countdownShown = 0;
    this.raceTime = 0;
    this.lastLapShown = 1;
    this.racers.forEach((r) => { r.lapStart = 0; r.lap = 1; });
    sound.ensure();
    hud.center('3');
    sound.beep(440, 0.14);
  }

  positionOf(racer) {
    const sorted = [...this.racers].sort((a, b) => {
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      return b.progress - a.progress;
    });
    return sorted.indexOf(racer) + 1;
  }

  leader() {
    return [...this.racers].sort((a, b) => b.progress - a.progress)[0];
  }

  step(dt) {
    if (this.state === 'countdown') {
      const el = (performance.now() - this.countdownAt) / 1000;
      const n = Math.min(3, Math.floor(el / 0.75) + 1);
      if (n !== this.countdownShown && el < 2.25) {
        this.countdownShown = n;
        hud.center(String(4 - n));
        sound.beep(440, 0.14);
      }
      if (el >= 2.25) {
        this.state = 'racing';
        hud.center('GO!', true);
        sound.beep(880, 0.35);
        this.raceTime = 0;
        this.racers.forEach((r) => { r.lapStart = 0; });
      }
      return;
    }
    if (this.state !== 'racing' && this.state !== 'finishing') return;
    this.raceTime += dt;
    const p = this.player;
    let drv = null;
    if (params.autodrive) {
      if (!this.playerAi) this.playerAi = new AiDriver(p, 4242, 1.0);
      this.playerAi.step(dt, this.raceTime, p.progress, this.racers);
    } else {
      drv = input.drive();
      p.step(drv, dt, this.raceTime);
    }
    for (const d of this.aiDrivers) d.step(dt, this.raceTime, p.progress, this.racers);
    resolveCollisions(this.racers);
    // Skid marks + sound while drifting.
    if (p.drifting && Math.random() < 0.6) {
      this.world.addSkid(p.x, p.y, p.z, p.heading);
    }
    // v1.6 input-driven effects: brake light, boost flame, drift smoke, dust.
    const pm = p.mesh.userData;
    if (pm.brake) pm.brake.material.emissiveIntensity = drv && drv.brake ? 2.6 : 0.6;
    if (pm.flame) pm.flame.visible = !!drv && drv.throttle > 0 && p.speed * 3.6 > 150;
    if (p.drifting && Math.random() < 0.5) {
      this.world.addSmoke(
        p.x - Math.sin(p.heading) * 1.9, p.y + 0.5, p.z - Math.cos(p.heading) * 1.9,
        1.7, 1.1, 0xeeeeee, 0.38,
      );
    }
    if (!p.drifting && p.speed * 3.6 > 180 && Math.random() < 0.22) {
      this.world.addSmoke(
        p.x + (Math.random() - 0.5) * 4, p.y + 0.4, p.z - Math.cos(p.heading) * 2,
        1.2, 0.9, 0xcbb890, 0.22,
      );
    }
    sound.engine(p.speed * 3.6, this.state === 'racing');
    sound.skid(p.drifting || p.offTrack);
    // Lap toasts.
    if (p.lap !== this.lastLapShown && !p.finished) {
      this.lastLapShown = p.lap;
      if (p.lap === RACE.laps) hud.toast('FINAL LAP!');
      else hud.toast(`LAP ${p.lap}/${RACE.laps}`);
      sound.beep(660, 0.2);
    }
    if (p.finished && this.state === 'racing') {
      this.state = 'finishing';
      this.finishAt = performance.now();
      hud.toast(p.finishTime && this.positionOf(p) === 1 ? 'YOU WIN!' : `FINISH — P${this.positionOf(p)}`);
      sound.fanfare();
    }
    if (this.state === 'finishing' && performance.now() - this.finishAt > 1600) {
      this.state = 'finished';
      this.showResults();
    }
  }

  showResults() {
    const rows = this.standings();
    const el = document.getElementById('results-standings');
    el.innerHTML = rows.map((r, i) =>
      `<div class="row${r.isPlayer ? ' me' : ''}"><span>${i + 1}. ${r.name} — ${r.car}</span><span>${fmtTime(r.time)}</span></div>`).join('');
    document.getElementById('results-title').textContent =
      this.positionOf(this.player) === 1 ? 'YOU WIN!' : `P${this.positionOf(this.player)} — FINISH!`;
    document.getElementById('results-times').textContent =
      `Your best lap ${fmtTime(this.player.bestLap)} · Drift score ${Math.round(this.player.driftScore)} · Track: ${this.trackDef.name}`;
    document.getElementById('results').classList.remove('hidden');
    sound.engine(0, false);
    sound.skid(false);
  }

  // Final order: finished cars by time, the rest projected by progress.
  standings() {
    const now = this.raceTime;
    const withTime = this.racers.map((r) => {
      let time;
      if (r.finished) time = r.finishTime;
      else {
        const remaining = (RACE.laps - r.lap) * this.track.length + (this.track.length - r.s);
        const avg = Math.max(12, r.speed || 20);
        time = now + remaining / avg;
      }
      return { name: r.name, car: r.def.name, time, isPlayer: r.isPlayer, finished: r.finished };
    });
    withTime.sort((a, b) => a.time - b.time);
    return withTime;
  }

  updateMeshes() {
    for (const r of this.racers) {
      r.mesh.position.set(r.x, r.y + 0.02, r.z);
      r.mesh.rotation.y = r.heading;
      // Body roll into corners + pitch on accel: the speed you can see.
      const at = this.track.at(r.s);
      r.mesh.rotation.z = -r.yaw * 0.35;
      r.mesh.position.y = r.y + 0.02 + Math.abs(Math.sin(r.s * 0.05)) * 0.01;
      void at;
    }
  }

  updateCamera(dt) {
    const p = this.player;
    const fwd = new THREE.Vector3(Math.sin(p.heading), 0, Math.cos(p.heading));
    let targetPos;
    let lookAt;
    if (this.shotCam) {
      const c = this.shotCam;
      if (c.mode === 'finish') {
        // Chase through the gantry: player rear + line + banner, text readable.
        targetPos = new THREE.Vector3(p.x, p.y, p.z).addScaledVector(fwd, -c.back).add(new THREE.Vector3(0, c.height, 0));
        targetPos.x += Math.cos(p.heading) * c.side;
        targetPos.z -= Math.sin(p.heading) * c.side;
        lookAt = new THREE.Vector3(p.x, p.y + 1.2, p.z).addScaledVector(fwd, 18);
      } else if (c.mode === 'side') {
        const side = new THREE.Vector3(Math.cos(p.heading), 0, -Math.sin(p.heading));
        targetPos = new THREE.Vector3(p.x, p.y, p.z).addScaledVector(side, c.side).add(new THREE.Vector3(0, c.height, 0));
        lookAt = new THREE.Vector3(p.x, p.y + 1, p.z);
      } else if (c.mode === 'grid') {
        targetPos = new THREE.Vector3(p.x, p.y, p.z).addScaledVector(fwd, 15).add(new THREE.Vector3(0, c.height, 0));
        targetPos.x += Math.cos(p.heading) * c.side;
        targetPos.z -= Math.sin(p.heading) * c.side;
        lookAt = new THREE.Vector3(p.x, p.y + 1, p.z);
      } else {
        targetPos = new THREE.Vector3(p.x, p.y, p.z).addScaledVector(fwd, -c.back).add(new THREE.Vector3(0, c.height, 0));
        lookAt = new THREE.Vector3(p.x, p.y + 1.2, p.z).addScaledVector(fwd, 14);
      }
      camera.position.copy(targetPos);
      camera.lookAt(lookAt);
      return;
    }
    if (this.state === 'menu') {
      // Slow orbit around the grid while the menu is up.
      const t = performance.now() / 1000;
      const c = this.track.at(0);
      camera.position.set(
        c.point.x + Math.sin(t * 0.12) * 55,
        c.point.y + 16,
        c.point.z + Math.cos(t * 0.12) * 55,
      );
      camera.lookAt(c.point.x, c.point.y + 2, c.point.z);
      return;
    }
    // v1.6: lower chase camera (Burnout — low + close reads as fast).
    // Push-in while finishing: the camera creeps towards the car.
    const finishingK = this.state === 'finishing'
      ? Math.min(2.5, (performance.now() - this.finishAt) / 1600 * 2.5) : 0;
    const dist = 10.5 - finishingK;
    const height = 3.6;
    const desired = new THREE.Vector3(p.x, p.y, p.z)
      .addScaledVector(fwd, -dist)
      .add(new THREE.Vector3(0, height, 0));
    const k = 1 - Math.pow(0.0001, dt);
    camera.position.lerp(desired, k);
    lookAt = new THREE.Vector3(p.x, p.y + 1.4, p.z).addScaledVector(fwd, 16);
    camera.lookAt(lookAt);
    // v1.6: camera rolls into the drift, so the slide is visible.
    if (p.drifting) camera.rotateZ(-p.yaw * 0.3);
    // Speed feel: FOV widens as the car goes faster.
    const targetFov = 62 + (p.speed * 3.6 / RACE.maxSpeedKmh) * 20;
    if (Math.abs(camera.fov - targetFov) > 0.2) {
      camera.fov += (targetFov - camera.fov) * Math.min(1, 3 * dt);
      camera.updateProjectionMatrix();
    }
  }
}

// ---- boot ----
let game = new Game(params.track, params.car);

function buildMenu() {
  const tl = document.getElementById('track-list');
  TRACKS.forEach((t, i) => {
    const d = document.createElement('div');
    d.className = 'card' + (i === (params.track || 0) ? ' selected' : '');
    d.innerHTML = `<div class="card-name">${t.short.toUpperCase()}</div><div class="card-sub">${t.name}</div><div class="card-sub">${t.tag} · ${t.lengthHint}</div>`;
    d.onclick = () => {
      document.querySelectorAll('#track-list .card').forEach((c) => c.classList.remove('selected'));
      d.classList.add('selected');
      rebuild(i, selectedCar);
    };
    tl.appendChild(d);
  });
  const cl = document.getElementById('car-list');
  CARS.forEach((c, i) => {
    const d = document.createElement('div');
    d.className = 'card' + (i === (params.car || 0) ? ' selected' : '');
    const hex = '#' + c.color.toString(16).padStart(6, '0');
    const bar = (v, max) => '■'.repeat(Math.round((v / max) * 5)) + '□'.repeat(5 - Math.round((v / max) * 5));
    d.innerHTML = `<div class="card-name"><span class="swatch" style="background:${hex}"></span>${c.name}</div><div class="card-sub">${c.blurb}</div><div class="bars">SPD ${bar(c.top, 235)} · ACC ${bar(c.accel, 88)} · GRP ${bar(c.grip * 100, 100)}</div>`;
    d.onclick = () => {
      document.querySelectorAll('#car-list .card').forEach((x) => x.classList.remove('selected'));
      d.classList.add('selected');
      selectedCar = i;
      rebuild(selectedTrack, i);
    };
    cl.appendChild(d);
  });
}

let selectedTrack = params.track || 0;
let selectedCar = params.car || 0;
function rebuild(trackIndex, carIndex) {
  selectedTrack = trackIndex;
  selectedCar = carIndex;
  // Rebuild the world for the newly picked track (menu preview).
  game.scene = null;
  game = new Game(trackIndex, carIndex);
  if (params.shot) {
    game.shotCam = applyShot(game, params.shot);
    if (params.shot !== 'start') hud.show();
  }
}
buildMenu();

document.getElementById('start-btn').onclick = () => { sound.ensure(); game.startRace(); };
document.getElementById('again-btn').onclick = () => { rebuild(selectedTrack, selectedCar); game.startRace(); };
// v1.7: one way back to the menu, used by the results button, the HUD
// exit button (always visible mid-race) and the pause overlay button.
function goToMenu() {
  document.getElementById('results').classList.add('hidden');
  document.getElementById('pause').classList.add('hidden');
  document.getElementById('menu').classList.remove('hidden');
  hud.hide();
  rebuild(selectedTrack, selectedCar);
  game.state = 'menu';
}
document.getElementById('menu-btn').onclick = goToMenu;
document.getElementById('exit-btn').onclick = goToMenu;
document.getElementById('pause-exit-btn').onclick = goToMenu;
input.onKey = (code, down) => {
  if (!down) return;
  if (code === 'Enter' && game.state === 'menu') game.startRace();
  if (code === 'Escape' && (game.state === 'racing' || game.state === 'paused')) goToMenu();
  if (code === 'KeyP' && (game.state === 'racing' || game.state === 'paused')) {
    game.state = game.state === 'paused' ? 'racing' : 'paused';
    document.getElementById('pause').classList.toggle('hidden', game.state !== 'paused');
  }
  if (code === 'KeyM') sound.toggleMute();
  if (code === 'KeyR' && game.state === 'racing') {
    const p = game.player;
    p.d = 0;
    p.speed = Math.max(8, p.speed * 0.3);
    p.spin = 0;
    p.advance(0);
    hud.toast('RESET TO TRACK');
  }
};

// Deterministic shot states (screenshots): set up, hold, never advance time.
if (params.shot) {
  document.getElementById('menu').classList.add('hidden');
  game.shotCam = applyShot(game, params.shot);
  if (params.shot === 'start') hud.show();
  else if (params.shot !== 'results') hud.show();
  if (params.shot === 'results') game.showResults();
  if (params.shot === 'finish') hud.toast('FINISH! — 5/5', 60000);
  if (params.shot === 'drift') hud.toast('DRIFT ZONE', 60000);
  hud.update(game, performance.now());
}

// Main loop. ?turbo=N fast-forwards by running N small physics substeps
// per frame (stable: the step size never grows, only the count does).
let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  let dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (game.state === 'paused') {
    renderer.render(game.scene, camera);
    return;
  }
  if (!params.shot) {
    const n = Math.max(1, Math.round(game.turbo));
    for (let i = 0; i < n; i++) game.step(dt);
  } else if (params.shot === 'start') {
    // Hold the countdown at "3" for the start screenshot.
    hud.center('3');
  }
  game.updateMeshes();
  game.updateCamera(dt);
  game.world.update(game.player, dt); // shadow follow + particles (v1.6)
  if (game.state === 'racing' || game.state === 'finishing' || game.state === 'finished' || game.state === 'countdown' || params.shot) {
    hud.update(game, now);
  }
  renderer.render(game.scene, camera);
}
requestAnimationFrame(loop);

// Probe hook: the headless playtest reads this.
window.__game = {
  get state() { return game.state; },
  get raceTime() { return game.raceTime; },
  get lap() { return game.player.lap; },
  get position() { return game.positionOf(game.player); },
  get finished() { return game.player.finished; },
  get speedKmh() { return Math.round(game.player.speed * 3.6); },
  get racers() { return game.racers.map((r) => ({ name: r.name, lap: r.lap, s: Math.round(r.s), speed: Math.round(r.speed * 3.6), finished: r.finished })); },
  get standings() { return game.standings(); },
  start() { game.startRace(); },
};
