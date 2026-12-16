// Guard behaviour: patrol a loop, grow suspicious, investigate, chase, then give up and search.
import { DETECTION, GUARD } from './config.js';
import { isSolid, tileCenter } from './levels.js';
import { hearsPlayer, sightRate } from './vision.js';

export const GUARD_PATROL = 'patrol';
export const GUARD_SUSPICIOUS = 'suspicious';
export const GUARD_CHASE = 'chase';
export const GUARD_SEARCH = 'search';

export function makeGuard(spec, index) {
  const post = tileCenter(spec.post[0], spec.post[1]);
  const type = spec.type ?? 'normal';
  return {
    x: post.x,
    y: post.y,
    facing: index % 2 === 0 ? 0 : Math.PI,
    route: spec.route.map(([col, row]) => tileCenter(col, row)),
    waypoint: 1 % spec.route.length,
    pause: 0,
    state: GUARD_PATROL,
    suspicion: 0,
    lastSeen: null,
    loseTimer: 0,
    searchTimer: 0,
    scanPhase: index * 1.7,
    stepPhase: index * 2.3,
    stallTime: 0,
    targetTime: 0,
    stallAnchor: { x: 0, y: 0 },
    stallTarget: '',
    slideDir: 0,
    // LANTERNWARD guard kinds: 'fast' patrols and chases quicker; 'lantern'
    // carries a lamp, so its cone reaches farther and spreads wider.
    type,
    speedMul: type === 'fast' ? 1.45 : 1,
    chaseMul: type === 'fast' ? 1.18 : 1,
    visionRange: type === 'lantern' ? GUARD.visionRange * 1.35 : GUARD.visionRange,
    visionHalfAngle: type === 'lantern' ? GUARD.visionHalfAngle * 1.25 : GUARD.visionHalfAngle,
  };
}

function steerToward(guard, targetX, targetY, speed, dt, level) {
  const dx = targetX - guard.x;
  const dy = targetY - guard.y;
  const distance = Math.hypot(dx, dy);
  if (distance < 4) return true;
  const desired = Math.atan2(dy, dx);
  let turn = desired - guard.facing;
  while (turn > Math.PI) turn -= Math.PI * 2;
  while (turn < -Math.PI) turn += Math.PI * 2;
  guard.facing += Math.max(-3.4 * dt, Math.min(3.4 * dt, turn));
  const r = GUARD.radius - 3;
  const blockedAt = (x, y) =>
    isSolid(level, x - r, y - r) || isSolid(level, x + r, y - r) ||
    isSolid(level, x - r, y + r) || isSolid(level, x + r, y + r);
  // Slide along cover instead of wedging on corners: try the facing direction
  // and widening deflections (each axis separately). A step that closes on
  // the target wins; when no step closes (a wall face dead ahead), slide
  // perpendicular in one consistent direction to round the corner, with
  // backward steps as the last escape from a face the guard overlaps.
  const candidates = [];
  for (const deflect of [0, 0.5, -0.5, 1.0, -1.0, 1.57, -1.57, 2.2, -2.2, Math.PI]) {
    const angle = guard.facing + deflect;
    const stepX = Math.cos(angle) * speed * dt;
    const stepY = Math.sin(angle) * speed * dt;
    let nx = guard.x;
    let ny = guard.y;
    if (!blockedAt(nx + stepX, ny)) nx += stepX;
    if (!blockedAt(nx, ny + stepY)) ny += stepY;
    if (nx === guard.x && ny === guard.y) continue;
    candidates.push({ x: nx, y: ny, deflect, dist: Math.hypot(targetX - nx, targetY - ny) });
  }
  // A forward step that closes on the target wins outright. Otherwise the
  // guard commits to sliding along the wall on one side (slideDir) until
  // forward progress resumes — without that commitment, north and south
  // slides cancel out and the guard oscillates against the wall face.
  let bestStep = null;
  let bestStepDist = Infinity;
  for (const c of candidates) {
    if (Math.abs(c.deflect) <= 0.5 && c.dist < distance - 0.02 && c.dist < bestStepDist) {
      bestStepDist = c.dist;
      bestStep = c;
    }
  }
  if (bestStep) {
    guard.slideDir = 0;
  } else {
    const order = guard.slideDir
      ? [guard.slideDir * 1.57, guard.slideDir * 1.0, guard.slideDir * 2.2, -guard.slideDir * 1.57, -guard.slideDir * 2.2, Math.PI]
      : [1.57, -1.57, 1.0, -1.0, 2.2, -2.2, Math.PI];
    for (const deflect of order) {
      bestStep = candidates.find((c) => c.deflect === deflect) ?? null;
      if (bestStep) {
        if (Math.abs(deflect) > 0.5 && Math.abs(deflect) < 3) guard.slideDir = Math.sign(deflect);
        break;
      }
    }
    if (!bestStep && candidates.length) bestStep = candidates[0];
  }
  if (bestStep) {
    guard.x = bestStep.x;
    guard.y = bestStep.y;
  } else {
    guard.facing += 1.9 * dt;
  }
  guard.stepPhase += dt * 6;
  // If cover truly pins the guard (no real movement for a while, or a very
  // long detour), treat the spot as reached so patrols and searches move on
  // instead of grinding a wall forever.
  const targetKey = `${Math.round(targetX)},${Math.round(targetY)}`;
  if (guard.stallTarget !== targetKey) {
    guard.stallTarget = targetKey;
    guard.stallAnchor = { x: guard.x, y: guard.y };
    guard.stallTime = 0;
    guard.targetTime = 0;
    guard.slideDir = 0;
  } else {
    guard.targetTime += dt;
    if (Math.hypot(guard.x - guard.stallAnchor.x, guard.y - guard.stallAnchor.y) > 6) {
      guard.stallAnchor = { x: guard.x, y: guard.y };
      guard.stallTime = 0;
    } else {
      guard.stallTime += dt;
    }
    if (guard.stallTime > 2.2 || guard.targetTime > 12) {
      guard.stallTime = 0;
      guard.targetTime = 0;
      guard.stallTarget = '';
      return true;
    }
  }
  return distance < 10;
}

/**
 * Advance one guard. Returns 'caught' when the guard lays hands on the player,
 * 'spotted' on the step suspicion first becomes a chase, otherwise null.
 */
export function updateGuard(level, guard, player, dt) {
  const rate = sightRate(level, guard, player);
  const heard = hearsPlayer(guard, player);
  let event = null;

  if (rate > 0) {
    guard.suspicion = Math.min(1, guard.suspicion + rate * dt);
    guard.lastSeen = { x: player.x, y: player.y };
    guard.loseTimer = 0;
  } else {
    guard.loseTimer += dt;
    // Suspicion cools on patrol; while investigating or searching the guard
    // stays committed to the spot that drew it (a noise, a glimpse, a stone).
    if (guard.state === GUARD_PATROL) {
      guard.suspicion = Math.max(0, guard.suspicion - DETECTION.decay * dt);
    }
  }
  if (heard && guard.state === GUARD_PATROL) {
    guard.suspicion = Math.max(guard.suspicion, DETECTION.suspiciousAt);
    guard.lastSeen = { x: player.x, y: player.y };
  }

  if (guard.suspicion >= DETECTION.alertAt && guard.state !== GUARD_CHASE) {
    guard.state = GUARD_CHASE;
    event = 'spotted';
  } else if (guard.suspicion >= DETECTION.suspiciousAt && guard.state === GUARD_PATROL) {
    guard.state = GUARD_SUSPICIOUS;
  }

  if (guard.state === GUARD_PATROL) {
    if (guard.pause > 0) {
      guard.pause -= dt;
      guard.scanPhase += dt;
      guard.facing += Math.sin(guard.scanPhase * 1.4) * 0.9 * dt;
    } else {
      const target = guard.route[guard.waypoint];
      if (steerToward(guard, target.x, target.y, GUARD.patrolSpeed * guard.speedMul, dt, level)) {
        guard.waypoint = (guard.waypoint + 1) % guard.route.length;
        guard.pause = GUARD.pauseAtWaypoint;
      }
    }
  } else if (guard.state === GUARD_SUSPICIOUS) {
    if (guard.lastSeen) {
      const arrived = steerToward(guard, guard.lastSeen.x, guard.lastSeen.y, GUARD.investigateSpeed * guard.speedMul, dt, level);
      if (arrived && rate === 0) {
        guard.state = GUARD_SEARCH;
        guard.searchTimer = GUARD.searchSeconds;
      }
    }
    if (guard.suspicion <= 0.02) guard.state = GUARD_PATROL;
  } else if (guard.state === GUARD_CHASE) {
    const target = rate > 0 ? player : guard.lastSeen;
    if (target) steerToward(guard, target.x, target.y, GUARD.chaseSpeed * guard.chaseMul, dt, level);
    if (guard.loseTimer > DETECTION.loseSightSeconds) {
      guard.state = GUARD_SEARCH;
      guard.searchTimer = GUARD.searchSeconds;
      guard.suspicion = 0.55;
    }
  } else if (guard.state === GUARD_SEARCH) {
    guard.searchTimer -= dt;
    guard.scanPhase += dt;
    guard.facing += Math.sin(guard.scanPhase * 2.2) * 1.6 * dt;
    if (guard.searchTimer <= 0) {
      guard.state = GUARD_PATROL;
      guard.suspicion = 0;
      guard.lastSeen = null;
    }
  }

  const gap = Math.hypot(player.x - guard.x, player.y - guard.y);
  if (gap <= GUARD.catchRange && (rate > 0 || guard.state === GUARD_CHASE)) return 'caught';
  return event;
}
