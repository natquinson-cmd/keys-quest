// Sons produits par l'appli : clic, batterie, piano électrique doux.
// Les notes jouées sur le GO:KEYS ne passent jamais ici : le clavier fait son propre son.
import { audioContext, master, device } from './engine.js';
import { midiToFreq } from '../music/notes.js';

let noiseBuf = null;

export function click(when, accent = false, volume) {
  const ctx = audioContext();
  const vol = volume ?? (device.get().clickVol ?? 0.35);
  const src = ctx.createBufferSource();
  src.buffer = noise(ctx);
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = accent ? 3500 : 5000;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, when);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol * (accent ? 1.8 : 1.3)), when + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, when + 0.035);
  src.connect(hp).connect(g).connect(master());
  src.start(when, Math.random() * 0.5);
  src.stop(when + 0.05);
}

function noise(ctx) {
  if (!noiseBuf || noiseBuf.sampleRate !== ctx.sampleRate) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return noiseBuf;
}

export function drum(kind, when, gain = 0.6) {
  const ctx = audioContext();
  const g = ctx.createGain();
  g.connect(master());
  if (kind === 'kick') {
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(140, when);
    o.frequency.exponentialRampToValueAtTime(45, when + 0.12);
    g.gain.setValueAtTime(gain, when);
    g.gain.exponentialRampToValueAtTime(0.001, when + 0.25);
    o.connect(g);
    o.start(when);
    o.stop(when + 0.3);
    return;
  }
  const src = ctx.createBufferSource();
  src.buffer = noise(ctx);
  const f = ctx.createBiquadFilter();
  if (kind === 'snare') {
    f.type = 'bandpass';
    f.frequency.value = 1800;
    g.gain.setValueAtTime(gain * 0.8, when);
    g.gain.exponentialRampToValueAtTime(0.001, when + 0.18);
  } else {
    f.type = 'highpass';
    f.frequency.value = 7000;
    g.gain.setValueAtTime(gain * 0.35, when);
    g.gain.exponentialRampToValueAtTime(0.001, when + 0.05);
  }
  src.connect(f).connect(g);
  src.start(when, Math.random() * 0.5);
  src.stop(when + 0.25);
}

// Piano électrique doux : deux oscillateurs légèrement désaccordés, attaque rapide, déclin.
export function keyTone(midi, when, dur = 0.6, velocity = 90, dest = null) {
  const ctx = audioContext();
  const f = midiToFreq(midi);
  const peak = 0.05 + 0.2 * Math.min(1, Math.max(0, velocity / 127));
  const end = when + dur + 0.5;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, when);
  g.gain.exponentialRampToValueAtTime(peak, when + 0.006);
  g.gain.exponentialRampToValueAtTime(peak * 0.45, when + 0.25);
  g.gain.setValueAtTime(peak * 0.45, when + dur);
  g.gain.exponentialRampToValueAtTime(0.0001, end);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = Math.min(6000, 1800 + f * 2);
  lp.connect(g).connect(dest || master());
  const parts = [['sine', 1, 0, 1], ['triangle', 1, 4, 0.5], ['sine', 2, -3, 0.18]];
  for (const [type, mult, cents, level] of parts) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = f * mult;
    o.detune.value = cents;
    const og = ctx.createGain();
    og.gain.value = level;
    o.connect(og).connect(lp);
    o.start(when);
    o.stop(end + 0.05);
  }
}

// Joue des étapes (une note ou un accord) sur des temps consécutifs ; renvoie l'heure de fin.
export function playSteps(steps, bpm, startAt, dest = null) {
  const spb = 60 / bpm;
  steps.forEach((s, i) => s.notes.forEach((m) => keyTone(m, startAt + i * spb, spb * 0.85, 90, dest)));
  return startAt + steps.length * spb;
}

// Joue une ligne en rythme ({ t, d, m } en temps) ; renvoie l'heure de fin.
export function playLine(notes, bpm, startAt, dest = null) {
  const spb = 60 / bpm;
  let end = startAt;
  for (const n of notes) {
    keyTone(n.m, startAt + n.t * spb, n.d * spb * 0.85, 90, dest);
    end = Math.max(end, startAt + (n.t + n.d) * spb);
  }
  return end;
}

// Groupe de sons d'un écran : fresh() donne une nouvelle sortie et coupe ce qui jouait encore
// (réécouter ne superpose pas deux lignes) ; stop() coupe tout (quitter l'écran).
export function soundGroup() {
  let out = null;
  const stop = () => {
    if (!out) return;
    const o = out;
    out = null;
    const t = o.context ? o.context.currentTime : audioContext().currentTime;
    try {
      o.gain.cancelScheduledValues(t);
      o.gain.setValueAtTime(o.gain.value, t);
      o.gain.linearRampToValueAtTime(0, t + 0.03);
    } catch { /* déjà coupé */ }
    setTimeout(() => { try { o.disconnect(); } catch { /* déjà coupé */ } }, 60);
  };
  return {
    fresh() {
      stop();
      out = audioContext().createGain();
      out.connect(master());
      return out;
    },
    stop,
  };
}
