import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { TA } from '../../src/ta.js';

// Every message a person can see from the Apps Script backend must have a Tamil translation
// (or match one of the sentence patterns in src/i18n.js).
const dir = new URL('../../apps-script/', import.meta.url);
const messages = new Set();
for (const f of readdirSync(dir).filter((n) => n.endsWith('.gs'))) {
  const code = readFileSync(new URL(f, dir), 'utf8');
  for (const m of code.matchAll(/fail_\(\s*'((?:[^'\\]|\\.)*)'/g)) { if (!/ $/.test(m[1])) messages.add(m[1].replace(/\\'/g, "'")); }
}
const PATTERNS = [/^Please remove phone numbers or links from .+\. Buyers contact Kaalnadai Bazar\.$/, /^Please enter .+ in rupees \(numbers only\)\.$/,
  /^This video is .+ seconds\. Please choose one of 15 seconds or less\.$/, /^Please make .+ shorter\.$/, /^Please check .+\.$/, /^Please enter .+\.$/];

test('every message from the Apps Script backend has a Tamil translation', () => {
  const missing = [...messages].filter((m) => !TA[m] && !PATTERNS.some((re) => re.test(m)));
  assert.deepEqual(missing, []);
});
