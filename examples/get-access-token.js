#!/usr/bin/env node

// Creates and verifies a GitHub token for gisty.
// Run: node examples/get-access-token.js

import { stdin, stdout } from 'node:process';
import { createInterface } from 'node:readline/promises';

import { Gisty } from '../lib/index.js';

const CREATE_URL = 'https://github.com/settings/personal-access-tokens/new';

console.log(`Create a fine-grained personal access token:

  1. Open ${CREATE_URL}
  2. Name and expiration: your choice
  3. Repository access:    Public repositories (or none)
  4. Account permissions:  leave empty for read-only, or Gists: Read and write to write
  5. Generate the token and copy it (starts with "github_pat_")
`);

const rl = createInterface({ input: stdin, output: stdout });
const answer = await rl.question(
  'Paste the token to verify it (or press Enter to skip): '
);
rl.close();

const token = answer.trim();

if (!token) {
  console.log('\nSet it as GITHUB_TOKEN when ready.');
  process.exit(0);
}

try {
  await Array.fromAsync(new Gisty({ token }).all({ limit: 1 }));
  console.log('\nToken works. Set it as:\n');
  console.log(`  export GITHUB_TOKEN=${token}`);
} catch (err) {
  console.error(`\nToken check failed: ${err.message}`);
  process.exit(1);
}
