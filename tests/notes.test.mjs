import { test } from 'node:test';
import assert from 'node:assert/strict';
import { noteName, pcName, letterName, parseNote, pitchClass, samePitchClass, isBlack, midiToFreq } from '../js/music/notes.js';

test('French note names with octave, MIDI 60 is Do4', () => {
  assert.equal(noteName(60), 'Do4');
  assert.equal(noteName(57), 'La3');
  assert.equal(noteName(45), 'La2');
  assert.equal(noteName(61), 'Do#4');
});

test('pitch class names, French and letters', () => {
  assert.equal(pcName(62), 'Ré');
  assert.equal(pcName(74), 'Ré');
  assert.equal(letterName(69), 'A');
  assert.equal(letterName(61), 'C#');
  assert.equal(pitchClass(71), 11);
});

test('parse French note names, sharps accepted', () => {
  assert.equal(parseNote('Sol#2'), 44);
  assert.equal(parseNote('Do4'), 60);
  assert.equal(parseNote('Ré#4'), 63);
  assert.ok([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].every(i => parseNote(noteName(60 + i)) === 60 + i));
});

test('unknown note names throw', () => {
  assert.throws(() => parseNote('Xx4'));
});

test('same pitch class across octaves only', () => {
  assert.equal(samePitchClass(45, 69), true);
  assert.equal(samePitchClass(45, 46), false);
});

test('black keys', () => {
  assert.equal(isBlack(61), true);
  assert.equal(isBlack(64), false);
  assert.equal(isBlack(70), true);
});

test('A4 is 440 Hz', () => {
  assert.ok(Math.abs(midiToFreq(69) - 440) < 1e-9);
});
