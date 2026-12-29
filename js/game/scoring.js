import { pcName, pitchClass, samePitchClass } from '../music/notes.js';

// Indice en français quand Noah joue une autre touche que celle attendue.
export function hintFor(target, played) {
  const d = (pitchClass(target) - pitchClass(played) + 12) % 12;
  let dir;
  if (d === 0) dir = played > target ? 'va plus à gauche' : 'va plus à droite';
  else if (d <= 6) dir = d <= 2 ? 'la touche juste à droite' : 'va plus à droite';
  else dir = 12 - d <= 2 ? 'la touche juste à gauche' : 'va plus à gauche';
  return `Tu as joué ${pcName(played)}, il fallait ${pcName(target)} : ${dir}`;
}

// Une étape = une touche ou un accord ({ notes: [midi, ...] }). Le curseur n'avance que sur la
// bonne touche ; un accord est validé quand exactement ses touches sont enfoncées.
export class StepMatcher {
  constructor(steps, { anyOctave = true } = {}) {
    this.steps = steps;
    this.anyOctave = anyOctave;
    this.index = 0;
    this.errors = 0;
    this.touched = false;
  }

  get done() {
    return this.index >= this.steps.length;
  }

  key(midi) {
    return this.anyOctave ? pitchClass(midi) : midi;
  }

  inStep(step, midi) {
    return !!step && step.notes.some((n) => (this.anyOctave ? samePitchClass(n, midi) : n === midi));
  }

  chordHeld(step, held) {
    const want = new Set(step.notes.map((n) => this.key(n)));
    const got = new Set([...held].map((n) => this.key(n)));
    if (want.size !== got.size) return false;
    for (const k of want) if (!got.has(k)) return false;
    return true;
  }

  advance() {
    this.index++;
    this.touched = false;
    return { result: 'ok' };
  }

  noteOn(midi, held) {
    if (this.done) return { result: 'ignore' };
    const step = this.steps[this.index];
    if (this.inStep(step, midi)) {
      this.touched = true;
      if (step.notes.length === 1) return this.advance();
      return this.chordHeld(step, held) ? this.advance() : { result: 'progress' };
    }
    if (this.inStep(this.steps[this.index - 1], midi)) return { result: 'ignore' };
    this.errors++;
    return { result: 'miss', hint: hintFor(nearestTarget(step.notes, midi), midi) };
  }

  noteOff(_midi, held) {
    if (this.done || !this.touched) return { result: 'ignore' };
    const step = this.steps[this.index];
    if (step.notes.length > 1 && this.chordHeld(step, held)) return this.advance();
    return { result: 'ignore' };
  }
}

function nearestTarget(notes, played) {
  let best = notes[0];
  for (const n of notes) if (Math.abs(n - played) < Math.abs(best - played)) best = n;
  return best;
}

export function waitStars(errors, count) {
  const r = count ? errors / count : 0;
  if (r <= 0.1 + 1e-9) return 3;
  if (r <= 0.3 + 1e-9) return 2;
  return 1;
}

export function starsFromAccuracy(accuracy, tempoRatio = 1) {
  let s = accuracy >= 0.9 ? 3 : accuracy >= 0.75 ? 2 : accuracy >= 0.5 ? 1 : 0;
  if (tempoRatio <= 0.5) s = Math.min(s, 1);
  else if (tempoRatio <= 0.7) s = Math.min(s, 2);
  return s;
}

// Mode en rythme : chaque note attendue ({ t, d, m } en temps) cherche l'événement joué le plus
// proche ({ timeMs, midi }, temps mesuré depuis le premier temps).
// slowest : Noah joue déjà au tempo le plus lent de la mission (pas de conseil « plus lent »).
export function scoreRhythm(notes, events, { bpm, tempoRatio = 1, windowMs = 160, slowest = false }) {
  const beatMs = 60000 / (bpm * tempoRatio);
  const range = windowMs * 1.5;
  const used = new Set();
  let firstWrong = null;
  const deltas = [];

  const perNote = notes.map((note, i) => {
    const T = note.t * beatMs;
    let best = -1;
    let bestWrong = -1;
    events.forEach((ev, j) => {
      if (used.has(j)) return;
      const d = Math.abs(ev.timeMs - T);
      if (d > range) return;
      if (samePitchClass(note.m, ev.midi)) {
        if (best < 0 || d < Math.abs(events[best].timeMs - T)) best = j;
      } else if (bestWrong < 0 || d < Math.abs(events[bestWrong].timeMs - T)) {
        bestWrong = j;
      }
    });
    if (best >= 0) {
      used.add(best);
      const deltaMs = events[best].timeMs - T;
      deltas.push(deltaMs);
      if (Math.abs(deltaMs) <= windowMs / 2 + 1e-6) return { status: 'ok', deltaMs, score: 1 };
      return { status: deltaMs > 0 ? 'late' : 'early', deltaMs, score: 0.5 };
    }
    if (bestWrong >= 0) {
      used.add(bestWrong);
      if (firstWrong === null) firstWrong = { i, hint: hintFor(note.m, events[bestWrong].midi) };
      return { status: 'wrong', deltaMs: events[bestWrong].timeMs - T, score: 0 };
    }
    return { status: 'missed', deltaMs: null, score: 0 };
  });

  // Notes en trop : touches jouées pendant la ligne qui ne correspondent à aucune note prévue
  // (le décompte ne compte pas). Chacune coûte une demi-note : taper au hasard ne passe pas.
  const endMs = notes.reduce((a, n) => Math.max(a, (n.t + n.d) * beatMs), 0) + range;
  const extras = events.filter((ev, j) => !used.has(j) && ev.timeMs >= -range && ev.timeMs <= endMs).length;
  const total = perNote.reduce((a, p) => a + p.score, 0);
  const accuracy = notes.length ? total / (notes.length + 0.5 * extras) : 0;
  const stars = starsFromAccuracy(accuracy, tempoRatio);
  const missed = perNote.filter((p) => p.status === 'missed').length;
  const meanDelta = deltas.length ? deltas.reduce((a, b) => a + b, 0) / deltas.length : 0;

  let tip;
  if (firstWrong) tip = `Attention à la note ${firstWrong.i + 1}. ${firstWrong.hint}.`;
  else if (extras >= Math.max(2, notes.length / 8)) tip = 'Il y a des notes en trop. Joue seulement quand une note est prévue.';
  else if (missed > 0) {
    tip = slowest
      ? "Des notes passent à la trappe. Écoute d'abord, puis suis la touche qui s'allume."
      : 'Des notes passent à la trappe. Essaie un tempo plus lent.';
  }
  else if (meanDelta > 50) tip = 'Tu es un peu en retard. Prépare ton doigt avant le beat.';
  else if (meanDelta < -50) tip = 'Tu te précipites un peu. Écoute bien le beat.';
  else if (tempoRatio < 1) tip = 'Parfait ! Essaie le tempo au-dessus.';
  else tip = "Parfait, c'est validé !";

  return { perNote: perNote.map(({ status, deltaMs }) => ({ status, deltaMs })), accuracy, stars, tip };
}

// Tirage des notes d'un défi d'oreille : jamais deux fois la même d'affilée.
export function pickRounds(pool, rounds, rand = Math.random) {
  const out = [];
  for (let i = 0; i < rounds; i++) {
    const choices = pool.length > 1 ? pool.filter((n) => n !== out[i - 1]) : pool;
    out.push(choices[Math.floor(rand() * choices.length) % choices.length]);
  }
  return out;
}
