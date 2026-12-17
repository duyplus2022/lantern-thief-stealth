// Drawing the night market: lanes, stalls, cover, vision cones, lantern
// light and the HUD. The static market (lanes, stalls, crates, bushes) is
// painted once per level onto an offscreen canvas and blitted each frame,
// so the per-frame work is only the moving parts: cones, guards, the thief,
// stones and the HUD. Vision cones are drawn in two layers — a soft outer
// cone and a brighter core — and their colour warms continuously with the
// guard's suspicion, so how close a guard is to spotting you is readable at
// a glance, not only from the state changes.
import { FIELD, GUARD, LANTERNS_PER_LEVEL, MAX_STRIKES } from './config.js';
import { GUARD_CHASE, GUARD_SEARCH, GUARD_SUSPICIOUS } from './guards.js';
import { inBush } from './levels.js';
import { conePolygon } from './vision.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_CAUGHT = 'caught';
export const SCREEN_CLEAR = 'clear';
export const SCREEN_WIN = 'win';

const COLORS = {
  lane: '#1c2438',
  laneAlt: '#202a42',
  stall: '#3a2b4f',
  stallRoof: '#5b3a6e',
  stallRoofAlt: '#7a4a63',
  crate: '#8a6a3f',
  crateEdge: '#6b5029',
  bush: '#2e5d43',
  bushLight: '#3f7d58',
  lantern: '#ffd76a',
  exit: '#57c7d4',
  guardBody: '#c94f4f',
  guardHat: '#8e3232',
  playerBody: '#2f6f8f',
  playerCloak: '#24506b',
};

const groundCache = new WeakMap();

function tileRect(ctx, key, fill) {
  const [col, row] = key.split(',').map(Number);
  ctx.fillStyle = fill;
  ctx.fillRect(col * FIELD.tile, row * FIELD.tile, FIELD.tile, FIELD.tile);
}

function paintGround(ctx, level) {
  for (let row = 0; row < FIELD.rows; row += 1) {
    for (let col = 0; col < FIELD.cols; col += 1) {
      ctx.fillStyle = (col + row) % 2 === 0 ? COLORS.lane : COLORS.laneAlt;
      ctx.fillRect(col * FIELD.tile, row * FIELD.tile, FIELD.tile, FIELD.tile);
    }
  }
  ctx.fillStyle = 'rgba(255,214,120,0.05)';
  for (let i = 0; i < 40; i += 1) {
    const x = ((i * 173) % FIELD.cols) * FIELD.tile + 20;
    const y = ((i * 97) % FIELD.rows) * FIELD.tile + 20;
    ctx.beginPath();
    ctx.arc(x, y, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const key of level.walls) {
    const [col, row] = key.split(',').map(Number);
    tileRect(ctx, key, COLORS.stall);
    ctx.fillStyle = (col * 7 + row * 3) % 2 === 0 ? COLORS.stallRoof : COLORS.stallRoofAlt;
    ctx.fillRect(col * FIELD.tile + 3, row * FIELD.tile + 3, FIELD.tile - 6, FIELD.tile - 12);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(col * FIELD.tile + 3, row * FIELD.tile + 3, FIELD.tile - 6, 4);
  }
  for (const key of level.crates) {
    const [col, row] = key.split(',').map(Number);
    const x = col * FIELD.tile;
    const y = row * FIELD.tile;
    ctx.fillStyle = COLORS.crate;
    ctx.fillRect(x + 3, y + 3, FIELD.tile - 6, FIELD.tile - 6);
    ctx.strokeStyle = COLORS.crateEdge;
    ctx.lineWidth = 3;
    ctx.strokeRect(x + 5, y + 5, FIELD.tile - 10, FIELD.tile - 10);
    ctx.beginPath();
    ctx.moveTo(x + 5, y + 5);
    ctx.lineTo(x + FIELD.tile - 5, y + FIELD.tile - 5);
    ctx.moveTo(x + FIELD.tile - 5, y + 5);
    ctx.lineTo(x + 5, y + FIELD.tile - 5);
    ctx.stroke();
  }
  for (const key of level.bushes) {
    const [col, row] = key.split(',').map(Number);
    const cx = col * FIELD.tile + 20;
    const cy = row * FIELD.tile + 20;
    ctx.fillStyle = COLORS.bush;
    for (const [ox, oy, r] of [[-9, 4, 13], [9, 4, 13], [0, -7, 15], [0, 8, 12]]) {
      ctx.beginPath();
      ctx.arc(cx + ox, cy + oy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = COLORS.bushLight;
    ctx.beginPath();
    ctx.arc(cx - 4, cy - 8, 6, 0, Math.PI * 2);
    ctx.arc(cx + 7, cy - 2, 5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawGround(ctx, level) {
  let cached = groundCache.get(level);
  if (!cached) {
    cached = document.createElement('canvas');
    cached.width = FIELD.width;
    cached.height = FIELD.height;
    paintGround(cached.getContext('2d'), level);
    groundCache.set(level, cached);
  }
  ctx.drawImage(cached, 0, 0);
}

function drawExit(ctx, level, open, time) {
  const { x, y } = level.exit;
  if (open) {
    const pulse = 30 + Math.sin(time * 3.2) * 4;
    ctx.strokeStyle = 'rgba(87,199,212,0.55)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(x, y, pulse, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = open ? '#2f7d8c' : '#33404f';
  ctx.beginPath();
  ctx.ellipse(0, 6, 26, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = open ? COLORS.exit : '#5b6b7a';
  ctx.beginPath();
  ctx.moveTo(-22, 4);
  ctx.lineTo(22, 4);
  ctx.lineTo(14, 13);
  ctx.lineTo(-14, 13);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#d9f4f7';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 4);
  ctx.lineTo(0, -16);
  ctx.stroke();
  ctx.fillStyle = open ? '#ffe9a8' : '#8b98a5';
  ctx.beginPath();
  ctx.arc(0, -19, 4 + Math.sin(time * 3) * 0.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = open ? '#bdf3f9' : '#7e8b99';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(open ? 'EXIT BOAT' : 'BOAT (STEAL 3 LANTERNS)', x, y + 34);
}

function drawLanterns(ctx, level, time) {
  for (const lantern of level.lanterns) {
    if (lantern.taken) continue;
    const glow = ctx.createRadialGradient(lantern.x, lantern.y, 2, lantern.x, lantern.y, 46);
    glow.addColorStop(0, 'rgba(255,215,106,0.5)');
    glow.addColorStop(1, 'rgba(255,215,106,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(lantern.x, lantern.y, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `rgba(255,215,106,${0.35 + 0.2 * Math.sin(time * 2.4 + lantern.x)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(lantern.x, lantern.y, 17 + Math.sin(time * 2.4 + lantern.x) * 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = COLORS.lantern;
    ctx.beginPath();
    ctx.ellipse(lantern.x, lantern.y, 9, 12 + Math.sin(time * 2.4 + lantern.x) * 0.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#b8862b';
    ctx.fillRect(lantern.x - 5, lantern.y - 15, 10, 3);
    ctx.fillRect(lantern.x - 5, lantern.y + 12, 10, 3);
  }
}

/** Cone colour warms with suspicion: calm gold, wary orange, chase red. */
function coneColors(guard) {
  const s = guard.state === GUARD_CHASE ? 1 : Math.min(1, guard.suspicion * 1.4);
  const r = Math.round(255);
  const g = Math.round(205 - 140 * s);
  const b = Math.round(90 - 55 * s);
  return {
    outer: `rgba(${r},${g},${b},${0.22 + 0.2 * s})`,
    core: `rgba(${r},${g},${b},${0.3 + 0.22 * s})`,
    edge: `rgba(${r},${Math.min(255, g + 30)},${b + 40},${0.5 + 0.35 * s})`,
  };
}

function tracePolygon(ctx, points) {
  ctx.beginPath();
  points.forEach((point, index) => {
    if (index === 0) ctx.moveTo(point.x, point.y);
    else ctx.lineTo(point.x, point.y);
  });
  ctx.closePath();
}

function drawGuard(ctx, level, guard, time) {
  const colors = coneColors(guard);
  tracePolygon(ctx, conePolygon(level, guard));
  ctx.fillStyle = colors.outer;
  ctx.fill();
  ctx.strokeStyle = colors.edge;
  ctx.lineWidth = 2;
  ctx.stroke();
  // Brighter core: the inner half of the cone, where detection is fastest.
  tracePolygon(ctx, conePolygon(level, guard, 0.52));
  ctx.fillStyle = colors.core;
  ctx.fill();

  ctx.save();
  ctx.translate(guard.x, guard.y);
  ctx.rotate(guard.facing);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(2, 5, 13, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.guardBody;
  ctx.beginPath();
  ctx.arc(0, 0, GUARD.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.guardHat;
  ctx.beginPath();
  ctx.arc(0, 0, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f2d5a0';
  ctx.beginPath();
  ctx.arc(4, 0, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#e8e2d0';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(8, 6);
  ctx.lineTo(22, 10);
  ctx.stroke();
  ctx.restore();

  if (guard.suspicion > 0.04 || guard.state === GUARD_CHASE) {
    const w = 36;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(guard.x - w / 2, guard.y - 32, w, 7);
    ctx.fillStyle = guard.state === GUARD_CHASE ? '#ff4040' : '#ffb03a';
    ctx.fillRect(guard.x - w / 2 + 1, guard.y - 31, (w - 2) * guard.suspicion, 5);
    const pop = 1 + 0.25 * Math.sin(time * 10) * guard.suspicion;
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${Math.round(17 * pop)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(guard.state === GUARD_CHASE ? '!' : '?', guard.x, guard.y - 37);
  }
}

function drawStones(ctx, stones) {
  for (const stone of stones) {
    if (!stone.landed) {
      const t = stone.t / stone.dur;
      const x = stone.x + (stone.tx - stone.x) * t;
      const y = stone.y + (stone.ty - stone.y) * t - Math.sin(t * Math.PI) * 26;
      ctx.fillStyle = '#cfd6e4';
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(207,214,228,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(stone.tx, stone.ty, 7, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      const fade = Math.max(0, 1 - stone.landT / 1.2);
      ctx.strokeStyle = `rgba(207,214,228,${0.55 * fade})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(stone.tx, stone.ty, 8 + stone.landT * 42, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#aeb8cc';
      ctx.beginPath();
      ctx.arc(stone.tx, stone.ty, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawPlayer(ctx, level, player, danger, time) {
  const hidden = inBush(level, player.x, player.y);
  // Footstep noise: a faint ring at the hearing radius plus an expanding
  // pulse each time a step lands, so loudness is visible, not guessed.
  if (player.noise > 0) {
    ctx.strokeStyle = player.running ? 'rgba(255,150,120,0.4)' : 'rgba(190,220,255,0.28)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(player.x, player.y, player.noise, 0, Math.PI * 2);
    ctx.stroke();
    if (player.stepPulse > 0) {
      ctx.strokeStyle = `rgba(200,228,255,${0.5 * player.stepPulse})`;
      ctx.beginPath();
      ctx.arc(player.x, player.y, player.noise * (1.05 - 0.55 * player.stepPulse), 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  if (danger > 0.04) {
    ctx.strokeStyle = `rgba(255,80,80,${0.35 + 0.3 * Math.sin(time * 9)})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(player.x, player.y, 20 + Math.sin(time * 9) * 2, 0, Math.PI * 2);
    ctx.stroke();
  }
  const glow = ctx.createRadialGradient(player.x, player.y, 2, player.x, player.y, 60);
  glow.addColorStop(0, 'rgba(255,220,140,0.28)');
  glow.addColorStop(1, 'rgba(255,220,140,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(player.x, player.y, 60, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(player.x, player.y);
  ctx.rotate(player.facing);
  if (hidden) ctx.globalAlpha = 0.55;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(2, 5, 12, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.playerCloak;
  ctx.beginPath();
  ctx.arc(0, 0, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.playerBody;
  ctx.beginPath();
  ctx.arc(0, 0, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f2d5a0';
  ctx.beginPath();
  ctx.arc(3, 0, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.lantern;
  ctx.beginPath();
  ctx.arc(14, 6, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  if (hidden) {
    ctx.fillStyle = 'rgba(160,230,180,0.95)';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('HIDDEN', player.x, player.y - 24);
  }
}

function drawDangerVignette(ctx, danger) {
  if (danger <= 0.05) return;
  const grad = ctx.createRadialGradient(
    FIELD.width / 2, FIELD.height / 2, FIELD.height * 0.42,
    FIELD.width / 2, FIELD.height / 2, FIELD.height * 0.78,
  );
  grad.addColorStop(0, 'rgba(255,40,40,0)');
  grad.addColorStop(1, `rgba(255,40,40,${0.34 * danger})`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
}

function drawHud(ctx, state) {
  ctx.fillStyle = 'rgba(8,12,22,0.72)';
  ctx.fillRect(0, 0, FIELD.width, 46);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillText(`LANTERN THIEF — ${state.level.name}`, 16, 30);
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillStyle = '#ffd76a';
  let lanternText = '';
  for (let i = 0; i < LANTERNS_PER_LEVEL; i += 1) lanternText += i < state.player.lanterns ? '● ' : '○ ';
  ctx.fillText(`Lanterns ${lanternText}`, 430, 30);
  ctx.fillStyle = '#ffb0a8';
  let strikeText = '';
  for (let i = 0; i < MAX_STRIKES; i += 1) strikeText += i < state.strikes ? '✕ ' : '· ';
  ctx.fillText(`Strikes ${strikeText}`, 650, 30);
  ctx.fillStyle = '#cfd6e4';
  ctx.fillText(`Stones ${'●'.repeat(state.stonesLeft)}${'○'.repeat(Math.max(0, 3 - state.stonesLeft))}`, 800, 30);
  ctx.fillStyle = '#bcd6f2';
  ctx.fillText(`Level ${state.levelIndex + 1}/3`, 960, 30);
  ctx.fillText(`${state.time.toFixed(1)}s`, 1050, 30);

  const danger = state.danger ?? 0;
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(1140, 14, 120, 16);
  ctx.fillStyle = danger > 0.66 ? '#ff4040' : danger > 0.33 ? '#ffb03a' : '#7fd08a';
  ctx.fillRect(1141, 15, 118 * danger, 14);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(danger >= 1 ? 'SPOTTED!' : danger > 0.33 ? 'SUSPICIOUS' : 'UNSEEN', 1200, 26);

  const noiseLabel = state.player.sneaking ? 'SILENT' : state.player.running ? 'LOUD!' : state.player.noise > 0 ? 'walking' : 'still';
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(220,232,248,0.85)';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText(`WASD / arrows move · Shift sneak (quiet) · Space run (loud) · F throw stone · steps: ${noiseLabel}`, 16, FIELD.height - 12);

  if (state.toast > 0 && state.screen === SCREEN_PLAY) {
    const alpha = Math.min(1, state.toast / 0.6);
    ctx.fillStyle = `rgba(8,12,22,${0.66 * alpha})`;
    ctx.fillRect(FIELD.width / 2 - 270, 70, 540, 64);
    ctx.fillStyle = `rgba(255,233,168,${alpha})`;
    ctx.font = 'bold 24px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${state.level.name} — ${state.guards.length} guards on watch`, FIELD.width / 2, 100);
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = `rgba(232,238,248,${alpha})`;
    ctx.fillText('Steal 3 lanterns, reach the boat. Stones (F) pull patrols away.', FIELD.width / 2, 124);
  }
}

function drawBanner(ctx, title, lines, accent) {
  ctx.fillStyle = 'rgba(6,10,20,0.78)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = accent;
  ctx.font = 'bold 64px Georgia, serif';
  ctx.fillText(title, FIELD.width / 2, 270);
  ctx.fillStyle = '#e8eef8';
  ctx.font = '21px system-ui, sans-serif';
  lines.forEach((line, index) => ctx.fillText(line, FIELD.width / 2, 330 + index * 32));
}

export function drawGame(ctx, state) {
  const level = state.level;
  drawGround(ctx, level);
  drawExit(ctx, level, state.player.lanterns >= LANTERNS_PER_LEVEL, state.time);
  drawLanterns(ctx, level, state.time);
  for (const guard of state.guards) drawGuard(ctx, level, guard, state.time);
  drawStones(ctx, state.stones ?? []);
  drawPlayer(ctx, level, state.player, state.danger ?? 0, state.time);
  drawDangerVignette(ctx, state.danger ?? 0);
  drawHud(ctx, state);

  if (state.screen === SCREEN_TITLE) {
    drawBanner(ctx, 'LANTERN THIEF', [
      'Shadows over the Night Market',
      '',
      'Steal 3 glowing lanterns and slip away to the exit boat — unseen.',
      'Vision cones warm from gold to red as a guard grows suspicious;',
      'the bright core spots you fastest, the rim only slowly.',
      'Sneak with Shift to stay quiet; running is fast but loud.',
      'Toss a stone with F to pull a patrol off its route.',
      '',
      'Press Enter or click to begin',
    ], '#ffd76a');
  } else if (state.screen === SCREEN_CAUGHT) {
    drawBanner(ctx, 'CAUGHT!', [
      `The market watch grabbed you. Strikes: ${state.strikes}/${MAX_STRIKES}`,
      state.strikes >= MAX_STRIKES ? 'The festival is over for this thief.' : 'Shake them off and try the level again.',
      '',
      state.strikes >= MAX_STRIKES ? 'Press Enter to start over' : 'Press Enter to retry the level',
    ], '#ff7a6a');
  } else if (state.screen === SCREEN_CLEAR) {
    const r = state.lastRating;
    drawBanner(ctx, 'SLIPPED AWAY!', [
      `${level.name} cleared in ${state.time.toFixed(1)} seconds.`,
      r ? `Ghost rating: ${r.grade} (${r.score}) — spotted ${r.detections} time${r.detections === 1 ? '' : 's'}, strikes ${r.strikes}` : '',
      'The boat pushes off into the dark river…',
      '',
      'Press Enter for the next level',
    ], '#8fe3b0');
  } else if (state.screen === SCREEN_WIN) {
    const o = state.overallRating;
    drawBanner(ctx, 'MASTER THIEF', [
      'All three lantern rows plundered. The night market never saw you.',
      o ? `Overall ghost rating: ${o.grade} (${o.score})` : '',
      `Total time ${state.totalTime.toFixed(1)} seconds · strikes ${state.strikes}`,
      ...(state.ratings ?? []).map((r) => `${r.level}: ${r.grade} (${r.score})`),
      '',
      'Press Enter to play again',
    ], '#ffd76a');
  }
}
