import assert from 'node:assert/strict';
import { test } from 'node:test';

import { GistError } from '../lib/errors.js';

test('GistError carries metadata and a name', () => {
  const rateLimit = { remaining: 10 };
  const err = new GistError('boom', {
    status: 404,
    documentationUrl: 'https://docs',
    rateLimit
  });

  assert.ok(err instanceof Error);
  assert.equal(err.name, 'GistError');
  assert.equal(err.message, 'boom');
  assert.equal(err.status, 404);
  assert.equal(err.documentationUrl, 'https://docs');
  assert.equal(err.rateLimit, rateLimit);
});

test('GistError chains a cause when provided', () => {
  const cause = new Error('root');
  const err = new GistError('wrap', { cause });
  assert.equal(err.cause, cause);
});

test('GistError works with no options', () => {
  const err = new GistError('bare');
  assert.equal(err.status, undefined);
  assert.equal(err.cause, undefined);
});
