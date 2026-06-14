export function normalizeFiles(files) {
  const out = {};

  for (const [name, value] of Object.entries(files)) {
    out[name] = typeof value === 'string' ? { content: value } : value;
  }

  return out;
}
