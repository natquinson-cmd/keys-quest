// Moteur audio avec un faux AudioContext : réveil iPhone, coupure des sons d'un écran,
// et beat affiché au moment où on l'entend.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';

const handlers = {};
const store = {};

class Param {
  constructor(v = 0) { this.value = v; }
  setValueAtTime(v) { this.value = v; }
  linearRampToValueAtTime(v) { this.value = v; }
  exponentialRampToValueAtTime(v) { this.value = v; }
  setTargetAtTime() {}
  cancelScheduledValues() {}
}
class Node {
  constructor(ctx) { this.ctx = ctx; this.outs = new Set(); }
  connect(n) { this.outs.add(n); return n; }
  disconnect() { this.outs.clear(); }
}
class Gain extends Node {
  constructor(c) { super(c); this.gain = new Param(1); c.gains.push(this); }
}
class Source extends Node {
  constructor(c) { super(c); this.frequency = new Param(); this.detune = new Param(); }
  start() {}
  stop() {}
}
class Filter extends Node {
  constructor(c) { super(c); this.frequency = new Param(); }
}
class FakeCtx {
  constructor() {
    FakeCtx.made++;
    this.currentTime = 0;
    this.sampleRate = 8000;
    this.state = 'suspended';
    this.resumed = 0;
    this.gains = [];
    this.destination = new Node(this);
  }
  createGain() { return new Gain(this); }
  createOscillator() { return new Source(this); }
  createBufferSource() { return new Source(this); }
  createBiquadFilter() { return new Filter(this); }
  createBuffer(_ch, len) { return { sampleRate: this.sampleRate, getChannelData: () => new Float32Array(len) }; }
  resume() { this.resumed++; this.state = 'running'; return Promise.resolve(); }
}
FakeCtx.made = 0;

globalThis.window = { AudioContext: FakeCtx, addEventListener: (t, fn) => { (handlers[t] ||= []).push(fn); } };
globalThis.document = { hidden: false, addEventListener: () => {} };
globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); } };

const engine = await import('../js/audio/engine.js');
const synth = await import('../js/audio/synth.js');
const { BeatPlayer } = await import('../js/audio/beat.js');

// Doit rester le premier test : aucun contexte audio n'existe encore.
test('the first tap or key creates and wakes the audio context (iPhone)', () => {
  for (const ev of ['touchend', 'click', 'keydown']) assert.ok(handlers[ev], `no ${ev} listener`);
  assert.equal(FakeCtx.made, 0);
  handlers.touchend.forEach((fn) => fn());
  assert.equal(FakeCtx.made, 1);
  assert.equal(engine.audioContext().resumed, 1);
});

const fedTo = (ctx, out) => ctx.gains.filter((g) => g.outs.has(out)).length;

test('stopping a sound group cuts the notes it already scheduled', async () => {
  const ctx = engine.audioContext();
  const group = synth.soundGroup();
  const out = group.fresh();
  synth.playLine([{ t: 0, d: 1, m: 60 }, { t: 8, d: 1, m: 62 }], 60, 0, out);
  assert.equal(fedTo(ctx, out), 2);
  assert.ok(out.outs.has(engine.master()));
  group.stop();
  await new Promise((r) => setTimeout(r, 120));
  assert.equal(out.outs.size, 0);
});

test('listening again cuts the previous listen', async () => {
  const group = synth.soundGroup();
  const first = group.fresh();
  synth.playSteps([{ notes: [60] }, { notes: [64] }], 80, 0, first);
  const second = group.fresh();
  await new Promise((r) => setTimeout(r, 120));
  assert.equal(first.outs.size, 0);
  assert.ok(second.outs.has(engine.master()));
});

test('beat lights fire when the beat is heard, not when it is scheduled', () => {
  engine.device.set({ latencyMs: 100 });
  mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  try {
    const seen = [];
    const beat = new BeatPlayer();
    beat.start(60, { countIn: 1, startAt: 0.05, onBeat: (b) => seen.push(b) });
    mock.timers.tick(100);
    assert.deepEqual(seen, [], 'lit before the sound reaches the ear');
    mock.timers.tick(60);
    assert.deepEqual(seen, [-4]);
    beat.stop();
  } finally {
    mock.timers.reset();
  }
});

test('the heard beat position lags the audio clock by the measured delay', () => {
  engine.device.set({ latencyMs: 250 });
  assert.equal(engine.heardBeat(10.25, 10, 0.5), 0);
  assert.equal(engine.heardBeat(11.25, 10, 0.5), 2);
});
