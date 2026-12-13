// Deterministic screenshot states: ?shot=start|play|drift|finish|results
// + top|high (v1.8 verification-only: same stagings, different camera hint)
// Each sets the race up at a fixed, readable moment and holds it there.
// The cover is the finish moment: the player crosses the line at speed,
// LAP 5/5 on the HUD, rivals right behind — the payoff, not an idle card.

import { RACE } from './config.js';

export function parseShot() {
  const q = new URLSearchParams(location.search);
  return {
    shot: q.get('shot') || '',
    seed: Number(q.get('seed') || 1),
    track: Number(q.get('track') || 0),
    car: Number(q.get('car') || 0),
    autodrive: q.get('autodrive') === '1',
    turbo: Number(q.get('turbo') || 1),
    lowfx: Number(q.get('lowfx') || 0),
  };
}

// Place every racer for a shot. Returns the camera hint for the shot.
export function applyShot(game, shot) {
  const track = game.track;
  const L = track.length;
  const place = (racer, s, d, speedKmh) => {
    racer.s = ((s % L) + L) % L;
    racer.d = d;
    racer.speed = speedKmh / 3.6;
    racer.advance(0);
  };
  // v1.8 verification-only: reuse a real staging, only the camera hint
  // differs — both hints use EXISTING camera modes in main.js updateCamera,
  // so no gameplay camera changes. 'top' = near-overhead (roof + hood must
  // read as shaped, not flat slabs); 'high' = high oblique over the track
  // (rooftops, canopies, barriers must read round from above too).
  if (shot === 'top') {
    applyShot(game, 'finish');
    return { mode: 'side', height: 38, side: 0.5 };
  }
  if (shot === 'high') {
    applyShot(game, 'play');
    return { mode: 'finish', height: 45, back: 35, side: 15 };
  }
  if (shot === 'start') {
    game.racers.forEach((r, i) => {
      const slot = track.gridSlot(Math.floor(i / 2), i % 2);
      r.placeAtGrid(slot);
      r.speed = 0;
    });
    game.state = 'countdown';
    game.countdownAt = performance.now();
    game.countdownShown = 3;
    return { mode: 'grid', height: 6, back: 16, side: 10 };
  }
  if (shot === 'play') {
    // Lap 3, player chasing three backmarkers (a lap down, so the player
    // still leads), the rest of the field behind — no car crowds the camera.
    game.state = 'racing';
    game.raceTime = 72.4;
    game.racers.forEach((r, i) => {
      if (i === 0) {
        place(r, L * 0.32, 2, 165);
        r.lap = 3;
      } else if (i <= 3) {
        place(r, L * 0.32 + i * 13, (i % 2 ? -1 : 1) * (2.5 + i), 168 - i * 3);
        r.lap = 2; // backmarkers, a lap down
      } else {
        place(r, L * 0.32 - (i - 2) * 15, (i % 2 ? -1 : 1) * (3 + (i % 3)), 162 - i * 3);
        r.lap = 3;
      }
      r.lapStart = 62.4;
    });
    game.player.lap = 3;
    game.player.lastLap = 31.2;
    game.player.bestLap = 31.2;
    return { mode: 'chase', height: 5, back: 13, side: 0 };
  }
  if (shot === 'drift') {
    // Player mid-drift on a hairpin, smoke + skid, rivals alongside.
    game.state = 'racing';
    game.raceTime = 48.1;
    game.racers.forEach((r, i) => {
      const s = L * 0.55 - i * 11;
      place(r, s, (i % 2 ? -1 : 1) * (3 + i), 118 - i * 6);
      r.lap = 2;
    });
    const p = game.player;
    p.drifting = true;
    p.yaw = -0.5;
    p.driftScore = 1240;
    p.lap = 2;
    p.lastLap = 33.8;
    p.bestLap = 31.4;
    // Skid marks trail behind the car along its heading, two wheel lines.
    const fx = Math.sin(p.heading);
    const fz = Math.cos(p.heading);
    for (let i = 1; i <= 24; i++) {
      for (const side of [-0.85, 0.85]) {
        const lx = Math.cos(p.heading) * side;
        const lz = -Math.sin(p.heading) * side;
        game.world.addSkid(p.x - fx * i * 0.9 + lx, p.y, p.z - fz * i * 0.9 + lz, p.heading);
      }
    }
    // v1.6: static drift-smoke puffs along the skid trail (life > 100 =
    // never rise or fade — staged, deterministic).
    for (let i = 1; i <= 10; i++) {
      game.world.addSmoke(
        p.x - fx * i * 1.9, p.y + 0.6, p.z - fz * i * 1.9,
        2.2 + i * 0.15, 999, 0xeeeeee, 0.32,
      );
    }
    return { mode: 'side', height: 3.5, back: 8, side: 9 };
  }
  if (shot === 'finish') {
    // THE COVER: player 2 m from the line, LAP 5/5, one rival wheel-to-
    // wheel on the left, the rest well behind the camera — the player car
    // stays fully in frame with the line and the banner.
    game.state = 'racing';
    game.raceTime = 159.4;
    const behind = [0, 4, 26, 40, 56, 74, 92, 112, 130, 150, 168, 188];
    const lats = [2.5, -5, 4, -3.5, 5, -4, 3, -2.5, 4.5, -3, 2, -4.5];
    game.racers.forEach((r, i) => {
      place(r, L - 2 - behind[i], lats[i], 198 - i * 3);
      r.lap = 5;
      r.lapStart = 127.6;
      r.lastLap = 31.9;
    });
    const p = game.player;
    p.lap = 5;
    p.lastLap = 31.9;
    p.bestLap = 31.4;
    p.speed = 205 / 3.6;
    // v1.6: Bali sunset cover — lower + closer camera, car bigger in frame.
    if (game.trackDef.id === 'bali') return { mode: 'finish', height: 5, back: 15, side: 4 };
    return { mode: 'finish', height: 6, back: 18, side: 5 };
  }
  if (shot === 'results') {
    game.state = 'finished';
    game.raceTime = 160.2;
    game.racers.forEach((r, i) => {
      r.finished = true;
      r.finishTime = 160.2 + i * 0.6;
      r.lap = 5;
      r.lastLap = 31.9 + i * 0.4;
      r.bestLap = 31.4 + i * 0.3;
      place(r, 20 + i * 12, (i % 2 ? -1 : 1) * 3, 40);
    });
    return { mode: 'results', height: 7, back: 20, side: 0 };
  }
  return null;
}
