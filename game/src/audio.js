// Synthesized sound: no audio files. A soft tide pad under short
// WebAudio blips for select / move / strike / miss / heal / fanfare.

let ctx = null;
let padNodes = null;

function ensureCtx() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type, gain, slideTo) {
  const c = ensureCtx();
  if (!c) return;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, c.currentTime);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, c.currentTime + dur);
  g.gain.setValueAtTime(gain || 0.08, c.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
  osc.connect(g).connect(c.destination);
  osc.start();
  osc.stop(c.currentTime + dur);
}

export function playSound(name, muted) {
  if (muted) return;
  switch (name) {
    case 'select': tone(660, 0.07, 'triangle', 0.05); break;
    case 'move': tone(330, 0.09, 'sine', 0.04, 440); break;
    case 'strike': tone(180, 0.16, 'sawtooth', 0.09, 70); break;
    case 'shoot': tone(900, 0.14, 'triangle', 0.06, 300); break;
    case 'miss': tone(500, 0.18, 'sine', 0.05, 240); break;
    case 'heal': tone(523, 0.22, 'sine', 0.06); setTimeout(() => tone(784, 0.26, 'sine', 0.06), 90); break;
    case 'hurt': tone(140, 0.2, 'square', 0.06, 90); break;
    case 'die': tone(392, 0.4, 'triangle', 0.07, 98); break;
    case 'bell': tone(196, 0.7, 'sine', 0.1); tone(294, 0.5, 'sine', 0.05); break;
    case 'fanfare':
      [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.32, 'triangle', 0.08), i * 130));
      break;
    case 'turn': tone(440, 0.08, 'triangle', 0.04); break;
    default: break;
  }
}

// Gentle two-oscillator tide pad, started on first user gesture.
export function startPad(muted) {
  if (muted || padNodes) return;
  const c = ensureCtx();
  if (!c) return;
  const g = c.createGain();
  g.gain.value = 0.018;
  const o1 = c.createOscillator(); o1.type = 'sine'; o1.frequency.value = 98;
  const o2 = c.createOscillator(); o2.type = 'sine'; o2.frequency.value = 147;
  const lfo = c.createOscillator(); lfo.frequency.value = 0.07;
  const lfoGain = c.createGain(); lfoGain.gain.value = 0.01;
  lfo.connect(lfoGain).connect(g.gain);
  o1.connect(g); o2.connect(g); g.connect(c.destination);
  o1.start(); o2.start(); lfo.start();
  padNodes = { g, o1, o2, lfo };
}

export function stopPad() {
  if (!padNodes) return;
  for (const n of [padNodes.o1, padNodes.o2, padNodes.lfo]) { try { n.stop(); } catch { /* already stopped */ } }
  padNodes = null;
}
