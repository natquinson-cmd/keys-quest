import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyProgress, normalize, recordResult, addPractice, xpOf, levelOf, streakOf, mergeProgress, isoWeekKey } from '../js/game/progress.js';
import { isUnlocked, nextMission, buildDailySession } from '../js/game/session.js';

const N = (m, t) => ({ t, d: 1, m });
const WORLDS = [
  { id: 'w0', title: 'Premiers pas', levels: [
    { id: 'w0l1', title: 'A', missions: [
      { id: 'w0-1', type: 'lesson', title: 'Leçon' },
      { id: 'w0-2', type: 'play', title: 'Note', steps: [{ notes: [57] }], notes: [N(57, 0)], bpm: 60 },
    ] },
    { id: 'w0l2', title: 'B', missions: [
      { id: 'w0-3', type: 'play', title: 'Échauffement', warmup: true, steps: [{ notes: [58] }], notes: [N(58, 0)], bpm: 60 },
      { id: 'w0-4', type: 'rhythm', title: 'Riff', notes: [N(57, 0)], bpm: 60 },
      { id: 'w0-5', type: 'boss', title: 'Boss', notes: [N(57, 0)], bpm: 60 },
    ] },
  ] },
];
const day = (iso) => new Date(iso + 'T12:00:00');
const withSessions = (dates) => dates.reduce((p, d, i) => addPractice(p, 's' + i, d, 5, 1), emptyProgress('elie'));

test('xp of one 3-star mission is 65', () => {
  const p = recordResult(emptyProgress('elie'), 'w0-2', { stars: 3, accuracy: 1 }, day('2026-12-27'));
  assert.equal(xpOf(p), 65);
});

test('practice minutes add xp', () => {
  const p = addPractice(emptyProgress('elie'), 'a', '2026-12-27', 10, 1);
  assert.equal(xpOf(p), 15);
});

test('level thresholds grow by 50', () => {
  assert.equal(levelOf(0).level, 1);
  assert.equal(levelOf(99).level, 1);
  assert.equal(levelOf(100).level, 2);
  assert.equal(levelOf(250).level, 3);
  assert.equal(levelOf(450).level, 4);
  assert.deepEqual(levelOf(300), { level: 3, into: 50, next: 200 });
});

test('record keeps best stars and counts attempts', () => {
  let p = recordResult(emptyProgress('elie'), 'w0-2', { stars: 3, accuracy: 0.95 }, day('2026-12-26'));
  p = recordResult(p, 'w0-2', { stars: 1, accuracy: 0.5 }, day('2026-12-27'));
  assert.deepEqual(p.missions['w0-2'], { stars: 3, best: 0.95, attempts: 2, first: '2026-12-26', last: '2026-12-27' });
});

test('iso week key', () => {
  assert.equal(isoWeekKey('2026-12-27'), isoWeekKey('2026-12-21'));
  assert.notEqual(isoWeekKey('2026-12-28'), isoWeekKey('2026-12-27'));
});

test('streak counts consecutive days up to yesterday', () => {
  assert.equal(streakOf(withSessions(['2026-12-24', '2026-12-25', '2026-12-26']), '2026-12-27'), 3);
  assert.equal(streakOf(withSessions(['2026-12-25', '2026-12-26', '2026-12-27']), '2026-12-27'), 3);
  assert.equal(streakOf(withSessions(['2026-12-20']), '2026-12-27'), 0);
});

test('one missing day per week is bridged by the joker', () => {
  assert.equal(streakOf(withSessions(['2026-12-22', '2026-12-23', '2026-12-25', '2026-12-26']), '2026-12-27'), 4);
});

test('two gaps in the same week break the streak', () => {
  assert.equal(streakOf(withSessions(['2026-12-21', '2026-12-23', '2026-12-25', '2026-12-26']), '2026-12-27'), 3);
});

test('merge keeps best and unions sessions', () => {
  let a = recordResult(emptyProgress('elie'), 'w0-5', { stars: 2, accuracy: 0.8 }, day('2026-12-26'));
  a = addPractice(a, 'A', '2026-12-26', 7, 1);
  let b = recordResult(emptyProgress('elie'), 'w0-5', { stars: 3, accuracy: 0.92 }, day('2026-12-27'));
  b = addPractice(b, 'B', '2026-12-27', 4, 1);
  const m = mergeProgress(a, b);
  assert.equal(m.missions['w0-5'].stars, 3);
  assert.equal(m.missions['w0-5'].first, '2026-12-26');
  assert.equal(m.missions['w0-5'].last, '2026-12-27');
  assert.deepEqual(Object.keys(m.sessions).sort(), ['A', 'B']);
  assert.deepEqual(mergeProgress(a, a), normalize(a));
  assert.deepEqual(mergeProgress(m, a), m);
});

test('merge takes the larger minutes of the same session', () => {
  const a = addPractice(emptyProgress('elie'), 'S', '2026-12-27', 3, 1);
  const b = addPractice(a, 'S', '2026-12-27', 4, 1);
  assert.equal(mergeProgress(a, b).sessions.S.minutes, 7);
  assert.equal(mergeProgress(b, a).sessions.S.minutes, 7);
});

test('normalize fills the maps Firebase drops', () => {
  const p = normalize({});
  assert.deepEqual(p.missions, {});
  assert.deepEqual(p.sessions, {});
  assert.deepEqual(p.feedback, {});
  assert.deepEqual(normalize(null).missions, {});
});

test('missions unlock one after the other', () => {
  const p0 = emptyProgress('elie');
  assert.equal(isUnlocked(p0, WORLDS, 'w0-1'), true);
  assert.equal(isUnlocked(p0, WORLDS, 'w0-2'), false);
  const p1 = recordResult(p0, 'w0-1', { stars: 1, accuracy: 1 }, day('2026-12-27'));
  assert.equal(isUnlocked(p1, WORLDS, 'w0-2'), true);
});

test('next mission on empty progress is the first one', () => {
  assert.equal(nextMission(emptyProgress('elie'), WORLDS), 'w0-1');
});

test('daily session: warmup, two missions, review, fun', () => {
  let p = emptyProgress('elie');
  for (const id of ['w0-1', 'w0-2', 'w0-3']) p = recordResult(p, id, { stars: 2, accuracy: 0.8 }, day('2026-12-20'));
  const s = buildDailySession(p, WORLDS, '2026-12-27');
  assert.deepEqual(s.map((i) => i.kind), ['warmup', 'main', 'main2', 'review', 'fun']);
  assert.equal(s[0].missionId, 'w0-3');
  assert.equal(s[1].missionId, 'w0-4');
  assert.equal(s[2].missionId, 'w0-5');
  assert.equal(s[3].missionId, 'w0-2');
});

import { progressEquals } from '../js/game/progress.js';

test('progress equality ignores key order (Firebase sorts keys)', () => {
  let a = recordResult(emptyProgress('elie'), 'w1-2', { stars: 2, accuracy: 0.8 }, day('2026-12-27'));
  a = recordResult(a, 'w0-1', { stars: 3, accuracy: 1 }, day('2026-12-27'));
  const shuffled = JSON.parse(JSON.stringify({ sessions: a.sessions, missions: { 'w0-1': a.missions['w0-1'], 'w1-2': a.missions['w1-2'] }, feedback: {}, player: a.player, v: 1, createdAt: a.createdAt }));
  assert.equal(progressEquals(a, shuffled), true);
  assert.equal(progressEquals(a, recordResult(a, 'w0-1', { stars: 3, accuracy: 1 }, day('2026-12-28'))), false);
});

test('first day session has the first two missions', () => {
  const s = buildDailySession(emptyProgress('elie'), WORLDS, '2026-12-27');
  assert.deepEqual(s.map((i) => i.missionId || i.kind), ['w0-1', 'w0-2', 'fun']);
});

import { dailyPlan, planStatus } from '../js/game/session.js';

test('the daily plan is frozen for the day, a new day builds a new one', () => {
  const p0 = emptyProgress('elie');
  const plan = dailyPlan(p0, WORLDS, '2026-12-27', null);
  assert.deepEqual(plan.items.map((i) => i.missionId || i.kind), ['w0-1', 'w0-2', 'fun']);
  const p1 = recordResult(p0, 'w0-1', { stars: 2, accuracy: 1 }, day('2026-12-27'));
  assert.deepEqual(dailyPlan(p1, WORLDS, '2026-12-27', plan), plan);
  const next = dailyPlan(p1, WORLDS, '2026-12-28', plan);
  assert.equal(next.date, '2026-12-28');
  assert.equal(next.items.find((i) => i.kind === 'main').missionId, 'w0-2');
});

test('« Défi suivant » is locked until the main challenge is done, then it opens', () => {
  const p0 = emptyProgress('elie');
  const plan = dailyPlan(p0, WORLDS, '2026-12-27', null);
  const s0 = planStatus(plan, p0, WORLDS, new Set());
  assert.equal(s0.items[1].locked, true);
  const p1 = recordResult(p0, 'w0-1', { stars: 1, accuracy: 1 }, day('2026-12-27'));
  const s1 = planStatus(plan, p1, WORLDS, new Set(['w0-1']));
  assert.equal(s1.items[0].done, true);
  assert.equal(s1.items[1].locked, false);
  assert.equal(s1.items[1].done, false);
});

test('playing the session items in order completes the session, on any day', () => {
  for (const start of [[], ['w0-1'], ['w0-1', 'w0-2', 'w0-3']]) {
    let p = emptyProgress('elie');
    for (const id of start) p = recordResult(p, id, { stars: 2, accuracy: 0.8 }, day('2026-12-20'));
    const plan = dailyPlan(p, WORLDS, '2026-12-27', null);
    const done = new Set();
    for (const item of plan.items) {
      const st = planStatus(plan, p, WORLDS, done).items.find((x) => x.kind === item.kind);
      assert.equal(st.locked, false, `${item.kind} locked (start ${start})`);
      if (item.missionId) p = recordResult(p, item.missionId, { stars: 1, accuracy: 0.6 }, day('2026-12-27'));
      done.add(item.missionId || 'fun');
    }
    assert.equal(planStatus(plan, p, WORLDS, done).allDone, true);
  }
});

test('done marks follow the mission, not the slot: finishing main does not tick main2', () => {
  const p0 = emptyProgress('elie');
  const plan = dailyPlan(p0, WORLDS, '2026-12-27', null);
  const p1 = recordResult(p0, 'w0-1', { stars: 1, accuracy: 1 }, day('2026-12-27'));
  const st = planStatus(plan, p1, WORLDS, new Set(['w0-1']));
  assert.deepEqual(st.items.map((i) => i.done), [true, false, false]);
  assert.equal(st.allDone, false);
});

test('the weekly joker already covers yesterday in the morning, before he plays', () => {
  const p = withSessions(['2026-12-23', '2026-12-24', '2026-12-25']);
  assert.equal(streakOf(p, '2026-12-27'), 3);
  assert.equal(streakOf(p, '2026-12-26'), 3);
});

test('two missed days in the same week still break the streak', () => {
  const p = withSessions(['2026-12-22', '2026-12-23', '2026-12-24']);
  assert.equal(streakOf(p, '2026-12-27'), 0);
});

const SOON = [
  { id: 'w0', title: 'Premiers pas', levels: [
    { id: 'w0l1', title: 'A', missions: [
      { id: 'w0-1', type: 'lesson', title: 'Leçon' },
      { id: 'w0-boss', type: 'boss', title: 'Boss', soon: true },
    ] },
  ] },
];

test('a « soon » mission is never unlocked, never next, never in a session', () => {
  const p = recordResult(emptyProgress('noah'), 'w0-1', { stars: 3, accuracy: 1 }, day('2026-12-27'));
  assert.equal(isUnlocked(p, SOON, 'w0-boss'), false);
  assert.equal(nextMission(p, SOON), null);
  assert.ok(!buildDailySession(p, SOON).some((i) => i.missionId === 'w0-boss'));
});

test('empty progress starts the session with the first mission of a two-mission world', () => {
  const two = [{ id: 'w0', title: 'P', levels: [{ id: 'l', title: 'A', missions: [
    { id: 'w0-1', type: 'lesson', title: 'A' }, { id: 'w0-2', type: 'play', title: 'B', steps: [{ notes: [60] }] },
  ] }] }];
  assert.deepEqual(buildDailySession(emptyProgress('noah'), two)[0], { kind: 'main', missionId: 'w0-1' });
});

test('play and ear missions can come back as review', () => {
  const w = [{ id: 'w0', title: 'P', levels: [{ id: 'l', title: 'A', missions: [
    { id: 'w0-1', type: 'ear', title: 'A', pool: [60, 64], rounds: 3 },
    { id: 'w0-2', type: 'lesson', title: 'B' },
    { id: 'w0-3', type: 'lesson', title: 'C' },
  ] }] }];
  let p = recordResult(emptyProgress('noah'), 'w0-1', { stars: 2, accuracy: 1 }, day('2026-12-20'));
  assert.ok(buildDailySession(p, w).some((i) => i.kind === 'review' && i.missionId === 'w0-1'));
});

// Données venues de Firebase (règle ouverte) : rien ne doit bloquer ou casser l'appli.
test('hostile numbers from the cloud are clamped to sane values', () => {
  const n = normalize({
    player: { x: 1 },
    missions: { 'w0-1': { stars: 1e308, best: 'beaucoup', attempts: -5, first: { a: 1 }, last: 42 } },
    sessions: { s: { date: 7, minutes: 1e300, missions: 1e9 } },
    feedback: { 'w0-1': { value: { x: 1 }, at: 'demain' } },
    createdAt: 'hier',
  });
  assert.deepEqual(n.missions['w0-1'], { stars: 3, best: 0, attempts: 0, first: null, last: null });
  assert.deepEqual(n.sessions.s, { date: '', minutes: 1440, missions: 1000 });
  assert.equal(n.player, '');
  assert.equal(n.feedback['w0-1'].at, 0);
  assert.equal(n.createdAt, null);
});

test('valid progress goes through normalize unchanged', () => {
  const p = recordResult(emptyProgress('Test'), 'w0-2', { stars: 2, accuracy: 0.8 }, new Date('2026-12-28T10:00:00'));
  const n = normalize(addPractice(p, '2026-12-28_x', '2026-12-28', 12.5, 1));
  assert.deepEqual(n.missions['w0-2'], { stars: 2, best: 0.8, attempts: 1, first: '2026-12-28', last: '2026-12-28' });
  assert.deepEqual(n.sessions['2026-12-28_x'], { date: '2026-12-28', minutes: 12.5, missions: 1 });
});

test('levelOf returns quickly even for an absurd XP total', () => {
  const t = Date.now();
  const r = levelOf(1e308);
  assert.ok(Date.now() - t < 50, 'too slow');
  assert.ok(Number.isFinite(r.level) && r.level > 1);
  assert.equal(levelOf(NaN).level, 1);
});
