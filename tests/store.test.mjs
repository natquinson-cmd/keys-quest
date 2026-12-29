import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sendDiagnosticTo } from '../js/sync/store.js';

test('a report counts as sent only once Firebase confirms the write', async () => {
  let confirm;
  const db = { ref: (path) => ({ push: (value) => { db.last = { path, value }; return new Promise((r) => { confirm = r; }); } }) };
  let result = null;
  const sending = sendDiagnosticTo(db, { audio: 'running' }, { player: 'test_claude', timeoutMs: 1000 }).then((ok) => { result = ok; });
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(result, null);
  confirm();
  await sending;
  assert.equal(result, true);
  assert.equal(db.last.path, 'keysquest/diagnostics');
  assert.equal(db.last.value.player, 'test_claude');
  assert.equal(db.last.value.audio, 'running');
});

test('a report that is refused, never confirmed, or has no database is not counted as sent', async () => {
  const never = { ref: () => ({ push: () => new Promise(() => {}) }) };
  assert.equal(await sendDiagnosticTo(never, {}, { timeoutMs: 20 }), false);
  const refused = { ref: () => ({ push: () => Promise.reject(new Error('PERMISSION_DENIED')) }) };
  assert.equal(await sendDiagnosticTo(refused, {}, {}), false);
  assert.equal(await sendDiagnosticTo(null, {}, {}), false);
});
