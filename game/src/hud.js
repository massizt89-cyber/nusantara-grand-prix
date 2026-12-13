// HUD: DOM readouts + the track-map canvas. One job: show the race state
// big and readable — lap, position, speed, times, minimap, messages.

import { RACE } from './config.js';

export function fmtTime(t) {
  if (!t || !isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

export class Hud {
  constructor() {
    this.el = {
      hud: document.getElementById('hud'),
      lap: document.getElementById('hud-lap'),
      pos: document.getElementById('hud-pos'),
      gap: document.getElementById('hud-gap'),
      track: document.getElementById('hud-track'),
      time: document.getElementById('hud-time'),
      laptime: document.getElementById('hud-laptime'),
      best: document.getElementById('hud-best'),
      speed: document.getElementById('hud-speed-num'),
      car: document.getElementById('hud-car'),
      drift: document.getElementById('hud-drift'),
      driftPts: document.getElementById('hud-drift-pts'),
      center: document.getElementById('hud-center'),
      toast: document.getElementById('hud-toast'),
      map: document.getElementById('minimap'),
      mapLabel: document.getElementById('hud-minimap-label'),
    };
    this.mapCtx = this.el.map.getContext('2d');
    this.toastUntil = 0;
    this.centerUntil = 0;
  }

  show() { this.el.hud.classList.remove('hidden'); }
  hide() { this.el.hud.classList.add('hidden'); }

  center(text, small = false) {
    this.el.center.textContent = text;
    this.el.center.classList.toggle('small', small);
    this.centerUntil = performance.now() + 900;
  }

  toast(text, ms = 2200) {
    this.el.toast.textContent = text;
    this.toastUntil = performance.now() + ms;
  }

  update(game, nowMs) {
    if (nowMs > this.centerUntil) this.el.center.textContent = '';
    if (nowMs > this.toastUntil) this.el.toast.textContent = '';
    const p = game.player;
    const track = game.track;
    this.el.lap.textContent = p.finished ? 'FINISH!' : `LAP ${Math.min(RACE.laps, p.lap)}/${RACE.laps}`;
    this.el.pos.textContent = String(game.positionOf(p));
    this.el.track.textContent = track.def.name;
    const leader = game.leader();
    const gap = leader === p ? 0 : leader.progress - p.progress;
    this.el.gap.textContent = leader === p ? 'LEADER' : `+${(gap / Math.max(1, Math.max(leader.speed, p.speed, 1))).toFixed(1)}s`;
    this.el.time.textContent = fmtTime(game.raceTime);
    this.el.laptime.textContent = fmtTime(p.lastLap);
    this.el.best.textContent = fmtTime(p.bestLap);
    this.el.speed.textContent = String(Math.round(p.speed * 3.6));
    // v1.6: speed number glows gold past 200 km/h.
    this.el.speed.classList.toggle('hot', p.speed * 3.6 > 200);
    this.el.car.textContent = p.def.name;
    if (p.drifting) {
      this.el.drift.classList.remove('hidden');
      this.el.driftPts.textContent = String(Math.round(p.driftScore));
    } else {
      this.el.drift.classList.add('hidden');
    }
    this.drawMinimap(game);
  }

  drawMinimap(game) {
    const ctx = this.mapCtx;
    const W = 220, H = 150;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(6,20,32,0.9)';
    ctx.fillRect(0, 0, W, H);
    const pts = game.track.samples;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const s of pts) {
      minX = Math.min(minX, s.point.x); maxX = Math.max(maxX, s.point.x);
      minZ = Math.min(minZ, s.point.z); maxZ = Math.max(maxZ, s.point.z);
    }
    const sx = (W - 16) / Math.max(1, maxX - minX);
    const sz = (H - 16) / Math.max(1, maxZ - minZ);
    const sc = Math.min(sx, sz);
    const ox = (W - (maxX - minX) * sc) / 2 - minX * sc;
    const oz = (H - (maxZ - minZ) * sc) / 2 - minZ * sc;
    const px = (x) => x * sc + ox;
    const pz = (z) => z * sc + oz;
    ctx.strokeStyle = '#888888';
    ctx.lineWidth = 5;
    ctx.beginPath();
    pts.forEach((s, i) => { if (i === 0) ctx.moveTo(px(s.point.x), pz(s.point.z)); else ctx.lineTo(px(s.point.x), pz(s.point.z)); });
    ctx.closePath();
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Start line tick.
    const s0 = game.track.at(0);
    ctx.fillStyle = '#ffd23e';
    ctx.fillRect(px(s0.point.x) - 3, pz(s0.point.z) - 3, 6, 6);
    // Racers: player gold, rivals white.
    for (const r of game.racers) {
      ctx.fillStyle = r.isPlayer ? '#ffd23e' : '#ffffff';
      ctx.beginPath();
      ctx.arc(px(r.x), pz(r.z), r.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
