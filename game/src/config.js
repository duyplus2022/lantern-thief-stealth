// Lantern Thief tuning: field size, speeds, vision and detection numbers in one place.
export const FIELD = { width: 1280, height: 800, tile: 40, cols: 32, rows: 20 };
export const STEP = 1 / 60;

export const PLAYER = {
  radius: 13,
  walkSpeed: 168,
  sneakSpeed: 84,
  runSpeed: 252,
  noiseWalk: 46,
  noiseRun: 118,
  noiseSneak: 0,
};

export const GUARD = {
  radius: 14,
  patrolSpeed: 62,
  investigateSpeed: 104,
  chaseSpeed: 196,
  visionRange: 238,
  visionHalfAngle: 0.62,
  hearRange: 150,
  catchRange: 26,
  pauseAtWaypoint: 1.1,
  searchSeconds: 2.6,
};

export const DETECTION = {
  fillNear: 2.6,
  fillFar: 0.5,
  sneakFactor: 0.42,
  bushFactor: 0.1,
  decay: 0.65,
  suspiciousAt: 0.35,
  alertAt: 1,
  loseSightSeconds: 3.2,
  // Edge of the cone is peripheral vision: suspicion grows slower there, so
  // brushing the rim of a cone is a warning, not an instant spot.
  peripheralFactor: 0.45,
  // Bumping right up behind a guard is felt even outside the cone.
  proximityRange: 36,
  proximityRate: 0.5,
  // Walls and crates muffle footsteps: hearing range through cover is halved.
  wallMuffle: 0.5,
  // A guard who is already suspicious turns toward a glimpse much faster.
  alertTurnBoost: 2.1,
};

export const STONE = {
  perLevel: 3,
  range: 155,
  hearRange: 175,
  flightSeconds: 0.45,
  lingerSeconds: 1.2,
};

export const LANTERNS_PER_LEVEL = 3;
export const MAX_STRIKES = 3;
