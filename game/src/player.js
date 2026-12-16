// The lantern thief: walking, sneaking, running, and bumping into market stalls.
import { FIELD, PLAYER } from './config.js';
import { isSolid } from './levels.js';

export function makePlayer(start) {
  return {
    x: start.x,
    y: start.y,
    facing: 0,
    sneaking: false,
    running: false,
    noise: 0,
    stepPhase: 0,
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
  const moving = dx !== 0 || dy !== 0;
  if (!moving) {
    player.noise = 0;
    return false;
  }
  const length = Math.hypot(dx, dy);
  dx /= length;
  dy /= length;
  player.facing = Math.atan2(dy, dx);
  const speed = player.sneaking ? PLAYER.sneakSpeed : player.running ? PLAYER.runSpeed : PLAYER.walkSpeed;
  const nextX = player.x + dx * speed * dt;
  const nextY = player.y + dy * speed * dt;
  if (!collides(level, nextX, player.y)) player.x = nextX;
  if (!collides(level, player.x, nextY)) player.y = nextY;
  player.x = Math.max(PLAYER.radius, Math.min(FIELD.width - PLAYER.radius, player.x));
  player.y = Math.max(PLAYER.radius, Math.min(FIELD.height - PLAYER.radius, player.y));
  player.noise = player.sneaking ? PLAYER.noiseSneak : player.running ? PLAYER.noiseRun : PLAYER.noiseWalk;
  const before = player.stepPhase;
  player.stepPhase += dt * (player.running ? 11 : player.sneaking ? 4 : 7);
  return Math.floor(player.stepPhase) !== Math.floor(before);
}
