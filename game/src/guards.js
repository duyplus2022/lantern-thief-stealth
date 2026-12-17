// Guard behaviour: patrol a loop, grow suspicious, investigate, chase, then
// search the last place the thief was seen before giving up. Guards navigate
// with a tile-grid breadth-first search, so a patrol always completes its
// loop around stalls and crates instead of wedging on a corner, and a chase
// routes around cover the way a watchman who knows the market would.
import { DETECTION, FIELD, GUARD } from './config.js';
import { isSolid, tileCenter } from './levels.js';
import { hearsPlayer, sightRate } from './vision.js';

export const GUARD_PATROL = 'patrol';
export const GUARD_SUSPICIOUS = 'suspicious';
export const GUARD_CHASE = 'chase';
export const GUARD_SEARCH = 'search';

const TURN_RATE = 3.4;

export function makeGuard(spec, index, difficulty = null) {
  const post = tileCenter(spec.post[0], spec.post[1]);
  const d = difficulty ?? { patrolMul: 1, chaseMul: 1, visionMul: 1, detectionMul: 1 };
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
    searchStep: 0,
    scanPhase: index * 1.7,
    stepPhase: index * 2.3,
    path: [],
    pathGoal: '',
    repathTimer: 0,
    stallAnchor: { x: post.x, y: post.y },
    stallTime: 0,
    patrolMul: d.patrolMul,
    chaseMul: d.chaseMul,
    visionRange: GUARD.visionRange * d.visionMul,
    detectionMul: d.detectionMul,
  };
}

function tileOf(x, y) {
  return [Math.floor(x / FIELD.tile), Math.floor(y / FIELD.tile)];
}

function tileOpen(level, col, row) {
  if (col < 0 || row < 0 || col >= FIELD.cols || row >= FIELD.rows) return false;
  const c = tileCenter(col, row);
  return !isSolid(level, c.x, c.y);
}

/** Breadth-first path of tile centres from one point to another, or null. */
export function findPath(level, fromX, fromY, toX, toY) {
  const [sc, sr] = tileOf(fromX, fromY);
  const [gc, gr] = tileOf(toX, toY);
  if (!tileOpen(level, gc, gr)) return null;
  if (sc === gc && sr === gr) return [{ x: toX, y: toY }];
  const total = FIELD.cols * FIELD.rows;
  const prev = new Int32Array(total).fill(-2);
  const startKey = sr * FIELD.cols + sc;
  const goalKey = gr * FIELD.cols + gc;
  prev[startKey] = -1;
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;
  queue[tail++] = startKey;
  while (head < tail && prev[goalKey] === -2) {
    const cur = queue[head++];
    const c = cur % FIELD.cols;
    const r = (cur - c) / FIELD.cols;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nc = c + dc;
      const nr = r + dr;
      if (nc < 0 || nr < 0 || nc >= FIELD.cols || nr >= FIELD.rows) continue;
      const nk = nr * FIELD.cols + nc;
      if (prev[nk] !== -2 || !tileOpen(level, nc, nr)) continue;
      prev[nk] = cur;
      queue[tail++] = nk;
    }
  }
  if (prev[goalKey] === -2) return null;
  const points = [];
  let cur = goalKey;
  while (cur !== -1 && cur !== startKey) {
    const c = cur % FIELD.cols;
    const r = (cur - c) / FIELD.cols;
    points.push(tileCenter(c, r));
    cur = prev[cur];
  }
  points.reverse();
  points.push({ x: toX, y: toY });
  return points;
}

/**
 * A stone landing draws every patrolling guard within earshot to the noise.
 * Guards already chasing keep chasing — a pebble does not shake a pursuit.
 * Returns how many guards were drawn.
 */
export function alertGuardsToStone(guards, tx, ty, hearRange) {
  let drawn = 0;
  for (const guard of guards) {
    const gap = Math.hypot(guard.x - tx, guard.y - ty);
    if (gap <= hearRange && guard.state === GUARD_PATROL) {
      guard.suspicion = Math.max(guard.suspicion, 0.55);
      guard.lastSeen = { x: tx, y: ty };
      drawn += 1;
    }
  }
  return drawn;
}

function turnToward(guard, desired, dt, boost = 1) {
  let turn = desired - guard.facing;
  while (turn > Math.PI) turn -= Math.PI * 2;
  while (turn < -Math.PI) turn += Math.PI * 2;
  const maxTurn = TURN_RATE * boost * dt;
  guard.facing += Math.max(-maxTurn, Math.min(maxTurn, turn));
}

/**
 * Move toward a target along a BFS path, recomputed when the goal tile
 * changes (and periodically while chasing a moving thief). Movement itself
 * is axis-separated toward the next path point, which keeps the guard's
 * corners inside open tiles on centre-to-centre legs. A stall watchdog
 * repaths, then gives up on the target, rather than grinding forever.
 * Returns true when the target is reached (or cannot be reached at all).
 */
function steerToward(guard, targetX, targetY, speed, dt, level, repathEvery = 0) {
  const distance = Math.hypot(targetX - guard.x, targetY - guard.y);
  if (distance < 8) { guard.path = []; guard.pathGoal = ''; return true; }

  guard.repathTimer -= dt;
  const [gc, gr] = tileOf(targetX, targetY);
  const goalKey = `${gc},${gr}`;
  if (guard.pathGoal !== goalKey || (repathEvery > 0 && guard.repathTimer <= 0)) {
    guard.path = findPath(level, guard.x, guard.y, targetX, targetY) ?? [];
    guard.pathGoal = goalKey;
    guard.repathTimer = repathEvery;
    if (!guard.path.length) return true; // unreachable: treat as arrived
  }
  while (guard.path.length && Math.hypot(guard.path[0].x - guard.x, guard.path[0].y - guard.y) < 7) {
    guard.path.shift();
  }
  const aim = guard.path[0] ?? { x: targetX, y: targetY };

  const alertBoost = guard.suspicion > 0.1 ? DETECTION.alertTurnBoost : 1;
  turnToward(guard, Math.atan2(aim.y - guard.y, aim.x - guard.x), dt, alertBoost);

  const dx = aim.x - guard.x;
  const dy = aim.y - guard.y;
  const dist = Math.hypot(dx, dy) || 1;
  const stepX = (dx / dist) * speed * dt;
  const stepY = (dy / dist) * speed * dt;
  const r = GUARD.radius - 3;
  const blockedAt = (x, y) =>
    isSolid(level, x - r, y - r) || isSolid(level, x + r, y - r) ||
    isSolid(level, x - r, y + r) || isSolid(level, x + r, y + r);
  if (!blockedAt(guard.x + stepX, guard.y)) guard.x += stepX;
  if (!blockedAt(guard.x, guard.y + stepY)) guard.y += stepY;
  guard.stepPhase += dt * 6;

  if (Math.hypot(guard.x - guard.stallAnchor.x, guard.y - guard.stallAnchor.y) > 12) {
    guard.stallAnchor = { x: guard.x, y: guard.y };
    guard.stallTime = 0;
  } else {
    guard.stallTime += dt;
    if (guard.stallTime > 2.0) {
      guard.stallTime = 0;
      guard.stallAnchor = { x: guard.x, y: guard.y };
      guard.pathGoal = ''; // force one repath; if still stuck, next stall gives up below
      if (guard.path.length === 0) return true;
      guard.path = [];
      return true;
    }
  }
  return distance < 12;
}

/** Look-around points beside the last seen spot, for the search sweep. */
function searchPoints(guard) {
  if (!guard.lastSeen) return [];
  const { x, y } = guard.lastSeen;
  return [
    { x: x + 56, y },
    { x: x - 56, y },
    { x, y: y + 56 },
    { x, y: y - 56 },
  ].filter((p) => p.x > 30 && p.y > 30 && p.x < FIELD.width - 30 && p.y < FIELD.height - 30);
}

/**
 * Advance one guard. Returns 'caught' when the guard lays hands on the player,
 * 'spotted' on the step suspicion first becomes a chase, otherwise null.
 */
export function updateGuard(level, guard, player, dt) {
  const rate = sightRate(level, guard, player);
  const heard = hearsPlayer(guard, player, level);
  let event = null;

  if (rate > 0) {
    guard.suspicion = Math.min(1, guard.suspicion + rate * dt);
    guard.lastSeen = { x: player.x, y: player.y };
    guard.loseTimer = 0;
  } else {
    guard.loseTimer += dt;
    if (guard.state === GUARD_PATROL) {
      guard.suspicion = Math.max(0, guard.suspicion - DETECTION.decay * dt);
    }
  }
  if (heard && guard.state !== GUARD_CHASE) {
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
      if (steerToward(guard, target.x, target.y, GUARD.patrolSpeed * guard.patrolMul, dt, level)) {
        guard.waypoint = (guard.waypoint + 1) % guard.route.length;
        guard.pause = GUARD.pauseAtWaypoint;
      }
    }
  } else if (guard.state === GUARD_SUSPICIOUS) {
    if (guard.lastSeen) {
      const arrived = steerToward(guard, guard.lastSeen.x, guard.lastSeen.y, GUARD.investigateSpeed * guard.patrolMul, dt, level);
      if (arrived && rate === 0) {
        guard.state = GUARD_SEARCH;
        guard.searchTimer = GUARD.searchSeconds;
        guard.searchStep = 0;
      }
    }
    if (guard.suspicion <= 0.02 && rate === 0) guard.state = GUARD_PATROL;
  } else if (guard.state === GUARD_CHASE) {
    // Lead the target a little by the thief's current velocity, so cutting
    // across the guard's path is risky; breaking line of sight still works
    // because the lead only applies while the thief is actually visible.
    let tx = guard.lastSeen?.x;
    let ty = guard.lastSeen?.y;
    if (rate > 0) {
      const lead = 0.22;
      tx = player.x + (player.vx ?? 0) * lead;
      ty = player.y + (player.vy ?? 0) * lead;
    }
    if (tx !== undefined) steerToward(guard, tx, ty, GUARD.chaseSpeed * guard.chaseMul, dt, level, 0.4);
    if (guard.loseTimer > DETECTION.loseSightSeconds) {
      guard.state = GUARD_SEARCH;
      guard.searchTimer = GUARD.searchSeconds + 1.2;
      guard.searchStep = 0;
      guard.suspicion = 0.55;
    }
  } else if (guard.state === GUARD_SEARCH) {
    guard.searchTimer -= dt;
    const points = searchPoints(guard);
    if (points.length && guard.searchStep < points.length) {
      const p = points[guard.searchStep];
      if (steerToward(guard, p.x, p.y, GUARD.investigateSpeed * 0.8, dt, level)) {
        guard.searchStep += 1;
      }
    } else {
      guard.scanPhase += dt;
      guard.facing += Math.sin(guard.scanPhase * 2.2) * 1.6 * dt;
    }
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
