// Derby Days: Cup Run — audio.js
// All sound is synthesized with WebAudio: no audio files, no network.
// Whistle, kick thump, crowd swell and goal horn, each a few oscillators
// and filtered noise. Created lazily on the first user gesture.

export function createAudio() {
  return {
    ctx: null,
    muted: false,
    crowdGain: null,
    crowdSource: null,
  };
}

function ensureContext(audio) {
  if (audio.ctx) return audio.ctx;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  audio.ctx = new Ctx();
  // A quiet looping crowd bed: filtered noise, always running once started.
  const len = audio.ctx.sampleRate * 2;
  const buffer = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
  const src = audio.ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  const filter = audio.ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 480;
  filter.Q.value = 0.6;
  const gain = audio.ctx.createGain();
  gain.gain.value = 0.012;
  src.connect(filter);
  filter.connect(gain);
  gain.connect(audio.ctx.destination);
  src.start();
  audio.crowdGain = gain;
  audio.crowdSource = src;
  return audio.ctx;
}

export function unlockAudio(audio) {
  const ctx = ensureContext(audio);
  if (ctx && ctx.state === 'suspended') ctx.resume();
}

// Short kick thump: a sine that drops fast in pitch.
export function playKick(audio) {
  if (audio.muted) return;
  const ctx = ensureContext(audio);
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(150, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(55, ctx.currentTime + 0.09);
  gain.gain.setValueAtTime(0.5, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.14);
}

// Referee whistle: two square tones with vibrato, twice.
export function playWhistle(audio, long = false) {
  if (audio.muted) return;
  const ctx = ensureContext(audio);
  if (!ctx) return;
  const bursts = long ? [0, 0.35, 0.7] : [0, 0.28];
  for (const start of bursts) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.value = 2350;
    lfo.type = 'sine';
    lfo.frequency.value = 28;
    lfoGain.gain.value = 120;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    gain.gain.setValueAtTime(0.0001, ctx.currentTime + start);
    gain.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + start + 0.02);
    gain.gain.setValueAtTime(0.12, ctx.currentTime + start + 0.2);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + start + 0.26);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(ctx.currentTime + start);
    lfo.start(ctx.currentTime + start);
    osc.stop(ctx.currentTime + start + 0.28);
    lfo.stop(ctx.currentTime + start + 0.28);
  }
}

// Crowd roar on a goal: raise the crowd bed, then let it fall.
export function playCrowdRoar(audio) {
  if (audio.muted) return;
  const ctx = ensureContext(audio);
  if (!ctx || !audio.crowdGain) return;
  const t = ctx.currentTime;
  audio.crowdGain.gain.cancelScheduledValues(t);
  audio.crowdGain.gain.setValueAtTime(audio.crowdGain.gain.value, t);
  audio.crowdGain.gain.linearRampToValueAtTime(0.16, t + 0.25);
  audio.crowdGain.gain.exponentialRampToValueAtTime(0.02, t + 2.6);
}

// Goal horn: three stacked saws, one swell.
export function playGoalHorn(audio) {
  if (audio.muted) return;
  const ctx = ensureContext(audio);
  if (!ctx) return;
  for (const freq of [196, 246, 294]) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.07, ctx.currentTime + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.1);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 1.2);
  }
  playCrowdRoar(audio);
}

export function toggleMute(audio) {
  audio.muted = !audio.muted;
  if (audio.ctx) {
    if (audio.muted) audio.ctx.suspend();
    else audio.ctx.resume();
  }
  return audio.muted;
}
