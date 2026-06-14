export class GistError extends Error {
  constructor(message, { status, documentationUrl, rateLimit, cause } = {}) {
    super(message, cause ? { cause } : undefined);

    this.name = 'GistError';
    this.status = status;
    this.documentationUrl = documentationUrl;
    this.rateLimit = rateLimit;
  }
}
