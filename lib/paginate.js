import { request } from './request.js';

function nextLink(headers) {
  const match = headers.get('link')?.match(/<([^>]+)>;\s*rel="next"/);

  return match?.[1];
}

export async function* paginate(
  url,
  { token, timeout, limit, onRateLimit } = {}
) {
  if (limit === 0) {
    return;
  }

  let next = url;
  let count = 0;

  while (next) {
    const { body, headers, rateLimit } = await request(next, {
      token,
      timeout
    });

    if (onRateLimit && rateLimit) {
      onRateLimit(rateLimit);
    }

    for (const item of body) {
      yield item;
      count += 1;

      if (count === limit) {
        return;
      }
    }

    next = nextLink(headers);
  }
}
