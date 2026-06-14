export const TOKEN_ENV_VAR = 'GITHUB_TOKEN';

export function resolveToken(token, env = process.env) {
  return token ?? env?.[TOKEN_ENV_VAR];
}
