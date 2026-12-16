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
  const nextX = guard.x + Math.cos(guard.facing) * speed * dt;
  const nextY = guard.y + Math.sin(guard.facing) * speed * dt;
  const r = GUARD.radius - 3;
  const blocked =
    isSolid(level, nextX - r, nextY - r) || isSolid(level, nextX + r, nextY - r) ||
    isSolid(level, nextX - r, nextY + r) || isSolid(level, nextX + r, nextY + r);
  if (!blocked) {
    guard.x = nextX;
    guard.y = nextY;
  } else {
    guard.facing += 1.9 * dt;
  }
  guard.stepPhase += dt * 6;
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
    if (guard.state !== GUARD_CHASE) {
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
      if (steerToward(guard, target.x, target.y, GUARD.patrolSpeed, dt, level)) {
        guard.waypoint = (guard.waypoint + 1) % guard.route.length;
        guard.pause = GUARD.pauseAtWaypoint;
      }
    }
  } else if (guard.state === GUARD_SUSPICIOUS) {
    if (guard.lastSeen) {
      const arrived = steerToward(guard, guard.lastSeen.x, guard.lastSeen.y, GUARD.investigateSpeed, dt, level);
      if (arrived && rate === 0) {
        guard.state = GUARD_SEARCH;
        guard.searchTimer = GUARD.searchSeconds;
      }
    }
    if (guard.suspicion <= 0.02) guard.state = GUARD_PATROL;
  } else if (guard.state === GUARD_CHASE) {
    const target = rate > 0 ? player : guard.lastSeen;
    if (target) steerToward(guard, target.x, target.y, GUARD.chaseSpeed, dt, level);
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
