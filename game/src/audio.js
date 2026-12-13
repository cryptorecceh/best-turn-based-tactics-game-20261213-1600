// LOWTIDE LEGION — synthesized WebAudio: no audio files, everything is
// oscillators and filtered noise. A gentle marimba-and-tide music loop plus
// one-shot effects for moves, hits, heals, beacons and the tidal wave.

let ctx = null;
let master = null;
let muted = false;
let musicTimer = null;
let musicStep = 0;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
  } catch { ctx = null; }
}

export function setMuted(value) {
  muted = value;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}
export function isMuted() { return muted; }

function tone(freq, dur = 0.15, type = 'sine', vol = 0.25, slideTo = null, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain); gain.connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}

function noiseBurst(dur = 0.2, vol = 0.2, filterFreq = 1200, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.floor(ctx.sampleRate * dur);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buffer;
  const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = filterFreq;
  const gain = ctx.createGain(); gain.gain.value = vol;
  src.connect(filter); filter.connect(gain); gain.connect(master);
  src.start(t0);
}

export const sfx = {
  select: () => tone(660, 0.07, 'triangle', 0.15),
  move: () => { tone(320, 0.09, 'sine', 0.12, 420); noiseBurst(0.08, 0.05, 900); },
  sword: () => { noiseBurst(0.12, 0.22, 3200); tone(190, 0.1, 'square', 0.08, 90); },
  arrow: () => { noiseBurst(0.16, 0.14, 2400); tone(880, 0.14, 'sine', 0.1, 440); },
  fire: () => { noiseBurst(0.4, 0.3, 700); tone(140, 0.35, 'sawtooth', 0.12, 60); },
  heal: () => { tone(523, 0.18, 'sine', 0.16); tone(659, 0.18, 'sine', 0.16, null, 0.1); tone(784, 0.26, 'sine', 0.16, null, 0.2); },
  shield: () => tone(440, 0.2, 'triangle', 0.18, 554),
  hurt: () => tone(220, 0.14, 'square', 0.12, 140),
  death: () => { tone(330, 0.4, 'triangle', 0.2, 82); noiseBurst(0.3, 0.12, 500); },
  miss: () => noiseBurst(0.1, 0.08, 1800),
  crit: () => { tone(1046, 0.12, 'square', 0.14); tone(1568, 0.2, 'square', 0.12, null, 0.07); },
  beacon: () => { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.3, 'triangle', 0.18, null, i * 0.11)); },
  wave: () => { noiseBurst(0.9, 0.35, 480); tone(70, 0.9, 'sine', 0.3, 45); },
  bomb: () => { noiseBurst(0.45, 0.38, 600); tone(90, 0.4, 'sine', 0.3, 40); },
  summon: () => { tone(262, 0.25, 'sawtooth', 0.1, 523); noiseBurst(0.3, 0.1, 800, 0.05); },
  error: () => tone(160, 0.12, 'square', 0.1, 120),
  victory: () => { [523, 659, 784, 1046, 784, 1046].forEach((f, i) => tone(f, 0.32, 'triangle', 0.2, null, i * 0.14)); },
  defeat: () => { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.45, 'triangle', 0.18, null, i * 0.22)); },
  turn: () => tone(494, 0.09, 'triangle', 0.12),
};

// A slow pentatonic marimba loop over a soft tide-noise swell.
const MELODY = [523, 0, 659, 784, 0, 659, 587, 0, 440, 0, 523, 587, 659, 0, 0, 0,
                523, 0, 659, 784, 880, 0, 784, 659, 587, 0, 523, 0, 440, 0, 0, 0];
export function startMusic() {
  if (!ctx || musicTimer) return;
  musicTimer = setInterval(() => {
    if (muted) return;
    const note = MELODY[musicStep % MELODY.length];
    if (note) tone(note, 0.34, 'triangle', 0.07);
    if (musicStep % 16 === 0) tone(131, 1.6, 'sine', 0.09); // low tide drone
    if (musicStep % 16 === 8) noiseBurst(1.4, 0.025, 420); // surf swell
    musicStep++;
  }, 300);
}
export function stopMusic() { if (musicTimer) { clearInterval(musicTimer); musicTimer = null; } }
