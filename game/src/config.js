// Nusantara Grand Prix — static race data: tracks, cars, rules.
// One job: hold every number the game tunes from, in one place.
//
// v1.6: each track carries a full visual palette (4-stop sky gradient,
// horizon fog colour, low sun position, ground/road variation colours,
// neon rail colour) — see racing-visual-research-03dec.md §3.
// Gameplay numbers (laps, racers, handling) are UNCHANGED from v1.5.

export const RACE = {
  laps: 5,
  racers: 12, // player + 11 AI
  roadWidth: 14,
  countdownMs: 3000,
  maxSpeedKmh: 235,
};

export const TRACKS = [
  {
    id: 'jakarta',
    name: 'JAKARTA STREET CIRCUIT',
    short: 'Jakarta City',
    tag: '8 corners · flat · walls close',
    lengthHint: '1.9 KM',
    // v1.8 Pixar: warmer, more saturated noon (deep blue sky, warm pale horizon).
    skyTop: 0x1f6fd8, skyMid: 0x5fb8f0, skyLow: 0x9fd8f0, horizon: 0xffe0ae,
    sun: [260, 150, 120], sunColor: 0xffe9b8, sunIntensity: 2.0, hemi: 1.15,
    fogNear: 180, fogFar: 620,
    ground: 0x2f8f33, groundVar: [0x46a83c, 0x7fae3e],
    road: 0x33383f, roadVar: 0x4a5058, roadRough: 0.85, roadEnv: 0.55,
    rail: 0x19c8f0, cloudTint: 0xffffff,
    theme: 'city',
    // Closed loop of control points (x, z). y stays 0: flat street circuit.
    points: [
      [0, -260], [120, -250], [210, -190], [235, -90], [200, 10], [230, 110],
      [170, 200], [60, 235], [-60, 250], [-160, 200], [-230, 120], [-200, 20],
      [-235, -80], [-180, -180], [-90, -240],
    ],
  },
  {
    id: 'bromo',
    name: 'BROMO VOLCANO PASS',
    short: 'Bromo Mountains',
    tag: '7 hairpins · climbs 60 m · fog',
    lengthHint: '2.3 KM',
    // v1.8 Pixar: foggy morning, but warm — saturated blue sky, warm low
    // sun, green valley (was cold grey-blue all over).
    skyTop: 0x5f9ec4, skyMid: 0x9cc0dc, skyLow: 0xf0c8a0, horizon: 0xf2d3a8,
    sun: [240, 130, -80], sunColor: 0xffd9a0, sunIntensity: 1.8, hemi: 1.0,
    fogExp2: 0.0038,
    ground: 0x7a6a48, groundVar: [0x8a9a4a, 0x6a7a42],
    road: 0x44403a, roadVar: 0x5a5248, roadRough: 0.9, roadEnv: 0.4,
    rail: 0xff8a3d, cloudTint: 0xfff2df,
    theme: 'mountain',
    // y per point: the pass climbs and drops.
    points: [
      [0, -300, 0], [140, -280, 12], [240, -200, 28], [260, -60, 44], [190, 60, 58],
      [90, 130, 52], [-30, 170, 38], [-150, 150, 22], [-250, 60, 30], [-270, -70, 48],
      [-200, -190, 60], [-90, -260, 34],
    ],
  },
  {
    id: 'bali',
    name: 'BALI SUNSET COAST',
    short: 'Bali Coast',
    tag: '6 sweepers · sea side · sunset',
    lengthHint: '2.1 KM',
    // v1.8 Pixar: sunset pushed warmer and more saturated — deeper purple
    // top, hotter pink/orange mid, turquoise sea, warm sand.
    skyTop: 0x3d2a6e, skyMid: 0xf25e7e, skyLow: 0xff8a3d, horizon: 0xffdf9e,
    sun: [420, 70, -160], sunColor: 0xffc27a, sunIntensity: 2.0, hemi: 0.95,
    fogNear: 200, fogFar: 700,
    ground: 0xe0aa6a, groundVar: [0xd8a860, 0xf0c080],
    road: 0x3a3a44, roadVar: 0x4e4a52, roadRough: 0.7, roadEnv: 0.8,
    rail: 0xffb347, cloudTint: 0xffd9c4,
    sea: 0x1e7f9f, sand: 0xf2d29a,
    theme: 'coast',
    points: [
      [0, -280], [150, -260], [250, -180], [270, -40], [210, 80], [240, 190],
      [140, 260], [0, 240], [-140, 260], [-240, 190], [-260, 60], [-220, -70],
      [-240, -190], [-120, -260],
    ],
  },
];

// Six cars: silhouette + handling differ, so each plays differently.
// top: top speed km/h. accel: km/h gained per second at full throttle.
// grip: 0..1 cornering hold (higher = less slide). drift: slide bonus.
export const CARS = [
  { id: 'komodo', name: 'KOMODO GT', color: 0xff2e2e, body: 'gt', top: 235, accel: 62, grip: 0.62, drift: 0.55, blurb: 'Top speed king · low & wide' },
  { id: 'garuda', name: 'GARUDA RALLY', color: 0x1c7ed6, body: 'rally', top: 208, accel: 74, grip: 0.88, drift: 0.45, blurb: 'Grip monster · sticks to corners' },
  { id: 'cendrawasih', name: 'CENDRAWASIH F1', color: 0xffd23e, body: 'openwheel', top: 228, accel: 88, grip: 0.78, drift: 0.35, blurb: 'Rocket launch · open wheels' },
  { id: 'badak', name: 'BADAK PICKUP', color: 0x7d5a2e, body: 'pickup', top: 196, accel: 80, grip: 0.55, drift: 0.7, blurb: 'Heavy hauler · slides everywhere' },
  { id: 'elang', name: 'ELANG COUPE', color: 0x9d4edd, body: 'coupe', top: 218, accel: 68, grip: 0.72, drift: 0.5, blurb: 'Balanced all-rounder' },
  { id: 'naga', name: 'NAGA DRIFTER', color: 0x2ec4b6, body: 'drift', top: 212, accel: 70, grip: 0.42, drift: 1.0, blurb: 'Drift specialist · sideways is fast' },
];

// AI names shown in the standings (original characters, not real racers).
export const AI_NAMES = ['SRI', 'BUDI', 'AGUS', 'DEWI', 'RINA', 'JOKO', 'SARI', 'PUTRI', 'ANDI', 'MAYA', 'FAJAR'];
