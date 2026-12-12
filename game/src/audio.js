// Tiny generated sound: no audio files, just oscillators shaped into
// footsteps, pickups, a gate clank and the finish chime.

let context = null;
let muted = false;

export function setMuted(value) {
  muted = value;
}

export function isMuted() {
  return muted;
}

function ensureContext() {
  if (!context) {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    context = new AudioCtor();
  }
  if (context.state === 'suspended') context.resume();
  return context;
}

function tone(freq, duration, type, gain, slideTo) {
  if (muted) return;
  const ctx = ensureContext();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  const now = ctx.currentTime;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
  amp.gain.setValueAtTime(gain, now);
  amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(amp).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export const sounds = {
  step() { tone(140 + Math.random() * 40, 0.07, 'triangle', 0.025, 90); },
  pickup() { tone(660, 0.14, 'sine', 0.07, 990); },
  key() { tone(880, 0.12, 'square', 0.035); setTimeout(() => tone(1320, 0.18, 'sine', 0.06), 90); },
  gate() { tone(180, 0.35, 'sawtooth', 0.05, 70); setTimeout(() => tone(520, 0.2, 'triangle', 0.05), 160); },
  flare() { tone(320, 0.5, 'sine', 0.06, 1180); },
  hurt() { tone(220, 0.3, 'sawtooth', 0.06, 110); },
  bump() { tone(90, 0.08, 'triangle', 0.03, 60); },
  finish() {
    [523, 659, 784, 1046].forEach((freq, i) => {
      setTimeout(() => tone(freq, 0.4, 'sine', 0.07), i * 130);
    });
  },
  dark() { tone(392, 0.7, 'sine', 0.06, 130); },
};
