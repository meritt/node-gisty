import { mock } from 'node:test';

export function makeResponse(status, body, headers = {}) {
  const empty = status === 204 || body === undefined;
  return new Response(empty ? null : JSON.stringify(body), { status, headers });
}

export function stubFetch(handler) {
  const calls = [];
  const m = mock.method(globalThis, 'fetch', async (input, init) => {
    const url = new URL(input);
    calls.push({ url, init });

    const {
      status = 200,
      body = {},
      headers = {}
    } = typeof handler === 'function'
      ? handler(url, calls.length - 1)
      : handler;

    return makeResponse(status, body, headers);
  });

  m.calls = calls;
  return m;
}
