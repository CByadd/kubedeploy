process.env.NODE_ENV = 'test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { beforeEach, test } from 'node:test';
import { buildApp } from './app';
import { loadConfig } from './config';
import { openDb } from './db';
import type { Kube } from './kube';
import type { Exec } from './pipeline';

const SHA = 'a'.repeat(40);

function setup(opts: { repoFiles?: Record<string, string> } = {}) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cloudlab-'));
  const cfg = loadConfig({
    DATA_DIR: dataDir, UI_DIR: path.join(dataDir, 'no-ui'), CLOUDLAB_MASTER_KEY: crypto.randomBytes(32).toString('base64'),
    ADMIN_PASSWORD: 'correct horse battery', LAB_DOMAIN: 'lab.example.com', NODE_IP: '201.18.206.78', ROLLOUT_TIMEOUT_MS: '60000',
  });
  const applied: any[] = [];
  const deleted: string[] = [];
  const commands: { cmd: string; args: string[] }[] = [];
  const state = { ready: true, fetched: SHA };
  const kube: Kube = {
    async apply(obj) { applied.push(obj); return obj; },
    async del(p) { deleted.push(p); },
    async patch() { return {}; },
    async text() { return ''; },
    async stream() { return (async function* () {})(); },
    async get(p) {
      if (p === '/apis/networking.k8s.io/v1/ingresses') {
        return { items: [{ metadata: { namespace: 'convobox-prod' }, spec: { rules: [{ host: 'shop.example.org' }] } }] };
      }
      const d = [...applied].reverse().find(o => o.kind === 'Deployment' && p.endsWith(`/deployments/${o.metadata.name}`));
      if (!d) return null;
      const n = d.spec.replicas;
      return {
        metadata: { generation: 1 }, spec: d.spec,
        status: { observedGeneration: 1, replicas: n, updatedReplicas: n, availableReplicas: state.ready ? n : 0,
          conditions: state.ready ? [] : [{ type: 'Progressing', reason: 'ProgressDeadlineExceeded' }] },
      };
    },
  };
  const exec: Exec = async (cmd, args, { cwd, onLine }) => {
    commands.push({ cmd, args });
    if (cmd === 'git' && args[0] === 'checkout') {
      for (const [f, c] of Object.entries(opts.repoFiles ?? { 'package.json': '{"scripts":{"build":"vite build"}}' })) {
        fs.writeFileSync(path.join(cwd!, f), c);
      }
    }
    if (cmd === 'git' && args.includes('fetch')) state.fetched = /^[0-9a-f]{40}$/.test(args.at(-1)!) ? args.at(-1)! : SHA;
    if (cmd === 'git' && args[0] === 'rev-parse') onLine(state.fetched);
    if (cmd === 'buildctl') onLine('#1 DONE');
  };
  const db = openDb(':memory:');
  const { app, pipeline } = buildApp({ cfg, db, kube, exec, sleep: async () => {} });
  return { app, pipeline, db, cfg, applied, deleted, commands, state };
}

async function login(app: ReturnType<typeof setup>['app']) {
  const res = await app.inject({ method: 'POST', url: '/api/login', payload: { username: 'admin', password: 'correct horse battery' } });
  assert.equal(res.statusCode, 200);
  const cookie = res.cookies.find(c => c.name === 'cl_session')!;
  return { cookie: `cl_session=${cookie.value}`, csrf: res.json().csrf as string, raw: cookie };
}

async function createProject(app: ReturnType<typeof setup>['app'], s: { cookie: string; csrf: string }, body: any = {}) {
  const res = await app.inject({
    method: 'POST', url: '/api/projects', headers: { cookie: s.cookie, 'x-csrf-token': s.csrf },
    payload: { name: 'shop', repo: 'https://github.com/Acme/Shop.git', ...body },
  });
  assert.equal(res.statusCode, 200, res.body);
  const detail = await app.inject({ url: '/api/projects/shop', headers: { cookie: s.cookie } });
  return detail.json();
}

function signedPush(secret: string, payload: any, event = 'push') {
  const body = JSON.stringify(payload);
  const sig = 'sha256=' + crypto.createHmac('sha256', secret).update(body).digest('hex');
  return { method: 'POST' as const, url: '/api/webhooks/github', payload: body,
    headers: { 'content-type': 'application/json', 'x-github-event': event, 'x-hub-signature-256': sig } };
}

let t: ReturnType<typeof setup>;
beforeEach(() => { t = setup(); });

// --- auth ---

test('API requires a session', async () => {
  assert.equal((await t.app.inject({ url: '/api/projects' })).statusCode, 401);
  assert.equal((await t.app.inject({ url: '/api/health' })).statusCode, 200);
});

test('login rejects a wrong password and sets a hardened cookie on success', async () => {
  const bad = await t.app.inject({ method: 'POST', url: '/api/login', payload: { username: 'admin', password: 'nope' } });
  assert.equal(bad.statusCode, 401);
  const s = await login(t.app);
  assert.equal(s.raw.httpOnly, true);
  assert.equal(s.raw.secure, true);
  assert.equal(s.raw.sameSite, 'Strict');
  assert.equal((await t.app.inject({ url: '/api/projects', headers: { cookie: s.cookie } })).statusCode, 200);
});

test('mutations without the CSRF token are refused', async () => {
  const s = await login(t.app);
  const res = await t.app.inject({ method: 'POST', url: '/api/projects', headers: { cookie: s.cookie }, payload: { name: 'x1', repo: 'a/b' } });
  assert.equal(res.statusCode, 403);
  const wrong = await t.app.inject({ method: 'POST', url: '/api/projects', headers: { cookie: s.cookie, 'x-csrf-token': 'x' }, payload: { name: 'x1', repo: 'a/b' } });
  assert.equal(wrong.statusCode, 403);
});

test('logout invalidates the session', async () => {
  const s = await login(t.app);
  await t.app.inject({ method: 'POST', url: '/api/logout', headers: { cookie: s.cookie, 'x-csrf-token': s.csrf } });
  assert.equal((await t.app.inject({ url: '/api/me', headers: { cookie: s.cookie } })).statusCode, 401);
});

test('login is rate limited per IP', async () => {
  for (let i = 0; i < 10; i++) {
    await t.app.inject({ method: 'POST', url: '/api/login', payload: { username: 'admin', password: 'nope' } });
  }
  const res = await t.app.inject({ method: 'POST', url: '/api/login', payload: { username: 'admin', password: 'correct horse battery' } });
  assert.equal(res.statusCode, 429);
});

test('env values are stored encrypted and never returned', async () => {
  const s = await login(t.app);
  await createProject(t.app, s);
  const put = await t.app.inject({ method: 'PUT', url: '/api/projects/shop/env', headers: { cookie: s.cookie, 'x-csrf-token': s.csrf }, payload: { key: 'API_KEY', value: 'super-secret-value' } });
  assert.equal(put.statusCode, 200);
  const row = t.db.prepare('SELECT value_enc FROM env_vars').get() as any;
  assert.ok(!row.value_enc.includes('super-secret'));
  const detail = await t.app.inject({ url: '/api/projects/shop', headers: { cookie: s.cookie } });
  assert.deepEqual(detail.json().env, ['API_KEY']);
  assert.ok(!detail.body.includes('super-secret'));
});

// --- webhook ---

test('webhook with a bad or missing signature is rejected and builds nothing', async () => {
  const s = await login(t.app);
  await createProject(t.app, s);
  const req = signedPush('wrong-secret', { ref: 'refs/heads/main', after: SHA, repository: { full_name: 'acme/shop' } });
  assert.equal((await t.app.inject(req)).statusCode, 401);
  delete (req.headers as any)['x-hub-signature-256'];
  assert.equal((await t.app.inject(req)).statusCode, 401);
  assert.equal((t.db.prepare('SELECT count(*) n FROM deployments').get() as any).n, 0);
});

test('push to main deploys production with 2 replicas over HTTPS', async () => {
  const s = await login(t.app);
  const p = await createProject(t.app, s);
  const res = await t.app.inject(signedPush(p.webhook.secret, { ref: 'refs/heads/main', after: SHA, repository: { full_name: 'Acme/Shop' } }));
  assert.equal(res.statusCode, 200, res.body);
  await t.pipeline.idle();

  const dep = t.db.prepare('SELECT * FROM deployments').get() as any;
  assert.equal(dep.status, 'ready', dep.error);
  assert.equal(dep.target, 'production');
  assert.equal(dep.image, `localhost:5000/lab/shop:${SHA}`);
  assert.equal(dep.url, 'https://shop.lab.example.com');

  // git fetches the exact pushed commit; buildctl pushes to the local registry with the env secret
  const fetch = t.commands.find(c => c.args.includes('fetch'))!;
  assert.deepEqual(fetch.args.slice(-2), ['https://github.com/acme/shop.git', SHA]);
  const build = t.commands.find(c => c.cmd === 'buildctl')!;
  assert.ok(build.args.includes('unix:///run/buildkit-cloudlab/buildkitd.sock'));
  assert.ok(build.args.includes(`type=image,name=localhost:5000/lab/shop:${SHA},push=true`));
  assert.ok(build.args.some(a => a.startsWith('id=env,src=')));

  const kinds = t.applied.map(o => `${o.kind}/${o.metadata.namespace ?? ''}/${o.metadata.name}`);
  assert.ok(kinds.includes('Namespace//lab-shop'));
  assert.ok(kinds.includes('ResourceQuota/lab-shop/quota'));
  assert.ok(kinds.includes('NetworkPolicy/lab-shop/isolate'));
  assert.ok(t.applied.every(o => o.kind === 'Namespace' || o.metadata.namespace === 'lab-shop'), 'writes stay inside lab-shop');

  const d = t.applied.find(o => o.kind === 'Deployment');
  assert.equal(d.spec.replicas, 2);
  assert.equal(d.spec.strategy.rollingUpdate.maxUnavailable, 0);
  const c = d.spec.template.spec.containers[0];
  assert.equal(c.containerPort ?? c.ports[0].containerPort, 8080); // vite → nginx
  assert.deepEqual(c.readinessProbe.httpGet, { path: '/', port: 8080 });
  assert.ok(c.resources.limits.cpu && c.resources.limits.memory);
  assert.equal(d.spec.template.spec.initContainers[0].name, 'wait-netpol', 'app starts only after the NetworkPolicy is live');
  assert.ok(c.lifecycle.preStop.sleep.seconds > 0, 'pods drain before shutdown');

  const ing = t.applied.find(o => o.kind === 'Ingress');
  assert.equal(ing.spec.ingressClassName, 'contour');
  assert.equal(ing.metadata.annotations['cert-manager.io/cluster-issuer'], 'letsencrypt-prod');
  assert.deepEqual(ing.spec.tls[0].hosts, ['shop.lab.example.com']);
});

test('push to another branch deploys a preview; deleting the branch removes it', async () => {
  const s = await login(t.app);
  const p = await createProject(t.app, s);
  await t.app.inject(signedPush(p.webhook.secret, { ref: 'refs/heads/feature/Login', after: SHA, repository: { full_name: 'acme/shop' } }));
  await t.pipeline.idle();
  const dep = t.db.prepare('SELECT * FROM deployments').get() as any;
  assert.equal(dep.target, 'preview');
  assert.equal(dep.url, 'https://shop--feature-login.lab.example.com');
  assert.equal(t.applied.find(o => o.kind === 'Deployment').metadata.name, 'pv-feature-login');
  assert.equal(t.applied.find(o => o.kind === 'Deployment').spec.replicas, 1);

  await t.app.inject(signedPush(p.webhook.secret, { ref: 'refs/heads/feature/Login', deleted: true, repository: { full_name: 'acme/shop' } }));
  assert.ok(t.deleted.includes('/apis/apps/v1/namespaces/lab-shop/deployments/pv-feature-login'));
  assert.ok(t.deleted.includes('/apis/networking.k8s.io/v1/namespaces/lab-shop/ingresses/pv-feature-login'));
});

test('a failed rollout marks the deployment failed and reverts production', async () => {
  const s = await login(t.app);
  const p = await createProject(t.app, s);
  await t.app.inject(signedPush(p.webhook.secret, { ref: 'refs/heads/main', after: SHA, repository: { full_name: 'acme/shop' } }));
  await t.pipeline.idle();

  t.state.ready = false; // the second commit never passes its readiness probe
  await t.app.inject(signedPush(p.webhook.secret, { ref: 'refs/heads/main', after: 'b'.repeat(40), repository: { full_name: 'acme/shop' } }));
  await t.pipeline.idle();
  const failed = t.db.prepare('SELECT status, error FROM deployments WHERE id = 2').get() as any;
  assert.equal(failed.status, 'failed');
  assert.match(failed.error, /Rollout did not become ready/);
  assert.equal((t.db.prepare('SELECT current_deployment_id c FROM projects').get() as any).c, 1);
  const last = t.applied.filter(o => o.kind === 'Deployment').at(-1);
  assert.equal(last.spec.template.spec.containers[0].image, `localhost:5000/lab/shop:${SHA}`, 'reverted to the good image');
});

test('rollback re-deploys an earlier image without rebuilding', async () => {
  const s = await login(t.app);
  const p = await createProject(t.app, s);
  const push = (sha: string) => t.app.inject(signedPush(p.webhook.secret, { ref: 'refs/heads/main', after: sha, repository: { full_name: 'acme/shop' } }));
  await push(SHA);
  await t.pipeline.idle();
  await push('b'.repeat(40));
  await t.pipeline.idle();
  const builds = t.commands.filter(c => c.cmd === 'buildctl').length;

  const res = await t.app.inject({ method: 'POST', url: '/api/deployments/1/rollback', headers: { cookie: s.cookie, 'x-csrf-token': s.csrf } });
  assert.equal(res.statusCode, 200, res.body);
  await t.pipeline.idle();
  assert.equal(t.commands.filter(c => c.cmd === 'buildctl').length, builds, 'no rebuild');
  const project = t.db.prepare('SELECT current_deployment_id FROM projects').get() as any;
  const live = t.db.prepare('SELECT * FROM deployments WHERE id = ?').get(project.current_deployment_id) as any;
  assert.equal(live.rollback_of, 1);
  assert.equal(live.image, `localhost:5000/lab/shop:${SHA}`);
  const lastDeployment = t.applied.filter(o => o.kind === 'Deployment').at(-1);
  assert.equal(lastDeployment.spec.template.spec.containers[0].image, `localhost:5000/lab/shop:${SHA}`);
});

test('custom domains under reserved suffixes or used by other workloads are refused', async () => {
  const s = await login(t.app);
  await createProject(t.app, s);
  const add = (domain: string) => t.app.inject({ method: 'POST', url: '/api/projects/shop/domains', headers: { cookie: s.cookie, 'x-csrf-token': s.csrf }, payload: { domain } });
  assert.equal((await add('api.convobox.in')).statusCode, 400);
  assert.equal((await add('x.lab.example.com')).statusCode, 400);
  assert.equal((await add('shop.example.org')).statusCode, 409);
  assert.equal((await add('www.myshop.com')).statusCode, 200);
});

test('build logs replay over SSE', async () => {
  const s = await login(t.app);
  const p = await createProject(t.app, s);
  await t.app.inject(signedPush(p.webhook.secret, { ref: 'refs/heads/main', after: SHA, repository: { full_name: 'acme/shop' } }));
  await t.pipeline.idle();
  const res = await t.app.inject({ url: '/api/deployments/1/logs', headers: { cookie: s.cookie } });
  assert.equal(res.headers['content-type'], 'text/event-stream');
  assert.match(res.body, /data: .*Ready: https:\/\/shop\.lab\.example\.com/);
  assert.match(res.body, /event: end/);
});
