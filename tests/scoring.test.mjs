import { test } from 'node:test';
import assert from 'node:assert/strict';
import { StepMatcher, hintFor, waitStars, starsFromAccuracy, scoreRhythm, pickRounds } from '../js/game/scoring.js';

test('single notes advance, any octave, a wrong note gives a hint', () => {
  const m = new StepMatcher([{ notes: [60] }, { notes: [62] }]);
  assert.equal(m.noteOn(72, new Set([72])).result, 'ok');
  const r = m.noteOn(64, new Set([64]));
  assert.equal(r.result, 'miss');
  assert.equal(r.hint, 'Tu as joué Mi, il fallait Ré : la touche juste à gauche');
  assert.equal(m.noteOn(62, new Set([62])).result, 'ok');
  assert.equal(m.done, true);
  assert.equal(m.errors, 1);
});

test('chord pressed in sequence with a slip', () => {
  const m = new StepMatcher([{ notes: [61, 63] }]);
  assert.equal(m.noteOn(61, new Set([61])).result, 'progress');
  assert.equal(m.noteOn(62, new Set([61, 62])).result, 'miss');
  m.noteOff(62, new Set([61]));
  assert.equal(m.noteOn(63, new Set([61, 63])).result, 'ok');
  assert.equal(m.errors, 1);
  assert.equal(m.done, true);
});

test('chord completes when the wrong key held during the last press is released', () => {
  const m = new StepMatcher([{ notes: [61, 63] }]);
  m.noteOn(61, new Set([61]));
  m.noteOn(62, new Set([61, 62]));
  assert.equal(m.noteOn(63, new Set([61, 62, 63])).result, 'progress');
  assert.equal(m.noteOff(62, new Set([61, 63])).result, 'ok');
  assert.equal(m.done, true);
});

test('releasing keys never completes a step that was not touched yet', () => {
  const m = new StepMatcher([{ notes: [61, 63, 66] }, { notes: [61, 63] }]);
  m.noteOn(61, new Set([61]));
  m.noteOn(63, new Set([61, 63]));
  assert.equal(m.noteOn(66, new Set([61, 63, 66])).result, 'ok');
  assert.equal(m.noteOff(66, new Set([61, 63])).result, 'ignore');
  assert.equal(m.index, 1);
});

test('the previous step note played again is ignored, not a miss', () => {
  const m = new StepMatcher([{ notes: [64] }, { notes: [65] }]);
  m.noteOn(64, new Set([64]));
  assert.equal(m.noteOn(64, new Set([64])).result, 'ignore');
  assert.equal(m.errors, 0);
});

test('exact octave mode rejects other octaves', () => {
  const m = new StepMatcher([{ notes: [60] }], { anyOctave: false });
  assert.equal(m.noteOn(72, new Set([72])).result, 'miss');
  assert.equal(m.noteOn(60, new Set([60])).result, 'ok');
});

test('hint far away', () => {
  assert.equal(hintFor(57, 64), 'Tu as joué Mi, il fallait La : va plus à droite');
  assert.equal(hintFor(60, 67), 'Tu as joué Sol, il fallait Do : va plus à droite');
  assert.equal(hintFor(62, 67), 'Tu as joué Sol, il fallait Ré : va plus à gauche');
  assert.equal(hintFor(61, 60), 'Tu as joué Do, il fallait Do# : la touche juste à droite');
});

test('wait stars from errors', () => {
  assert.equal(waitStars(0, 5), 3);
  assert.equal(waitStars(1, 5), 2);
  assert.equal(waitStars(3, 5), 1);
});

test('tempo caps stars', () => {
  assert.equal(starsFromAccuracy(1, 0.7), 2);
  assert.equal(starsFromAccuracy(1, 1), 3);
});

const line = [0, 1, 2, 3, 4, 5, 6, 7].map((t) => ({ t, d: 1, m: t % 2 ? 53 : 57 }));
const at = (bpm, ratio, offset = 0, shift = 0) => line.map((n) => ({ timeMs: (n.t * 60000) / (bpm * ratio) + offset, midi: n.m + shift }));

test('perfect rhythm gives 3 stars', () => {
  const r = scoreRhythm(line, at(80, 1), { bpm: 80 });
  assert.equal(r.stars, 3);
  assert.ok(r.accuracy > 0.99);
});

test('70 ms late still gets 2 stars or more and a timing tip', () => {
  const r = scoreRhythm(line, at(80, 1, 70), { bpm: 80 });
  assert.ok(r.stars >= 2, `stars ${r.stars}`);
  assert.match(r.tip, /en retard/);
  assert.match(r.tip, /beat/);
});

test('half the notes missing gives at most 1 star', () => {
  const r = scoreRhythm(line, at(80, 1).filter((_, i) => i % 2 === 0), { bpm: 80 });
  assert.ok(r.stars <= 1);
  assert.equal(r.perNote.filter((p) => p.status === 'missed').length, 4);
});

test('an octave higher still counts', () => {
  assert.equal(scoreRhythm(line, at(80, 1, 0, 12), { bpm: 80 }).stars, 3);
});

test('perfect at 70 % tempo gives 2 stars', () => {
  assert.equal(scoreRhythm(line, at(80, 0.7), { bpm: 80, tempoRatio: 0.7 }).stars, 2);
});

test('a wrong note is reported with a note hint', () => {
  const ev = at(80, 1).map((e, i) => (i === 1 ? { ...e, midi: 55 } : e));
  const r = scoreRhythm(line, ev, { bpm: 80 });
  assert.equal(r.perNote[1].status, 'wrong');
  assert.match(r.tip, /note 2/);
  assert.match(r.tip, /il fallait Fa/);
  assert.ok(!r.tip.includes('—'));
});

test('rounds never repeat the same note twice in a row', () => {
  const r = pickRounds([60, 64, 67], 20);
  assert.equal(r.length, 20);
  assert.ok(r.every((x) => [60, 64, 67].includes(x)));
  for (let i = 1; i < r.length; i++) assert.notEqual(r[i], r[i - 1]);
});

// Ligne d'un temps sur deux (comme w0-11).
const half = [0, 2, 4, 6, 8, 10, 12, 14].map((t) => ({ t, d: 2, m: 45 }));
const beatMs = 60000 / 84;

test('extra notes between the expected ones lower the stars', () => {
  const every = Array.from({ length: 16 }, (_, b) => ({ timeMs: b * beatMs, midi: 45 }));
  const r = scoreRhythm(half, every, { bpm: 84 });
  assert.ok(r.stars <= 1, `stars ${r.stars}`);
  assert.match(r.tip, /en trop/);
});

test('mashing a key does not pass a rhythm mission', () => {
  const mash = Array.from({ length: 140 }, (_, i) => ({ timeMs: i * 90, midi: 48 }));
  const r = scoreRhythm(line.map((n) => ({ ...n, m: 48 })), mash, { bpm: 80 });
  assert.equal(r.stars, 0);
});

test('one accidental extra note keeps 3 stars', () => {
  const ev = [...at(80, 1), { timeMs: 375, midi: 57 }];
  assert.equal(scoreRhythm(line, ev, { bpm: 80 }).stars, 3);
});

test('keys pressed during the count-in are not counted', () => {
  const ev = [{ timeMs: -2500, midi: 60 }, { timeMs: -1800, midi: 62 }, { timeMs: -900, midi: 64 }, ...at(80, 1)];
  const r = scoreRhythm(line, ev, { bpm: 80 });
  assert.equal(r.stars, 3);
  assert.doesNotMatch(r.tip, /en trop/);
});

test('missed notes suggest a slower tempo, except when already at the slowest one', () => {
  const half = (ratio) => at(80, ratio).filter((_, i) => i % 2 === 0);
  assert.match(scoreRhythm(line, half(1), { bpm: 80 }).tip, /tempo plus lent/);
  const slowest = scoreRhythm(line, half(0.7), { bpm: 80, tempoRatio: 0.7, slowest: true });
  assert.doesNotMatch(slowest.tip, /tempo plus lent/);
  assert.match(slowest.tip, /Écoute d'abord/);
});
