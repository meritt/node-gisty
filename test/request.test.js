import assert from 'node:assert/strict';
import { afterEach, mock, test } from 'node:test';

import { GistError } from '../lib/errors.js';
import { buildUrl, DEFAULT_BASE_URL, request } from '../lib/request.js';
import { stubFetch } from './helpers.js';

afterEach(() => mock.restoreAll());

test('buildUrl joins base and path, sets params, skips nullish', () => {
  const url = buildUrl(DEFAULT_BASE_URL, '/gists', {
    per_page: 100,
    since: undefined,
    page: null
  });

  assert.equal(`${url.origin}${url.pathname}`, 'https://api.github.com/gists');
  assert.equal(url.searchParams.get('per_page'), '100');
  assert.equal(url.searchParams.has('since'), false);
  assert.equal(url.searchParams.has('page'), false);
});

test('sends GitHub headers and bearer auth when a token is present', async () => {
  const fetch = stubFetch({ status: 200, body: { id: '1' } });
  await request(buildUrl(DEFAULT_BASE_URL, '/gists/1'), { token: 'T0KEN' });

  const { init } = fetch.calls[0];
  assert.equal(init.headers.Accept, 'application/vnd.github+json');
  assert.equal(init.headers['X-GitHub-Api-Version'], '2026-03-10');
  assert.equal(init.headers.Authorization, 'Bearer T0KEN');
});

test('omits Authorization without a token', async () => {
  const fetch = stubFetch({ status: 200, body: {} });
  await request(buildUrl(DEFAULT_BASE_URL, '/gists/public'), {});
  assert.equal(fetch.calls[0].init.headers.Authorization, undefined);
});

test('parses rate-limit headers into a Temporal.Instant', async () => {
  const reset = 1_900_000_000;
  stubFetch({
    status: 200,
    body: {},
    headers: {
      'x-ratelimit-limit': '5000',
      'x-ratelimit-remaining': '4999',
      'x-ratelimit-reset': String(reset)
    }
  });

  const { rateLimit } = await request(buildUrl(DEFAULT_BASE_URL, '/gists'), {});
  assert.equal(rateLimit.limit, 5000);
  assert.equal(rateLimit.remaining, 4999);
  assert.ok(rateLimit.reset instanceof Temporal.Instant);
  assert.equal(rateLimit.reset.epochMilliseconds, reset * 1000);
});

test('throws GistError on non-ok with message and documentation_url', async () => {
  stubFetch({
    status: 404,
    body: { message: 'Not Found', documentation_url: 'https://docs/gists' }
  });

  await assert.rejects(
    request(buildUrl(DEFAULT_BASE_URL, '/gists/x'), {}),
    (err) => {
      assert.ok(err instanceof GistError);
      assert.equal(err.status, 404);
      assert.equal(err.message, 'Not Found');
      assert.equal(err.documentationUrl, 'https://docs/gists');
      return true;
    }
  );
});

test('maps timeout errors to a clear message', async () => {
  mock.method(globalThis, 'fetch', async () => {
    const err = new Error('aborted');
    err.name = 'TimeoutError';
    throw err;
  });

  await assert.rejects(
    request(buildUrl(DEFAULT_BASE_URL, '/gists'), { timeout: 1234 }),
    /Request timed out after 1234ms/
  );
});

test('redacts the token from network error messages', async () => {
  mock.method(globalThis, 'fetch', async () => {
    throw new Error('connect failed for Bearer SECRET');
  });

  await assert.rejects(
    request(buildUrl(DEFAULT_BASE_URL, '/gists'), { token: 'SECRET' }),
    (err) => {
      assert.ok(!err.message.includes('SECRET'));
      assert.match(err.message, /REDACTED/);
      return true;
    }
  );
});

test('throws on invalid JSON in a successful response', async () => {
  mock.method(
    globalThis,
    'fetch',
    async () => new Response('not json{', { status: 200 })
  );

  await assert.rejects(
    request(buildUrl(DEFAULT_BASE_URL, '/gists'), {}),
    /Invalid JSON in response/
  );
});

test('sends the method and a JSON body with content-type', async () => {
  const fetch = stubFetch({ status: 201, body: { id: 'new' } });
  await request(buildUrl(DEFAULT_BASE_URL, '/gists'), {
    method: 'POST',
    token: 'T',
    body: { files: { 'a.txt': { content: 'x' } }, public: false }
  });

  const { init } = fetch.calls[0];
  assert.equal(init.method, 'POST');
  assert.equal(init.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(init.body), {
    files: { 'a.txt': { content: 'x' } },
    public: false
  });
});

test('returns an undefined body on 204 without parsing', async () => {
  stubFetch({ status: 204 });
  const { body } = await request(buildUrl(DEFAULT_BASE_URL, '/gists/x'), {
    method: 'DELETE'
  });
  assert.equal(body, undefined);
});
