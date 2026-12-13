// audio.js — tiny synthesized sounds, made with the Web Audio API at the
// moment they are needed. No audio files, no network: a step is a short
// filtered tap, a pickup a two-note chime, the exit a small rising arpeggio.

let context = null;

function audioContext() {
  if (context) return context;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    context = new AC();
  } catch {
    return null;
  }
  return context;
}

function tone(freqFrom, freqTo, seconds, type, volume, delay = 0) {
  const ac = audioContext();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqFrom, t0);
  osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqTo), t0 + seconds);
  gain.gain.setValueAtTime(volume, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
  osc.connect(gain).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + seconds + 0.02);
}

export const sound = {
  unlock() {
    tone(180, 90, 0.12, 'square', 0.12);
    tone(660, 660, 0.07, 'triangle', 0.10, 0.10);
  },
  bump() {
    tone(120, 70, 0.08, 'square', 0.08);
  },
  locked() {
    tone(140, 110, 0.10, 'square', 0.10);
    tone(140, 110, 0.10, 'square', 0.10, 0.14);
  },
  key() {
    tone(880, 880, 0.09, 'triangle', 0.14);
    tone(1318, 1318, 0.14, 'triangle', 0.14, 0.08);
  },
  oil() {
    tone(520, 780, 0.12, 'sine', 0.14);
  },
  compass() {
    tone(740, 740, 0.08, 'triangle', 0.12);
    tone(988, 988, 0.08, 'triangle', 0.12, 0.08);
    tone(1318, 1318, 0.16, 'triangle', 0.12, 0.16);
  },
  win() {
    const notes = [523, 659, 784, 1046];
    notes.forEach((n, i) => tone(n, n, 0.22, 'triangle', 0.14, i * 0.11));
  },
  finalWin() {
    const notes = [523, 659, 784, 1046, 784, 1046, 1318];
    notes.forEach((n, i) => tone(n, n, 0.26, 'triangle', 0.14, i * 0.12));
  },
};
