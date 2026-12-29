import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createScope } from '../js/ui/scope.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test('a delayed step runs while the screen is open', async () => {
  const scope = createScope();
  let ran = 0;
  scope.later(() => ran++, 5);
  await wait(20);
  assert.equal(ran, 1);
});

test('leaving the screen cancels pending delayed steps', async () => {
  const scope = createScope();
  let ran = 0;
  scope.later(() => ran++, 5);
  scope.later(() => ran++, 10);
  scope.close();
  await wait(25);
  assert.equal(ran, 0);
});

test('after leaving, the screen is no longer alive and new steps never run', async () => {
  const scope = createScope();
  assert.equal(scope.alive, true);
  scope.close();
  assert.equal(scope.alive, false);
  let ran = 0;
  scope.later(() => ran++, 1);
  await wait(10);
  assert.equal(ran, 0);
});
