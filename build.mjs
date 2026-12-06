// Stamps the git sha of HEAD into a copy of app/ -> docs/ (R6: meta tag in the head, same sha in the footer).
import { execSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const sha = execSync('git rev-parse HEAD', { encoding: 'utf8' }).trim();
const dirty = execSync('git status --porcelain app', { encoding: 'utf8' }).trim();
if (dirty) {
  console.error('app/ has uncommitted changes; commit first so the sha names this build.');
  process.exit(1);
}
rmSync('docs', { recursive: true, force: true });
mkdirSync('docs', { recursive: true });
cpSync('app', 'docs', { recursive: true });
const html = readFileSync('docs/index.html', 'utf8').replaceAll('__BUILD_SHA__', sha);
writeFileSync('docs/index.html', html);
console.log(sha);
