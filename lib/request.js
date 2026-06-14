import { GistError } from './errors.js';

export const DEFAULT_BASE_URL = 'https://api.github.com';

const API_VERSION = '2026-03-10';

function redact(text, token) {
  return token ? text.replaceAll(token, 'REDACTED') : text;
}

function parseRateLimit(headers) {
  const limit = headers.get('x-ratelimit-limit');
  const remaining = headers.get('x-ratelimit-remaining');
  const reset = headers.get('x-ratelimit-reset');

  if (limit == null && remaining == null && reset == null) {
    return undefined;
  }

  const rateLimit = {};
  if (limit != null) {
    rateLimit.limit = Number(limit);
  }
  if (remaining != null) {
    rateLimit.remaining = Number(remaining);
  }
  if (reset != null) {
    rateLimit.reset = Temporal.Instant.fromEpochMilliseconds(
      Number(reset) * 1000
    );
  }

  return rateLimit;
}

export function buildUrl(baseUrl, path, params = {}) {
  const base = baseUrl.replace(/\/+$/, '');
  const cleanPath = String(path).replace(/^\/+/, '');
  const url = new URL(`${base}/${cleanPath}`);

  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) {
      continue;
    }

    url.searchParams.set(key, String(value));
  }

  return url;
}

export async function request(
  url,
  { method = 'GET', body, token, timeout } = {}
) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': API_VERSION
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const init = { method, headers };

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }

  if (timeout) {
    init.signal = AbortSignal.timeout(timeout);
  }

  let response;
  try {
    response = await fetch(url, init);
  } catch (cause) {
    const message =
      cause?.name === 'TimeoutError'
        ? `Request timed out after ${timeout}ms`
        : `Network request failed: ${redact(String(cause?.message ?? cause), token)}`;
    throw new GistError(message, { cause });
  }

  const rateLimit = parseRateLimit(response.headers);

  if (response.status === 204) {
    return { body: undefined, headers: response.headers, rateLimit };
  }

  let data;
  let parseFailed = false;
  try {
    data = await response.json();
  } catch {
    data = {};
    parseFailed = true;
  }

  if (!response.ok) {
    throw new GistError(data?.message ?? `HTTP ${response.status}`, {
      status: response.status,
      documentationUrl: data?.documentation_url,
      rateLimit
    });
  }

  if (parseFailed) {
    throw new GistError('Invalid JSON in response', {
      status: response.status,
      rateLimit
    });
  }

  return { body: data, headers: response.headers, rateLimit };
}
