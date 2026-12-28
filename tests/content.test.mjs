import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WORLDS, TEASERS, allMissions, findMission } from '../js/content/worlds.js';

const missions = allMissions();

test('mission ids are unique and stable', () => {
  const ids = missions.map((m) => m.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ids) assert.match(id, /^w0-(\d+|boss)$/);
  for (let i = 1; i <= 12; i++) assert.ok(findMission('w0-' + i), `w0-${i} missing`);
  assert.equal(findMission('w0-boss').type, 'boss');
});

test('every mission has a title and an intro', () => {
  for (const m of missions) {
    assert.ok(m.title && m.title.length > 2, m.id);
    assert.ok(m.intro && m.intro.length > 5, m.id);
  }
});

test('lessons have 2 to 4 cards', () => {
  for (const m of missions.filter((x) => x.type === 'lesson')) {
    assert.ok(m.cards.length >= 2 && m.cards.length <= 4, m.id);
    for (const c of m.cards) assert.ok(c.emoji && c.text, m.id);
  }
});

test('play missions have playable steps in the keyboard range', () => {
  for (const m of missions.filter((x) => x.type === 'play')) {
    assert.ok(m.steps.length >= 1, m.id);
    for (const s of m.steps) {
      assert.ok(s.notes.length >= 1, m.id);
      for (const n of s.notes) assert.ok(Number.isInteger(n) && n >= 36 && n <= 96, `${m.id} ${n}`);
    }
  }
});

test('rhythm missions are sorted, with a tempo and tempo steps', () => {
  for (const m of missions.filter((x) => x.type === 'rhythm')) {
    assert.ok(m.notes.length >= 4, m.id);
    for (let i = 1; i < m.notes.length; i++) assert.ok(m.notes[i].t > m.notes[i - 1].t, m.id);
    for (const n of m.notes) {
      assert.ok(n.d > 0, m.id);
      assert.ok(n.m >= 36 && n.m <= 96, m.id);
    }
    assert.ok(m.bpm >= 60 && m.bpm <= 120, m.id);
    assert.deepEqual(m.tempos, [0.7, 0.85, 1]);
    assert.ok(['pop', 'click'].includes(m.beat), m.id);
  }
});

test('ear missions have a pool and rounds', () => {
  const ear = missions.filter((x) => x.type === 'ear');
  assert.ok(ear.length >= 1);
  for (const m of ear) {
    assert.ok(m.pool.length >= 2, m.id);
    assert.ok(m.rounds >= 3, m.id);
  }
});

test('exactly one mission is « soon », the boss', () => {
  const soon = missions.filter((m) => m.soon);
  assert.equal(soon.length, 1);
  assert.equal(soon[0].id, 'w0-boss');
});

test('World 0 has its title and four levels', () => {
  assert.equal(WORLDS[0].title, 'Premiers pas');
  assert.deepEqual(WORLDS[0].levels.map((l) => l.id), ['w0l1', 'w0l2', 'w0l3', 'w0l4']);
});

test('specific notes: black keys, bass line, beat', () => {
  assert.deepEqual(findMission('w0-2').steps[0].notes, [61, 63]);
  assert.deepEqual(findMission('w0-2').steps[3].notes, [66, 68, 70]);
  assert.deepEqual(findMission('w0-8').steps.map((s) => s.notes[0]), [45, 41, 48, 43, 45, 41, 48, 43]);
  assert.equal(findMission('w0-10').notes.length, 16);
  assert.deepEqual(findMission('w0-11').notes.map((n) => n.t), [0, 2, 4, 6, 8, 10, 12, 14]);
  assert.deepEqual(findMission('w0-12').notes.map((n) => n.m), [45, 45, 45, 45, 41, 41, 41, 41, 48, 48, 48, 48, 43, 43, 43, 43]);
  assert.equal(findMission('w0-6').warmup, true);
});

test('four teasers for the next worlds', () => {
  assert.equal(TEASERS.length, 4);
  for (const t of TEASERS) assert.ok(t.emoji && t.title && t.subtitle);
});

test('no em dash and no « échec » anywhere in the content', () => {
  const text = JSON.stringify({ WORLDS, TEASERS });
  assert.ok(!text.includes('—'), 'em dash found');
  assert.ok(!/échec/i.test(text), 'échec found');
});
