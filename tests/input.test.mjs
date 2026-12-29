import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createInputBus } from '../js/input/bus.js';
import { parseMidiMessage, connectMidi } from '../js/input/midi.js';
import { KEYMAP, keyToMidi, attachQwerty } from '../js/input/qwerty.js';
import { medianOffset, LATENCY_WARN_MS } from '../js/input/calib-math.js';

test('velocity 0 is note off', () => {
  assert.deepEqual(parseMidiMessage([0x90, 60, 0]), { type: 'off', midi: 60, velocity: 0, channel: 0 });
  assert.deepEqual(parseMidiMessage([0x90, 60, 100]), { type: 'on', midi: 60, velocity: 100, channel: 0 });
  assert.equal(parseMidiMessage([0x80, 60, 64]).type, 'off');
});

test('any channel accepted, pedal parsed, other messages ignored', () => {
  assert.deepEqual(parseMidiMessage(new Uint8Array([0x93, 64, 80])), { type: 'on', midi: 64, velocity: 80, channel: 3 });
  assert.deepEqual(parseMidiMessage([0xB2, 64, 127]), { type: 'pedal', down: true, channel: 2 });
  assert.deepEqual(parseMidiMessage([0xB0, 64, 0]), { type: 'pedal', down: false, channel: 0 });
  assert.equal(parseMidiMessage([0xB0, 7, 100]), null);
  assert.equal(parseMidiMessage([0xF8]), null);
  assert.equal(parseMidiMessage([0xFE]), null);
  assert.equal(parseMidiMessage([0xC3, 5]), null);
  assert.equal(parseMidiMessage([]), null);
});

test('bus held set', () => {
  const bus = createInputBus();
  const seen = [];
  const off = bus.on((ev) => seen.push([ev.type, ev.midi, [...bus.held()].sort()]));
  bus.emit({ type: 'on', midi: 60, velocity: 90, timeMs: 0, source: 'screen' });
  bus.emit({ type: 'on', midi: 64, velocity: 90, timeMs: 1, source: 'screen' });
  bus.emit({ type: 'off', midi: 60, velocity: 0, timeMs: 2, source: 'screen' });
  assert.deepEqual([...bus.held()], [64]);
  assert.deepEqual(seen[1], ['on', 64, [60, 64]]);
  off();
  bus.emit({ type: 'off', midi: 64, velocity: 0, timeMs: 3, source: 'screen' });
  assert.equal(seen.length, 3);
});

function fakeInput(name) {
  return { id: name, name, state: 'connected', onmidimessage: null };
}

function fakeAccess() {
  const access = { inputs: new Map(), onstatechange: null };
  access.plug = (input) => { access.inputs.set(input.id, input); access.onstatechange?.({ port: input }); };
  access.unplug = (input) => { access.inputs.delete(input.id); input.state = 'disconnected'; access.onstatechange?.({ port: input }); };
  return access;
}

test('hot plug adds and removes inputs', async () => {
  const access = fakeAccess();
  const bus = createInputBus();
  const statuses = [];
  const events = [];
  bus.on((ev) => events.push(ev));
  const midi = await connectMidi(bus, { access: Promise.resolve(access), toTimeMs: (t) => t + 1000, onStatus: (s, names) => statuses.push([s, names]) });
  assert.deepEqual(statuses.at(-1), ['none', []]);
  const keys = fakeInput('GO:KEYS');
  access.plug(keys);
  assert.deepEqual(statuses.at(-1), ['connected', ['GO:KEYS']]);
  assert.deepEqual(midi.inputNames(), ['GO:KEYS']);
  keys.onmidimessage({ data: new Uint8Array([0x90, 60, 99]), timeStamp: 500 });
  assert.equal(events.length, 1);
  assert.deepEqual(events[0], { type: 'on', midi: 60, velocity: 99, timeMs: 1500, source: 'midi' });
  keys.onmidimessage({ data: new Uint8Array([0xFE]), timeStamp: 510 });
  assert.equal(events.length, 1);
  access.unplug(keys);
  assert.deepEqual(statuses.at(-1), ['none', []]);
  midi.stop();
  assert.equal(access.onstatechange, null);
});

test('an input already plugged at start is connected', async () => {
  const access = fakeAccess();
  access.inputs.set('a', fakeInput('GO:KEYS'));
  const statuses = [];
  await connectMidi(createInputBus(), { access: Promise.resolve(access), toTimeMs: (t) => t, onStatus: (s, n) => statuses.push([s, n]) });
  assert.deepEqual(statuses.at(-1), ['connected', ['GO:KEYS']]);
});

test('denied access reports status', async () => {
  const statuses = [];
  const midi = await connectMidi(createInputBus(), { access: Promise.reject(new Error('SecurityError')), toTimeMs: (t) => t, onStatus: (s) => statuses.push(s) });
  assert.deepEqual(statuses, ['denied']);
  assert.deepEqual(midi.inputNames(), []);
  midi.stop();
});

test('no Web MIDI reports unsupported', async () => {
  const statuses = [];
  await connectMidi(createInputBus(), { access: null, toTimeMs: (t) => t, onStatus: (s) => statuses.push(s) });
  assert.deepEqual(statuses, ['unsupported']);
});

function fakeTarget() {
  const handlers = {};
  return {
    addEventListener: (type, fn) => { handlers[type] = fn; },
    removeEventListener: (type) => { delete handlers[type]; },
    fire: (type, ev) => handlers[type]?.({ timeStamp: 10, target: {}, preventDefault() {}, ...ev }),
    handlers,
  };
}

test('qwerty repeat ignored', () => {
  const bus = createInputBus();
  const events = [];
  bus.on((ev) => events.push(ev));
  const target = fakeTarget();
  const detach = attachQwerty(bus, { toTimeMs: (t) => t + 5, target });
  target.fire('keydown', { code: 'KeyA', repeat: true });
  assert.equal(events.length, 0);
  target.fire('keydown', { code: 'KeyA' });
  assert.deepEqual(events[0], { type: 'on', midi: 60, velocity: 90, timeMs: 15, source: 'qwerty' });
  target.fire('keyup', { code: 'KeyA' });
  assert.equal(events[1].type, 'off');
  detach();
  assert.deepEqual(Object.keys(target.handlers), []);
});

test('qwerty ignores keys typed into a text field, and octave keys shift', () => {
  const bus = createInputBus();
  const events = [];
  bus.on((ev) => events.push(ev));
  const target = fakeTarget();
  attachQwerty(bus, { toTimeMs: (t) => t, target });
  target.fire('keydown', { code: 'KeyA', target: { tagName: 'INPUT' } });
  assert.equal(events.length, 0);
  target.fire('keydown', { code: 'KeyX' });
  target.fire('keydown', { code: 'KeyA' });
  assert.equal(events[0].midi, 72);
  target.fire('keydown', { code: 'KeyZ' });
  target.fire('keyup', { code: 'KeyA' });
  assert.equal(events[1].midi, 72, 'the note released is the one that was pressed');
});

test('key map', () => {
  assert.equal(keyToMidi('KeyA', 0), 60);
  assert.equal(keyToMidi('KeyW', 0), 61);
  assert.equal(keyToMidi('KeyK', 0), 72);
  assert.equal(keyToMidi('KeyH', 1), 81);
  assert.equal(keyToMidi('KeyQ', 0), null);
  assert.equal(Object.keys(KEYMAP).length, 13);
});

test('median calibration offset', () => {
  assert.equal(medianOffset([0, 600, 1200, 1800], [40, 650, 1235, 1840]), 40);
  assert.equal(medianOffset([0, 600, 1200, 1800, 2400, 3000, 3600, 4200], [40, 650]), null);
  assert.equal(LATENCY_WARN_MS, 100);
});

import { createMidiLog } from '../js/input/midi.js';

test('diagnostic log keeps the last 10 musical messages and only counts clock and active sensing', () => {
  const log = createMidiLog(10);
  for (let i = 0; i < 20; i++) log.push(new Uint8Array([0xfe]));
  log.push(new Uint8Array([0xf8]));
  log.push(new Uint8Array([0x90, 0x3c, 0x64]));
  assert.deepEqual(log.entries().map((e) => e.bytes), ['90 3c 64']);
  assert.equal(log.systemCount(), 21);
  for (let i = 0; i < 12; i++) log.push([0x80, 60 + i, 0]);
  assert.equal(log.entries().length, 10);
  assert.equal(log.entries().at(-1).bytes, '80 47 00');
});

test('unplugging the keyboard releases the notes it was holding', async () => {
  const access = fakeAccess();
  const bus = createInputBus();
  const events = [];
  bus.on((ev) => events.push(ev));
  await connectMidi(bus, { access: Promise.resolve(access), toTimeMs: (t) => t });
  const keys = fakeInput('GO:KEYS');
  access.plug(keys);
  keys.onmidimessage({ data: new Uint8Array([0x90, 60, 99]), timeStamp: 1 });
  keys.onmidimessage({ data: new Uint8Array([0x90, 64, 99]), timeStamp: 2 });
  keys.onmidimessage({ data: new Uint8Array([0x80, 64, 0]), timeStamp: 3 });
  bus.emit({ type: 'on', midi: 67, velocity: 80, timeMs: 4, source: 'screen' });
  access.unplug(keys);
  assert.deepEqual([...bus.held()], [67]);
  const last = events.at(-1);
  assert.equal(last.type, 'off');
  assert.equal(last.midi, 60);
  assert.equal(last.source, 'midi');
});
