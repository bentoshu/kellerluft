import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { TEXTS, pickLanguage } from '../js/i18n.js';

const root = new URL('../', import.meta.url);

test('both languages have the same texts, and German uses Swiss spelling', () => {
  assert.deepEqual(Object.keys(TEXTS.de).sort(), Object.keys(TEXTS.en).sort());
  assert.doesNotMatch(JSON.stringify(TEXTS.de), /ß/);
});

test('language choice', () => {
  assert.equal(pickLanguage(null, 'de-CH'), 'de');
  assert.equal(pickLanguage(null, 'fr'), 'en');
  assert.equal(pickLanguage('en', 'de-CH'), 'en');
});

test('service worker version matches the files, so phones get updates', () => {
  const sw = readFileSync(new URL('sw.js', root), 'utf8');
  const files = [...sw.match(/const FILES = \[([^\]]+)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  const hash = createHash('sha256');
  for (const file of files) hash.update(readFileSync(new URL(file === './' ? 'index.html' : file, root)));
  const expected = hash.digest('hex').slice(0, 10);
  assert.equal(sw.match(/VERSION = '([^']+)'/)[1], expected, `Set VERSION in sw.js to '${expected}'`);
});
