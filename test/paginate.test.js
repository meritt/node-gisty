import assert from 'node:assert/strict';
import { afterEach, mock, test } from 'node:test';

import { paginate } from '../lib/paginate.js';
import { stubFetch } from './helpers.js';

afterEach(() => mock.restoreAll());

test('follows the Link rel="next" header across pages', async () => {
  const page2 = 'https://api.github.com/gists?page=2';
  const fetch = stubFetch((url) => {
    if (url.searchParams.get('page') === '2') {
      return { status: 200, body: [{ id: '3' }, { id: '4' }] };
    }

    return {
      status: 200,
      body: [{ id: '1' }, { id: '2' }],
      headers: { link: `<${page2}>; rel="next"` }
    };
  });

  const items = await Array.fromAsync(
    paginate(new URL('https://api.github.com/gists'), {})
  );

  assert.deepEqual(
    items.map((g) => g.id),
    ['1', '2', '3', '4']
  );
  assert.equal(fetch.calls.length, 2);
  assert.equal(fetch.calls[1].url.href, page2);
});

test('stops at the limit without fetching further pages', async () => {
  const fetch = stubFetch({
    status: 200,
    body: [{ id: '1' }, { id: '2' }, { id: '3' }],
    headers: { link: '<https://api.github.com/gists?page=2>; rel="next"' }
  });

  const items = await Array.fromAsync(
    paginate(new URL('https://api.github.com/gists'), { limit: 2 })
  );

  assert.deepEqual(
    items.map((g) => g.id),
    ['1', '2']
  );
  assert.equal(fetch.calls.length, 1);
});

test('invokes onRateLimit for each page', async () => {
  stubFetch({
    status: 200,
    body: [{ id: '1' }],
    headers: { 'x-ratelimit-remaining': '42' }
  });

  const seen = [];
  await Array.fromAsync(
    paginate(new URL('https://api.github.com/gists'), {
      onRateLimit: (rl) => seen.push(rl.remaining)
    })
  );

  assert.deepEqual(seen, [42]);
});

test('handles a single page with no Link header', async () => {
  const fetch = stubFetch({ status: 200, body: [{ id: '1' }] });

  const items = await Array.fromAsync(
    paginate(new URL('https://api.github.com/gists/x/comments'), {})
  );

  assert.deepEqual(items, [{ id: '1' }]);
  assert.equal(fetch.calls.length, 1);
});

test('limit 0 yields nothing and makes no request', async () => {
  const fetch = stubFetch({ status: 200, body: [{ id: '1' }] });

  const items = await Array.fromAsync(
    paginate(new URL('https://api.github.com/gists'), { limit: 0 })
  );

  assert.deepEqual(items, []);
  assert.equal(fetch.calls.length, 0);
});
