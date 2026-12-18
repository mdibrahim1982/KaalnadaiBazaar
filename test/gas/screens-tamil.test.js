import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TA } from '../../src/ta.js';
import { TAGS, CANCEL, STATUS } from '../../src/rules.js';
import { CATEGORIES } from '../../src/shared.js';

test('every word on screen has Tamil', () => {
  const read = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
  const used = ['App', 'Admin', 'Buy', 'Sell', 'Login', 'Messages', 'ui'].flatMap((f) => [...read(`../../src/${f}.jsx`).matchAll(/\bt\('((?:[^'\\]|\\.)*)'/g)].map((m) => m[1].replace(/\\'/g, "'")));
  const fixed = [...TAGS.buyer, ...TAGS.seller, ...CANCEL, ...Object.values(STATUS), ...CATEGORIES.flatMap((c) => [c[0], c[2]])];
  assert.deepEqual([...used, ...fixed].filter((k) => !TA[k]), []);
});
