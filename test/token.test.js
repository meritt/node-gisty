import assert from 'node:assert/strict';
import { test } from 'node:test';

import { resolveToken, TOKEN_ENV_VAR } from '../lib/token.js';

test('prefers an explicit token over the environment', () => {
  assert.equal(
    resolveToken('explicit', { [TOKEN_ENV_VAR]: 'env' }),
    'explicit'
  );
});

test('falls back to the environment variable', () => {
  assert.equal(resolveToken(undefined, { [TOKEN_ENV_VAR]: 'env' }), 'env');
});

test('returns undefined when nothing is set', () => {
  assert.equal(resolveToken(undefined, {}), undefined);
});

test('the env var is GITHUB_TOKEN', () => {
  assert.equal(TOKEN_ENV_VAR, 'GITHUB_TOKEN');
});
