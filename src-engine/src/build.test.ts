import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { envFile, planBuild } from './dockerfile';
import { branchSlug, PROJECT_NAME, targetOf } from './manifests';
import { loadConfig } from './config';
import { makeCipher, verifyGithubSignature } from './crypto';
import crypto from 'node:crypto';

function repo(files: Record<string, string>) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cl-repo-'));
  for (const [f, c] of Object.entries(files)) fs.writeFileSync(path.join(dir, f), c);
  return dir;
}

test("a repo's own Dockerfile wins and its EXPOSE sets the port", () => {
  const p = planBuild(repo({ Dockerfile: 'FROM x\nEXPOSE 4000\n', 'package.json': '{}' }), null);
  assert.deepEqual(p, { kind: 'dockerfile', port: 4000, dockerfile: null });
  assert.equal(planBuild(repo({ Dockerfile: 'FROM x' }), 9000).port, 9000);
});

test('Next.js and Node apps get a non-root node image', () => {
  const next = planBuild(repo({ 'package.json': '{"dependencies":{"next":"15"},"scripts":{"build":"next build","start":"next start"}}', 'package-lock.json': '{}' }), null);
  assert.equal(next.kind, 'next');
  assert.equal(next.port, 3000);
  assert.match(next.dockerfile!, /npm ci && npm run build/);
  assert.match(next.dockerfile!, /USER node/);
  assert.match(next.dockerfile!, /--mount=type=secret,id=env,uid=1000/);
  const node = planBuild(repo({ 'package.json': '{"scripts":{"start":"node server.js"}}', 'pnpm-lock.yaml': '' }), null);
  assert.equal(node.kind, 'node');
  assert.match(node.dockerfile!, /pnpm install'/);
});

test('Vite-style builds and plain HTML are served by unprivileged nginx with SPA fallback', () => {
  const vite = planBuild(repo({ 'package.json': '{"scripts":{"build":"vite build"}}' }), null);
  assert.equal(vite.kind, 'static-build');
  assert.equal(vite.port, 8080);
  assert.match(vite.dockerfile!, /nginx-unprivileged/);
  assert.match(vite.dockerfile!, /try_files \$uri \$uri\/ \/index\.html/);
  assert.equal(planBuild(repo({ 'index.html': '<h1>hi</h1>' }), null).kind, 'static');
  assert.throws(() => planBuild(repo({ 'README.md': '' }), null), /Cannot detect/);
});

test('env file for the build secret is shell-safe', () => {
  assert.equal(envFile({ A: "it's $HOME `x`" }), `A='it'\\''s $HOME \`x\`'\n`);
});

test('preview hosts never collide with project hosts and fit in one DNS label', () => {
  const cfg = loadConfig({ LAB_DOMAIN: 'lab.convobox.in' });
  assert.equal(targetOf(cfg, 'shop', 'production', 'main').host, 'shop.lab.convobox.in');
  assert.equal(targetOf(cfg, 'shop', 'preview', 'feat/x').host, 'shop--feat-x.lab.convobox.in');
  assert.ok(!PROJECT_NAME.test('shop--feat-x'), 'project names cannot contain the preview separator');
  const long = targetOf(cfg, 'a'.repeat(24), 'preview', 'feature/' + 'very-long-branch-name-'.repeat(5));
  assert.ok(long.host.split('.')[0].length <= 63);
  assert.notEqual(branchSlug('x'.repeat(40) + 'a'), branchSlug('x'.repeat(40) + 'b'));
});

test('encryption round-trips and tampering is detected', () => {
  const c = makeCipher(crypto.randomBytes(32).toString('base64'));
  const blob = c.encrypt('secret');
  assert.equal(c.decrypt(blob), 'secret');
  const b = Buffer.from(blob, 'base64'); b[b.length - 1] ^= 1;
  assert.throws(() => c.decrypt(b.toString('base64')));
  assert.throws(() => makeCipher('short'), /32 random bytes/);
});

test('GitHub signature check', () => {
  const body = Buffer.from('{"a":1}');
  const sig = 'sha256=' + crypto.createHmac('sha256', 's3cret').update(body).digest('hex');
  assert.ok(verifyGithubSignature('s3cret', body, sig));
  assert.ok(!verifyGithubSignature('other', body, sig));
  assert.ok(!verifyGithubSignature('s3cret', Buffer.from('{"a":2}'), sig));
  assert.ok(!verifyGithubSignature('s3cret', body, undefined));
});
