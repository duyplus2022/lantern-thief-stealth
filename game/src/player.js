// The lantern thief: walking, sneaking, running, and bumping into market stalls.
// The player tracks its real velocity (chasing guards lead their target by it)
// and a footstep pulse the renderer turns into an expanding noise ring, so
// exactly when and how far a step carries is always visible.
import { FIELD, PLAYER } from './config.js';
import { isSolid } from './levels.js';

export function makePlayer(start) {
  return {
    x: start.x,
    y: start.y,
    vx: 0,
    vy: 0,
    facing: 0,
    sneaking: false,
    running: false,
    noise: 0,
    stepPhase: 0,
    stepPulse: 0,
    lanterns: 0,
  };
}

function collides(level, x, y) {
  const r = PLAYER.radius - 2;
  return (
    isSolid(level, x - r, y - r) ||
    isSolid(level, x + r, y - r) ||
    isSolid(level, x - r, y + r) ||
    isSolid(level, x + r, y + r)
  );
}

/** Move the player one fixed step from the held keys; returns true when a footstep lands. */
export function movePlayer(level, player, keys, dt) {
  let dx = 0;
  let dy = 0;
  if (keys.left) dx -= 1;
  if (keys.right) dx += 1;
  if (keys.up) dy -= 1;
  if (keys.down) dy += 1;
  player.sneaking = Boolean(keys.sneak);
  player.running = Boolean(keys.run) && !player.sneaking;
  player.stepPulse = Math.max(0, player.stepPulse - dt * 2.4);
  const startX = player.x;
  const startY = player.y;
  if (dx === 0 && dy === 0) {
    player.noise = 0;
    player.vx = 0;
    player.vy = 0;
    return false;
  }
  const length = Math.hypot(dx, dy);
  dx /= length;
  dy /= length;
  player.facing = Math.atan2(dy, dx);
  const speed = player.sneaking ? PLAYER.sneakSpeed : player.running ? PLAYER.runSpeed : PLAYER.walkSpeed;
  const nextX = player.x + dx * speed * dt;
  const nextY = player.y + dy * speed * dt;
  const movedX = !collides(level, nextX, player.y);
  const movedY = !collides(level, player.x, nextY);
  if (movedX) player.x = nextX;
  if (movedY) player.y = nextY;
  // Corner assist: pushing diagonally into a stall corner slides the thief
  // along the free axis at full speed instead of grinding to a halt.
  if (dx !== 0 && dy !== 0 && movedX !== movedY) {
    const slideX = player.x + dx * speed * dt * 0.6;
    const slideY = player.y + dy * speed * dt * 0.6;
    if (movedX && !collides(level, slideX, player.y)) player.x = slideX;
    if (movedY && !collides(level, player.x, slideY)) player.y = slideY;
  }
  player.x = Math.max(PLAYER.radius, Math.min(FIELD.width - PLAYER.radius, player.x));
  player.y = Math.max(PLAYER.radius, Math.min(FIELD.height - PLAYER.radius, player.y));
  player.vx = dt > 0 ? (player.x - startX) / dt : 0;
  player.vy = dt > 0 ? (player.y - startY) / dt : 0;
  player.noise = player.sneaking ? PLAYER.noiseSneak : player.running ? PLAYER.noiseRun : PLAYER.noiseWalk;
  const before = player.stepPhase;
  player.stepPhase += dt * (player.running ? 11 : player.sneaking ? 4 : 7);
  const stepped = Math.floor(player.stepPhase) !== Math.floor(before);
  if (stepped) player.stepPulse = 1;
  return stepped;
}
