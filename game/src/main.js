// Lantern Thief entry point: input, fixed-step loop, level flow and screenshot scenes.
import { FIELD, LANTERNS_PER_LEVEL, MAX_STRIKES, STEP } from './config.js';
import { LEVELS, parseLevel } from './levels.js';
import { makeGuard, updateGuard } from './guards.js';
import { makePlayer, movePlayer } from './player.js';
import { drawGame, SCREEN_CAUGHT, SCREEN_CLEAR, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { ensureAudio, playAlarm, playCaught, playEscape, playFootstep, playGuardStep, playLantern, playSuspicion } from './audio.js';
import { stageShotScene } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = FIELD.width;
canvas.height = FIELD.height;

const keys = { left: false, right: false, up: false, down: false, sneak: false, run: false };

function freshState(levelIndex) {
  const level = parseLevel(LEVELS[levelIndex]);
  return {
    screen: SCREEN_TITLE,
    levelIndex,
    level,
    player: makePlayer(level.start),
    guards: level.guardSpecs.map((spec, index) => makeGuard(spec, index)),
    strikes: 0,
    time: 0,
    totalTime: 0,
    suspicionWarned: false,
  };
}

const state = freshState(0);

function startLevel(levelIndex, keepStrikes) {
  const strikes = keepStrikes ? state.strikes : 0;
  const totalTime = state.totalTime;
  Object.assign(state, freshState(levelIndex));
  state.strikes = strikes;
  state.totalTime = totalTime;
  state.screen = SCREEN_PLAY;
}

function advance() {
  ensureAudio();
  if (state.screen === SCREEN_TITLE) {
    state.screen = SCREEN_PLAY;
  } else if (state.screen === SCREEN_CAUGHT) {
    if (state.strikes >= MAX_STRIKES) startLevel(0, false);
    else startLevel(state.levelIndex, true);
  } else if (state.screen === SCREEN_CLEAR) {
    startLevel(state.levelIndex + 1, true);
  } else if (state.screen === SCREEN_WIN) {
    state.totalTime = 0;
    startLevel(0, false);
  }
}

function stepGame(dt) {
  if (state.screen !== SCREEN_PLAY) return;
  state.time += dt;
  state.totalTime += dt;

  const stepped = movePlayer(state.level, state.player, keys, dt);
  if (stepped) playFootstep(state.player.sneaking);

  for (const lantern of state.level.lanterns) {
    if (!lantern.taken && Math.hypot(state.player.x - lantern.x, state.player.y - lantern.y) < 26) {
      lantern.taken = true;
      state.player.lanterns += 1;
      playLantern();
    }
  }

  let danger = 0;
  for (const guard of state.guards) {
    const before = guard.stepPhase;
    const event = updateGuard(state.level, guard, state.player, dt);
    if (Math.floor(guard.stepPhase) !== Math.floor(before)) {
      playGuardStep(Math.hypot(state.player.x - guard.x, state.player.y - guard.y));
    }
    danger = Math.max(danger, guard.suspicion);
    if (event === 'spotted') playAlarm();
    if (event === 'caught') {
      state.strikes += 1;
      state.screen = SCREEN_CAUGHT;
      playCaught();
      return;
    }
  }
  if (danger > 0.35 && !state.suspicionWarned) {
    state.suspicionWarned = true;
    playSuspicion();
  } else if (danger < 0.1) {
    state.suspicionWarned = false;
  }

  const exit = state.level.exit;
  if (
    state.player.lanterns >= LANTERNS_PER_LEVEL &&
    Math.hypot(state.player.x - exit.x, state.player.y - exit.y) < 30
  ) {
    playEscape();
    state.screen = state.levelIndex >= LEVELS.length - 1 ? SCREEN_WIN : SCREEN_CLEAR;
  }
}

const KEYMAP = {
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ShiftLeft: 'sneak', ShiftRight: 'sneak',
  Space: 'run',
};

window.addEventListener('keydown', (event) => {
  const action = KEYMAP[event.code];
  if (action) {
    keys[action] = true;
    event.preventDefault();
  }
  if (event.code === 'Enter') advance();
});
window.addEventListener('keyup', (event) => {
  const action = KEYMAP[event.code];
  if (action) keys[action] = false;
});
canvas.addEventListener('pointerdown', () => advance());

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot) {
  stageShotScene(state, keys, stepGame, shot, startLevel);
  drawGame(ctx, state);
} else {
  let last = performance.now();
  let accumulator = 0;
  function frame(now) {
    accumulator += Math.min(0.25, (now - last) / 1000);
    last = now;
    while (accumulator >= STEP) {
      stepGame(STEP);
      accumulator -= STEP;
    }
    drawGame(ctx, state);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
