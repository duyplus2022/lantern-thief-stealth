// Tiny synthesized sound: footsteps, lantern chimes, suspicion ticks and the alarm sting.
let context = null;

export function ensureAudio() {
  if (context) return context;
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return null;
  context = new AudioCtor();
  return context;
}

function tone(frequency, seconds, type, gain, slideTo) {
  const ctx = ensureAudio();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(frequency, ctx.currentTime);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + seconds);
  amp.gain.setValueAtTime(gain, ctx.currentTime);
  amp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + seconds);
  osc.connect(amp).connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + seconds);
}

export function playFootstep(sneaking) {
  tone(sneaking ? 90 : 130, 0.07, 'sine', sneaking ? 0.02 : 0.05, 60);
}

export function playGuardStep(distance) {
  const gain = Math.max(0, 0.06 - distance / 6000);
  if (gain > 0.004) tone(110, 0.06, 'triangle', gain, 70);
}

export function playLantern() {
  tone(880, 0.18, 'sine', 0.08);
  setTimeout(() => tone(1318, 0.24, 'sine', 0.07), 70);
}

export function playSuspicion() {
  tone(520, 0.09, 'square', 0.03, 640);
}

export function playAlarm() {
  tone(392, 0.16, 'sawtooth', 0.09, 587);
  setTimeout(() => tone(587, 0.2, 'sawtooth', 0.09, 392), 130);
}

export function playCaught() {
  tone(220, 0.4, 'sawtooth', 0.1, 55);
}

export function playEscape() {
  tone(659, 0.16, 'sine', 0.08);
  setTimeout(() => tone(880, 0.16, 'sine', 0.08), 110);
  setTimeout(() => tone(1175, 0.3, 'sine', 0.08), 220);
}

export function playThrow() {
  tone(340, 0.14, 'sine', 0.035, 720);
}

export function playStoneLand() {
  tone(190, 0.09, 'triangle', 0.09, 90);
  setTimeout(() => tone(140, 0.07, 'triangle', 0.06, 80), 45);
}
