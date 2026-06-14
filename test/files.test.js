import assert from 'node:assert/strict';
import { test } from 'node:test';

import { normalizeFiles } from '../lib/files.js';

test('wraps string values into { content }', () => {
  assert.deepEqual(normalizeFiles({ 'a.txt': 'hi' }), {
    'a.txt': { content: 'hi' }
  });
});

test('passes object values through (rename/content)', () => {
  const files = { 'a.txt': { filename: 'b.txt', content: 'x' } };
  assert.deepEqual(normalizeFiles(files), files);
});

test('passes null through for deletion', () => {
  assert.deepEqual(normalizeFiles({ 'a.txt': null }), { 'a.txt': null });
});

test('handles a mix of string, object and null', () => {
  assert.deepEqual(
    normalizeFiles({
      'a.txt': 'hi',
      'b.txt': null,
      'c.txt': { filename: 'd.txt' }
    }),
    {
      'a.txt': { content: 'hi' },
      'b.txt': null,
      'c.txt': { filename: 'd.txt' }
    }
  );
});
