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
  const step = 8;
  for (let d = step; d <= range; d += step) {
    const x = guard.x + Math.cos(bearing) * d;
    const y = guard.y + Math.sin(bearing) * d;
    if (blocksSight(level, x, y)) {
      // Refine the last step so the drawn cone hugs the wall face instead of
      // stopping up to a full step short of it.
      let lo = d - step;
      let hi = d;
      for (let i = 0; i < 3; i += 1) {
        const mid = (lo + hi) / 2;
        if (blocksSight(level, guard.x + Math.cos(bearing) * mid, guard.y + Math.sin(bearing) * mid)) hi = mid;
        else lo = mid;
      }
      return lo;
    }
  }
  return range;
}

/** Polygon points of a guard's visible cone, clipped by cover. */
export function conePolygon(level, guard, rangeScale = 1) {
  const points = [{ x: guard.x, y: guard.y }];
  const rays = 26;
  for (let i = 0; i <= rays; i += 1) {
    const bearing = guard.facing - GUARD.visionHalfAngle + (2 * GUARD.visionHalfAngle * i) / rays;
    const reach = coneReach(level, guard, bearing) * rangeScale;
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
  const visionRange = guard.visionRange ?? GUARD.visionRange;
  const hidden = inBush(level, player.x, player.y);
  const range = hidden ? visionRange * 0.34 : visionRange;
  if (distance > range && distance > DETECTION.proximityRange) return 0;
  if (!hasLineOfSight(level, guard.x, guard.y, player.x, player.y)) return 0;
  const gap = angleGap(Math.atan2(dy, dx), guard.facing);
  if (distance > DETECTION.proximityRange && gap > GUARD.visionHalfAngle) return 0;
  const closeness = Math.max(0, 1 - distance / visionRange);
  let rate = DETECTION.fillFar + (DETECTION.fillNear - DETECTION.fillFar) * closeness * closeness;
  // Peripheral vision: the rim of the cone notices movement slowly, the
  // centre quickly. Outside the cone only close proximity registers at all.
  if (distance > DETECTION.proximityRange) {
    const rim = gap / GUARD.visionHalfAngle;
    rate *= 1 - (1 - DETECTION.peripheralFactor) * rim * rim;
  } else if (gap > GUARD.visionHalfAngle) {
    rate = DETECTION.proximityRate;
  }
  if (player.sneaking) rate *= DETECTION.sneakFactor;
  if (hidden) rate *= DETECTION.bushFactor;
  if (player.running) rate *= 1.5;
  return rate * (guard.detectionMul ?? 1);
}

/**
 * True when the player's footsteps reach the guard's ears. When the level is
 * given, walls and crates between them muffle the sound, so sprinting behind
 * a stall row is much safer than sprinting across an open lane.
 */
export function hearsPlayer(guard, player, level = null) {
  if (player.noise <= 0) return false;
  const distance = Math.hypot(player.x - guard.x, player.y - guard.y);
  let reach = Math.min(GUARD.hearRange, player.noise + 70);
  if (level && !hasLineOfSight(level, guard.x, guard.y, player.x, player.y)) {
    reach *= DETECTION.wallMuffle;
  }
  return distance <= reach;
}
