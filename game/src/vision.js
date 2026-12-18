// Vision cones and line of sight: what a guard can see, and how fast suspicion grows.
import { DETECTION, GUARD } from './config.js';
import { blocksSight, inBush } from './levels.js';

export function angleGap(a, b) {
  let gap = a - b;
  while (gap > Math.PI) gap -= Math.PI * 2;
  while (gap < -Math.PI) gap += Math.PI * 2;
  return Math.abs(gap);
}

/** True when the straight line from guard to target crosses no wall or crate. */
export function hasLineOfSight(level, fromX, fromY, toX, toY) {
  const dx = toX - fromX;
  const dy = toY - fromY;
  const distance = Math.hypot(dx, dy);
  const steps = Math.max(1, Math.ceil(distance / 9));
  for (let i = 1; i < steps; i += 1) {
    const t = i / steps;
    if (blocksSight(level, fromX + dx * t, fromY + dy * t)) return false;
  }
  return true;
}

/** Distance the cone reaches along one bearing before a wall or crate stops it. */
export function coneReach(level, guard, bearing) {
  const range = guard.visionRange ?? GUARD.visionRange;
  // 4px sampling: an 8px step let cones poke up to ~4px past wall faces and
  // skipped thin cover corners; 4px halves that error for negligible cost.
  const step = 4;
  const cos = Math.cos(bearing);
  const sin = Math.sin(bearing);
  for (let d = step; d <= range; d += step) {
    const x = guard.x + cos * d;
    const y = guard.y + sin * d;
    if (blocksSight(level, x, y)) {
      // Binary-refine the last step so the cone edge hugs the wall face
      // instead of stopping a fixed half-step short of it.
      let lo = d - step;
      let hi = d;
      for (let i = 0; i < 3; i += 1) {
        const mid = (lo + hi) / 2;
        if (blocksSight(level, guard.x + cos * mid, guard.y + sin * mid)) hi = mid;
        else lo = mid;
      }
      return lo;
    }
  }
  return range;
}

/** Polygon points of a guard's visible cone, clipped by cover. */
export function conePolygon(level, guard) {
  const halfAngle = guard.visionHalfAngle ?? GUARD.visionHalfAngle;
  const points = [{ x: guard.x, y: guard.y }];
  const rays = 26;
  for (let i = 0; i <= rays; i += 1) {
    const bearing = guard.facing - halfAngle + (2 * halfAngle * i) / rays;
    const reach = coneReach(level, guard, bearing);
    points.push({ x: guard.x + Math.cos(bearing) * reach, y: guard.y + Math.sin(bearing) * reach });
  }
  return points;
}

/**
 * How strongly the guard sees the player right now: 0 when unseen, otherwise a fill
 * rate per second. Close and loud is fast; sneaking or hiding in a bush is slow.
 */
export function sightRate(level, guard, player) {
  const dx = player.x - guard.x;
  const dy = player.y - guard.y;
  const distance = Math.hypot(dx, dy);
  const hidden = inBush(level, player.x, player.y);
  const visionRange = guard.visionRange ?? GUARD.visionRange;
  const halfAngle = guard.visionHalfAngle ?? GUARD.visionHalfAngle;
  const range = hidden ? visionRange * 0.34 : visionRange;
  if (distance > range) return 0;
  if (distance > 30 && angleGap(Math.atan2(dy, dx), guard.facing) > halfAngle) return 0;
  if (!hasLineOfSight(level, guard.x, guard.y, player.x, player.y)) return 0;
  const closeness = 1 - distance / visionRange;
  let rate = DETECTION.fillFar + (DETECTION.fillNear - DETECTION.fillFar) * closeness * closeness;
  if (player.sneaking) rate *= DETECTION.sneakFactor;
  if (hidden) rate *= DETECTION.bushFactor;
  if (player.running) rate *= 1.5;
  return rate;
}

/** True when the player's footsteps reach the guard's ears. */
export function hearsPlayer(guard, player) {
  if (player.noise <= 0) return false;
  const distance = Math.hypot(player.x - guard.x, player.y - guard.y);
  return distance <= Math.min(GUARD.hearRange, player.noise + 70);
}
