import assert from 'node:assert/strict';
import { afterEach, mock, test } from 'node:test';

import { GistError } from '../lib/errors.js';
import { Gisty } from '../lib/gisty.js';
import { stubFetch } from './helpers.js';

afterEach(() => mock.restoreAll());

test('constructor rejects a non-integer timeout', () => {
  assert.throws(() => new Gisty({ timeout: 1.5 }), TypeError);
});

test('constructor rejects an out-of-range timeout', () => {
  assert.throws(() => new Gisty({ timeout: -1 }), RangeError);
});

test('fetch(id) hits /gists/{id} and returns the raw body', async () => {
  const fetch = stubFetch({ status: 200, body: { id: 'abc', files: {} } });
  const gist = new Gisty({ token: 'T' });

  const result = await gist.fetch('abc');
  assert.deepEqual(result, { id: 'abc', files: {} });
  assert.equal(fetch.calls[0].url.pathname, '/gists/abc');
  assert.equal(fetch.calls[0].init.headers.Authorization, 'Bearer T');
});

test('fetch without an id throws TypeError', async () => {
  const gist = new Gisty();
  await assert.rejects(() => gist.fetch(), TypeError);
});

test('all() lists the authenticated user gists', async () => {
  const fetch = stubFetch({ status: 200, body: [{ id: '1' }] });
  const gist = new Gisty({ token: 'T' });

  await Array.fromAsync(gist.all());
  assert.equal(fetch.calls[0].url.pathname, '/gists');
  assert.equal(fetch.calls[0].url.searchParams.get('per_page'), '100');
});

test('all() uses the constructor username for the user path', async () => {
  const fetch = stubFetch({ status: 200, body: [] });
  const gist = new Gisty({ username: 'meritt' });

  await Array.fromAsync(gist.all());
  assert.equal(fetch.calls[0].url.pathname, '/users/meritt/gists');
});

test('all({ username }) overrides the constructor username', async () => {
  const fetch = stubFetch({ status: 200, body: [] });
  const gist = new Gisty({ username: 'meritt' });

  await Array.fromAsync(gist.all({ username: 'octocat' }));
  assert.equal(fetch.calls[0].url.pathname, '/users/octocat/gists');
});

test('public() lists public gists', async () => {
  const fetch = stubFetch({ status: 200, body: [] });
  await Array.fromAsync(new Gisty().public());
  assert.equal(fetch.calls[0].url.pathname, '/gists/public');
});

test('starred() requires auth and surfaces 401 as GistError', async () => {
  stubFetch({ status: 401, body: { message: 'Requires authentication' } });

  await assert.rejects(
    () => Array.fromAsync(new Gisty().starred()),
    (err) => {
      assert.ok(err instanceof GistError);
      assert.equal(err.status, 401);
      return true;
    }
  );
});

test('comments(id) hits the comments endpoint', async () => {
  const fetch = stubFetch({ status: 200, body: [{ id: 1 }] });
  await Array.fromAsync(new Gisty().comments('abc'));
  assert.equal(fetch.calls[0].url.pathname, '/gists/abc/comments');
});

test('comments without an id throws TypeError', () => {
  assert.throws(() => new Gisty().comments(), TypeError);
});

test('reads the token from the environment', async () => {
  const fetch = stubFetch({ status: 200, body: { id: 'x' } });
  const gist = new Gisty({ env: { GITHUB_TOKEN: 'ENVTOK' } });

  await gist.fetch('x');
  assert.equal(fetch.calls[0].init.headers.Authorization, 'Bearer ENVTOK');
});

test('the limit option caps collected items', async () => {
  const fetch = stubFetch({
    status: 200,
    body: [{ id: '1' }, { id: '2' }, { id: '3' }],
    headers: { link: '<https://api.github.com/gists?page=2>; rel="next"' }
  });
  const gist = new Gisty({ token: 'T' });

  const items = await Array.fromAsync(gist.all({ limit: 2 }));
  assert.equal(items.length, 2);
  assert.equal(fetch.calls.length, 1);
});

test('exposes the latest rate limit', async () => {
  stubFetch({
    status: 200,
    body: { id: 'x' },
    headers: { 'x-ratelimit-remaining': '4999' }
  });
  const gist = new Gisty({ token: 'T' });

  assert.equal(gist.rateLimit, undefined);
  await gist.fetch('x');
  assert.equal(gist.rateLimit.remaining, 4999);
});

test('list methods also update the rate limit', async () => {
  stubFetch({
    status: 200,
    body: [{ id: '1' }],
    headers: { 'x-ratelimit-remaining': '1234' }
  });
  const gist = new Gisty({ token: 'T' });

  await Array.fromAsync(gist.public());
  assert.equal(gist.rateLimit.remaining, 1234);
});

test('since and perPage are forwarded as query params', async () => {
  const fetch = stubFetch({ status: 200, body: [] });
  await Array.fromAsync(
    new Gisty().public({ since: '2026-01-01T00:00:00Z', perPage: 30 })
  );

  const { searchParams } = fetch.calls[0].url;
  assert.equal(searchParams.get('since'), '2026-01-01T00:00:00Z');
  assert.equal(searchParams.get('per_page'), '30');
});

test('create posts normalized files and defaults to secret', async () => {
  const fetch = stubFetch({ status: 201, body: { id: 'new' } });
  const gist = new Gisty({ token: 'T' });

  const created = await gist.create({
    files: { 'a.txt': 'hello' },
    description: 'd'
  });

  assert.deepEqual(created, { id: 'new' });
  const { init, url } = fetch.calls[0];
  assert.equal(url.pathname, '/gists');
  assert.equal(init.method, 'POST');
  assert.deepEqual(JSON.parse(init.body), {
    files: { 'a.txt': { content: 'hello' } },
    public: false,
    description: 'd'
  });
});

test('create rejects an empty files object', async () => {
  await assert.rejects(
    () => new Gisty({ token: 'T' }).create({ files: {} }),
    TypeError
  );
});

test('create can make a public gist', async () => {
  const fetch = stubFetch({ status: 201, body: { id: 'p' } });
  await new Gisty({ token: 'T' }).create({
    files: { 'a.txt': 'x' },
    public: true
  });
  assert.equal(JSON.parse(fetch.calls[0].init.body).public, true);
});

test('update patches files (change/rename/delete) and description', async () => {
  const fetch = stubFetch({ status: 200, body: { id: 'g' } });
  const gist = new Gisty({ token: 'T' });

  await gist.update('g', {
    files: { 'a.txt': 'new', 'old.txt': null, 'r.txt': { filename: 'n.txt' } },
    description: 'upd'
  });

  const { init, url } = fetch.calls[0];
  assert.equal(url.pathname, '/gists/g');
  assert.equal(init.method, 'PATCH');
  assert.deepEqual(JSON.parse(init.body), {
    files: {
      'a.txt': { content: 'new' },
      'old.txt': null,
      'r.txt': { filename: 'n.txt' }
    },
    description: 'upd'
  });
});

test('update requires an id and at least one change', async () => {
  const gist = new Gisty({ token: 'T' });
  await assert.rejects(() => gist.update(), TypeError);
  await assert.rejects(() => gist.update('g', {}), TypeError);
});

test('delete sends DELETE and resolves to undefined', async () => {
  const fetch = stubFetch({ status: 204 });
  const gist = new Gisty({ token: 'T' });

  const result = await gist.delete('g');
  assert.equal(result, undefined);
  assert.equal(fetch.calls[0].url.pathname, '/gists/g');
  assert.equal(fetch.calls[0].init.method, 'DELETE');
});

test('delete requires an id', async () => {
  await assert.rejects(() => new Gisty({ token: 'T' }).delete(), TypeError);
});

test('fetch(id, sha) hits the revision path', async () => {
  const fetch = stubFetch({ status: 200, body: { id: 'g' } });
  await new Gisty().fetch('g', 'abc123');
  assert.equal(fetch.calls[0].url.pathname, '/gists/g/abc123');
});

test('history(id) lists revisions', async () => {
  const fetch = stubFetch({ status: 200, body: [{ version: 'v1' }] });
  await Array.fromAsync(new Gisty().history('g'));
  assert.equal(fetch.calls[0].url.pathname, '/gists/g/commits');
});

test('history without an id throws TypeError', () => {
  assert.throws(() => new Gisty().history(), TypeError);
});

test('forks(id) lists forks', async () => {
  const fetch = stubFetch({ status: 200, body: [{ id: 'f' }] });
  await Array.fromAsync(new Gisty().forks('g'));
  assert.equal(fetch.calls[0].url.pathname, '/gists/g/forks');
});

test('forks without an id throws TypeError', () => {
  assert.throws(() => new Gisty().forks(), TypeError);
});

test('comment(id, commentId) hits the single-comment path', async () => {
  const fetch = stubFetch({ status: 200, body: { id: 1 } });
  await new Gisty().comment('g', 42);
  assert.equal(fetch.calls[0].url.pathname, '/gists/g/comments/42');
});

test('comment requires both a gist id and a comment id', async () => {
  const gist = new Gisty();
  await assert.rejects(() => gist.comment(), TypeError);
  await assert.rejects(() => gist.comment('g'), TypeError);
});
