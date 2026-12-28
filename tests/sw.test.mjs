import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const list = () => {
  const src = readFileSync(join(root, 'sw.js'), 'utf8');
  const body = src.slice(src.indexOf('APP_FILES = ['), src.indexOf('];'));
  return [...body.matchAll(/'([^']+)'/g)].map((m) => m[1]);
};
const walk = (dir) => readdirSync(join(root, dir)).flatMap((f) => {
  const rel = `${dir}/${f}`;
  return statSync(join(root, rel)).isDirectory() ? walk(rel) : [rel];
});

test('every file listed by the service worker exists', () => {
  for (const f of list()) if (f !== './') assert.ok(existsSync(join(root, f)), `missing ${f}`);
});

test('every app file is listed by the service worker', () => {
  const files = list();
  for (const f of [...walk('js'), ...walk('css'), ...walk('icons'), 'index.html', 'manifest.webmanifest']) {
    assert.ok(files.includes(f), `not cached: ${f}`);
  }
});

test('cache name is the V1a-1 one', () => {
  assert.match(readFileSync(join(root, 'sw.js'), 'utf8'), /const VERSION = 'kq-v1a-1';/);
});
