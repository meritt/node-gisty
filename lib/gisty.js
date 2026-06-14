import { normalizeFiles } from './files.js';
import { paginate } from './paginate.js';
import { buildUrl, DEFAULT_BASE_URL, request } from './request.js';
import { resolveToken } from './token.js';

const DEFAULT_TIMEOUT = 30000;
const MAX_TIMEOUT = 2147483647;
const DEFAULT_PER_PAGE = 100;

export class Gisty {
  #token;
  #username;
  #baseUrl;
  #timeout;
  #rateLimit;

  constructor({
    token,
    username,
    env,
    baseUrl = DEFAULT_BASE_URL,
    timeout = DEFAULT_TIMEOUT
  } = {}) {
    if (!Number.isSafeInteger(timeout)) {
      throw new TypeError('timeout must be an integer number of milliseconds');
    }

    if (timeout < 0 || timeout > MAX_TIMEOUT) {
      throw new RangeError(`timeout must be between 0 and ${MAX_TIMEOUT} ms`);
    }

    this.#token = resolveToken(token, env);
    this.#username = username;
    this.#baseUrl = baseUrl;
    this.#timeout = timeout;
  }

  get rateLimit() {
    return this.#rateLimit;
  }

  async fetch(id, sha) {
    const path = gistPath(id);

    return this.#send('GET', sha ? `${path}/${encodeURIComponent(sha)}` : path);
  }

  all({ username = this.#username, ...options } = {}) {
    const path = username
      ? `/users/${encodeURIComponent(username)}/gists`
      : '/gists';

    return this.#list(path, options);
  }

  public(options) {
    return this.#list('/gists/public', options);
  }

  starred(options) {
    return this.#list('/gists/starred', options);
  }

  history(id, options) {
    return this.#list(`${gistPath(id)}/commits`, options);
  }

  forks(id, options) {
    return this.#list(`${gistPath(id)}/forks`, options);
  }

  comments(id, options) {
    return this.#list(`${gistPath(id)}/comments`, options);
  }

  async comment(id, commentId) {
    const path = gistPath(id);
    if (!commentId) {
      throw new TypeError('a comment id is required');
    }

    return this.#send(
      'GET',
      `${path}/comments/${encodeURIComponent(commentId)}`
    );
  }

  async create({ files, description, public: isPublic = false } = {}) {
    if (!hasFiles(files)) {
      throw new TypeError('create needs a non-empty files object');
    }

    return this.#send('POST', '/gists', {
      files: normalizeFiles(files),
      description,
      public: isPublic
    });
  }

  async update(id, { files, description } = {}) {
    const path = gistPath(id);
    if (files === undefined && description === undefined) {
      throw new TypeError('update needs files or a description');
    }

    const body = { description };
    if (files !== undefined) {
      body.files = normalizeFiles(files);
    }

    return this.#send('PATCH', path, body);
  }

  async delete(id) {
    return this.#send('DELETE', gistPath(id));
  }

  async #send(method, path, body) {
    const url = buildUrl(this.#baseUrl, path);
    const result = await request(url, {
      method,
      body,
      token: this.#token,
      timeout: this.#timeout
    });

    this.#track(result.rateLimit);

    return result.body;
  }

  #list(path, { since, perPage = DEFAULT_PER_PAGE, limit } = {}) {
    const url = buildUrl(this.#baseUrl, path, { per_page: perPage, since });

    return paginate(url, {
      token: this.#token,
      timeout: this.#timeout,
      limit,
      onRateLimit: (rateLimit) => this.#track(rateLimit)
    });
  }

  #track(rateLimit) {
    if (rateLimit) {
      this.#rateLimit = rateLimit;
    }
  }
}

function gistPath(id) {
  if (!id) {
    throw new TypeError('a gist id is required');
  }

  return `/gists/${encodeURIComponent(id)}`;
}

function hasFiles(files) {
  return (
    typeof files === 'object' && files !== null && Object.keys(files).length > 0
  );
}
