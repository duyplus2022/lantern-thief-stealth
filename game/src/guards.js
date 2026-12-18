// Guard behaviour: patrol a loop, grow suspicious, investigate, chase, then give up and search.
import { DETECTION, FIELD, GUARD } from './config.js';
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
    // BFS navigation state: current tile path, next point index, the goal
    // tile the path was built for, and a repath countdown for chases.
    path: null,
    pathIdx: 0,
    pathGoalKey: '',
    repathTimer: 0,
    // LANTERNWARD guard kinds: 'fast' patrols and chases quicker; 'lantern'
    // carries a lamp, so its cone reaches farther and spreads wider.
    type,
    speedMul: type === 'fast' ? 1.45 : 1,
    chaseMul: type === 'fast' ? 1.18 : 1,
    visionRange: type === 'lantern' ? GUARD.visionRange * 1.35 : GUARD.visionRange,
    visionHalfAngle: type === 'lantern' ? GUARD.visionHalfAngle * 1.25 : GUARD.visionHalfAngle,
  };
}

// Tile-grid BFS over the 32x20 market. Returns tile-centre waypoints plus
// the exact goal point, or null when the goal tile is solid/unreachable.
// Typed-array prev/queue keeps this allocation-light at 60fps.
const BFS_PREV = new Int32Array(FIELD.cols * FIELD.rows);
const BFS_QUEUE = new Int32Array(FIELD.cols * FIELD.rows);

function tileSolidAt(level, col, row) {
  if (col < 0 || row < 0 || col >= FIELD.cols || row >= FIELD.rows) return true;
  const c = tileCenter(col, row);
  return isSolid(level, c.x, c.y);
}

function findPath(level, fromX, fromY, toX, toY) {
  const sc = Math.floor(fromX / FIELD.tile);
  const sr = Math.floor(fromY / FIELD.tile);
  const gc = Math.floor(toX / FIELD.tile);
  const gr = Math.floor(toY / FIELD.tile);
  if (tileSolidAt(level, gc, gr)) return null;
  BFS_PREV.fill(-2);
  let head = 0;
  let tail = 0;
  const start = sr * FIELD.cols + sc;
  const goal = gr * FIELD.cols + gc;
  BFS_PREV[start] = -1;
  BFS_QUEUE[tail] = start;
  tail += 1;
  while (head < tail) {
    const cur = BFS_QUEUE[head];
    head += 1;
    if (cur === goal) break;
    const cc = cur % FIELD.cols;
    const cr = (cur / FIELD.cols) | 0;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nc = cc + dc;
      const nr = cr + dr;
      if (nc < 0 || nr < 0 || nc >= FIELD.cols || nr >= FIELD.rows) continue;
      const idx = nr * FIELD.cols + nc;
      if (BFS_PREV[idx] !== -2) continue;
      if (tileSolidAt(level, nc, nr)) { BFS_PREV[idx] = -3; continue; }
      BFS_PREV[idx] = cur;
      BFS_QUEUE[tail] = idx;
      tail += 1;
    }
  }
  if (BFS_PREV[goal] === -2) return null;
  const points = [];
  let cur = goal;
  while (cur !== -1 && cur !== start) {
    points.push(tileCenter(cur % FIELD.cols, (cur / FIELD.cols) | 0));
    cur = BFS_PREV[cur];
  }
  points.reverse();
  points.push({ x: toX, y: toY });
  return points;
}

function steerToward(guard, targetX, targetY, speed, dt, level) {
  const distance = Math.hypot(targetX - guard.x, targetY - guard.y);
  if (distance < 4) { guard.path = null; return true; }
  // (Re)build the BFS path when the goal tile changes, the path is spent,
  // or the chase repath timer fires (moving targets drift between tiles).
  const goalKey = `${Math.floor(targetX / FIELD.tile)},${Math.floor(targetY / FIELD.tile)}`;
  guard.repathTimer -= dt;
  if (!guard.path || guard.pathGoalKey !== goalKey || guard.repathTimer <= 0) {
    guard.path = findPath(level, guard.x, guard.y, targetX, targetY);
    guard.pathIdx = 0;
    guard.pathGoalKey = goalKey;
    guard.repathTimer = guard.state === GUARD_CHASE ? 0.4 : 1.5;
    if (!guard.path) return true; // unreachable goal counts as arrived
  }
  const r = GUARD.radius - 3;
  const blockedAt = (x, y) =>
    isSolid(level, x - r, y - r) || isSolid(level, x + r, y - r) ||
    isSolid(level, x - r, y + r) || isSolid(level, x + r, y + r);
  // Follow path points axis-separated: centre-to-centre legs stay inside
  // open tiles, so guards round corners instead of wedging on them (the
  // old slide steering stalled on night 3's stall corners).
  while (guard.pathIdx < guard.path.length) {
    const wp = guard.path[guard.pathIdx];
    const dx = wp.x - guard.x;
    const dy = wp.y - guard.y;
    const wpDist = Math.hypot(dx, dy);
    if (wpDist < 5) { guard.pathIdx += 1; continue; }
    const desired = Math.atan2(dy, dx);
    let turn = desired - guard.facing;
    while (turn > Math.PI) turn -= Math.PI * 2;
    while (turn < -Math.PI) turn += Math.PI * 2;
    guard.facing += Math.max(-3.4 * dt, Math.min(3.4 * dt, turn));
    const stepLen = Math.min(speed * dt, wpDist);
    const stepX = (dx / wpDist) * stepLen;
    const stepY = (dy / wpDist) * stepLen;
    if (!blockedAt(guard.x + stepX, guard.y)) guard.x += stepX;
    if (!blockedAt(guard.x, guard.y + stepY)) guard.y += stepY;
    break;
  }
  guard.stepPhase += dt * 6;
  // Stall watchdog: if the guard somehow makes no real progress for 2s,
  // force one repath; if it still cannot move, treat the spot as reached
  // so patrols and searches move on instead of grinding a wall forever.
  const targetKey = `${Math.round(targetX)},${Math.round(targetY)}`;
  if (guard.stallTarget !== targetKey) {
    guard.stallTarget = targetKey;
    guard.stallAnchor = { x: guard.x, y: guard.y };
    guard.stallTime = 0;
    guard.targetTime = 0;
  } else {
    guard.targetTime += dt;
    if (Math.hypot(guard.x - guard.stallAnchor.x, guard.y - guard.stallAnchor.y) > 6) {
      guard.stallAnchor = { x: guard.x, y: guard.y };
      guard.stallTime = 0;
    } else {
      guard.stallTime += dt;
      if (guard.stallTime > 1 && guard.stallTime <= 1 + dt) guard.repathTimer = 0;
    }
    if (guard.stallTime > 2.2 || guard.targetTime > 12) {
      guard.stallTime = 0;
      guard.targetTime = 0;
      guard.stallTarget = '';
      guard.path = null;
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
