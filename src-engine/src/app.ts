import cookie from '@fastify/cookie';
import fastifyStatic from '@fastify/static';
import Fastify, { type FastifyReply } from 'fastify';
import fs from 'node:fs';
import path from 'node:path';
import { registerAuth } from './auth';
import type { Config } from './config';
import { makeCipher, randomToken, verifyGithubSignature } from './crypto';
import type { Db, Deployment, Project } from './db';
import { objectPath, type Kube } from './kube';
import { BuildLogs } from './logs';
import { domainIngress, domainIngressName, nsName, PROJECT_NAME, RESERVED_NAMES, targetOf } from './manifests';
import { Pipeline, type Exec } from './pipeline';
import { streamPodLogs } from './logstream';
import { cpuQty, memQty, netdataFetch, registerOps, type Netdata } from './ops';

declare module 'fastify' {
  interface FastifyRequest { rawBody?: Buffer }
}

const ENV_KEY = /^[A-Za-z_][A-Za-z0-9_]{0,127}$/;
const DOMAIN = /^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const REPO = /^[a-z0-9_.-]+\/[a-z0-9_.-]+$/;
const BRANCH = /^[\w./-]{1,200}$/;

export function buildApp(o: { cfg: Config; db: Db; kube: Kube; exec: Exec; sleep?: (ms: number) => Promise<void>; netdata?: Netdata }) {
  const { cfg, db, kube } = o;
  const cipher = makeCipher(cfg.masterKey);
  const logs = new BuildLogs(path.join(cfg.dataDir, 'logs'));
  const pipeline = new Pipeline({ ...o, logs, cipher });
  // Envoy is the single trusted hop, so the right-most X-Forwarded-For entry is the client.
  const app = Fastify({ logger: process.env.NODE_ENV !== 'test', trustProxy: (_addr: string, hop: number) => hop === 0, bodyLimit: 5 * 1024 * 1024 });

  // Keep the raw bytes: the GitHub signature is over the exact body.
  app.addContentTypeParser('application/json', { parseAs: 'buffer' }, (req, body: Buffer, done) => {
    req.rawBody = body;
    try { done(null, body.length ? JSON.parse(body.toString('utf8')) : {}); } catch (e: any) { e.statusCode = 400; done(e); }
  });
  app.register(cookie);
  app.addHook('onSend', async (_req, reply) => {
    reply.header('x-frame-options', 'DENY');
    reply.header('x-content-type-options', 'nosniff');
    reply.header('referrer-policy', 'same-origin');
    reply.header('content-security-policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'");
  });
  app.after(() => {
    registerAuth(app, db, cfg);
    registerOps(app, { cfg, kube, netdata: o.netdata ?? netdataFetch(cfg.netdataUrl) });
  });

  const getProject = (id: string) => db.prepare('SELECT * FROM projects WHERE id = ?').get(id) as unknown as Project | undefined;
  const getDeployment = (id: number) => db.prepare('SELECT * FROM deployments WHERE id = ?').get(id) as unknown as Deployment | undefined;
  const notFound = (reply: FastifyReply, what = 'Project') => reply.code(404).send({ error: `${what} not found` });
  const bad = (reply: FastifyReply, error: string) => reply.code(400).send({ error });

  function projectView(p: Project) {
    const current = p.current_deployment_id ? getDeployment(p.current_deployment_id) : undefined;
    const latest = db.prepare('SELECT * FROM deployments WHERE project_id = ? ORDER BY id DESC LIMIT 1').get(p.id) as unknown as Deployment | undefined;
    const domains = (db.prepare('SELECT domain FROM domains WHERE project_id = ? ORDER BY domain').all(p.id) as any[]).map(r => r.domain);
    return {
      id: p.id, repo: p.repo, prodBranch: p.prod_branch, port: p.port, healthPath: p.health_path,
      productionUrl: `https://${targetOf(cfg, p.id, 'production', p.prod_branch).host}`,
      current: current ?? null, latest: latest ?? null, domains, createdAt: p.created_at,
    };
  }

  app.get('/api/health', async () => ({ status: 'ok', version: cfg.version }));

  app.get('/api/projects', async () =>
    (db.prepare('SELECT * FROM projects ORDER BY created_at DESC').all() as unknown as Project[]).map(projectView));

  app.post('/api/projects', async (req, reply) => {
    const b = (req.body ?? {}) as any;
    const id = String(b.name ?? '').toLowerCase();
    const repo = String(b.repo ?? '').toLowerCase().replace(/^https:\/\/github\.com\//, '').replace(/(\.git)?\/?$/, '');
    const prodBranch = String(b.prodBranch || 'main');
    if (!PROJECT_NAME.test(id) || RESERVED_NAMES.has(id)) return bad(reply, 'Name must be 2-24 chars of a-z, 0-9 and single dashes');
    if (!REPO.test(repo)) return bad(reply, 'Repo must be owner/name or a github.com URL');
    if (!BRANCH.test(prodBranch)) return bad(reply, 'Invalid branch name');
    if (getProject(id)) return reply.code(409).send({ error: 'A project with that name exists' });
    const port = b.port ? Number(b.port) : null;
    if (port !== null && !(Number.isInteger(port) && port > 0 && port < 65536)) return bad(reply, 'Invalid port');
    db.prepare(`INSERT INTO projects (id, repo, prod_branch, port, health_path, webhook_secret_enc, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)`).run(id, repo, prodBranch, port, healthPath(b.healthPath), cipher.encrypt(randomToken()), Date.now());
    return projectView(getProject(id)!);
  });

  const healthPath = (v: unknown) => (typeof v === 'string' && /^\/[\w./-]*$/.test(v) ? v : '/');

  app.get('/api/projects/:id', async (req, reply) => {
    const p = getProject((req.params as any).id);
    if (!p) return notFound(reply);
    return {
      ...projectView(p),
      deployments: db.prepare('SELECT * FROM deployments WHERE project_id = ? ORDER BY id DESC LIMIT 50').all(p.id),
      env: (db.prepare('SELECT key FROM env_vars WHERE project_id = ? ORDER BY key').all(p.id) as any[]).map(r => r.key),
      webhook: { path: '/api/webhooks/github', secret: cipher.decrypt(p.webhook_secret_enc) },
    };
  });

  app.patch('/api/projects/:id', async (req, reply) => {
    const p = getProject((req.params as any).id);
    if (!p) return notFound(reply);
    const b = (req.body ?? {}) as any;
    const prodBranch = b.prodBranch === undefined ? p.prod_branch : String(b.prodBranch);
    const port = b.port === undefined ? p.port : b.port ? Number(b.port) : null;
    if (!BRANCH.test(prodBranch)) return bad(reply, 'Invalid branch name');
    if (port !== null && !(Number.isInteger(port) && port > 0 && port < 65536)) return bad(reply, 'Invalid port');
    db.prepare('UPDATE projects SET prod_branch = ?, port = ?, health_path = ? WHERE id = ?')
      .run(prodBranch, port, b.healthPath === undefined ? p.health_path : healthPath(b.healthPath), p.id);
    return projectView(getProject(p.id)!);
  });

  app.delete('/api/projects/:id', async (req, reply) => {
    const p = getProject((req.params as any).id);
    if (!p) return notFound(reply);
    await kube.del(objectPath('Namespace', nsName(p.id)));
    db.prepare('DELETE FROM projects WHERE id = ?').run(p.id);
    return { ok: true };
  });

  app.post('/api/projects/:id/deploy', async (req, reply) => {
    const p = getProject((req.params as any).id);
    if (!p) return notFound(reply);
    const branch = String((req.body as any)?.branch || p.prod_branch);
    if (!BRANCH.test(branch)) return bad(reply, 'Invalid branch name');
    return { deploymentId: pipeline.enqueue(p, branch) };
  });

  app.put('/api/projects/:id/env', async (req, reply) => {
    const p = getProject((req.params as any).id);
    if (!p) return notFound(reply);
    const { key, value } = (req.body ?? {}) as any;
    if (!ENV_KEY.test(String(key)) || key === 'PORT') return bad(reply, 'Invalid variable name (PORT is managed by Cloud Lab)');
    if (typeof value !== 'string' || value.length > 32_768) return bad(reply, 'Value must be a string up to 32 KB');
    db.prepare('INSERT INTO env_vars (project_id, key, value_enc) VALUES (?, ?, ?) ON CONFLICT (project_id, key) DO UPDATE SET value_enc = excluded.value_enc')
      .run(p.id, key, cipher.encrypt(value));
    return { ok: true };
  });

  app.delete('/api/projects/:id/env/:key', async (req, reply) => {
    const { id, key } = req.params as any;
    if (!getProject(id)) return notFound(reply);
    db.prepare('DELETE FROM env_vars WHERE project_id = ? AND key = ?').run(id, key);
    return { ok: true };
  });

  app.post('/api/projects/:id/domains', async (req, reply) => {
    const p = getProject((req.params as any).id);
    if (!p) return notFound(reply);
    const domain = String((req.body as any)?.domain ?? '').toLowerCase().trim();
    if (!DOMAIN.test(domain)) return bad(reply, 'Invalid domain');
    const under = (d: string) => domain === d || domain.endsWith(`.${d}`);
    if (under(cfg.labDomain) || cfg.reservedDomains.some(under)) return bad(reply, `${domain} is reserved`);
    if (db.prepare('SELECT 1 FROM domains WHERE domain = ?').get(domain)) return reply.code(409).send({ error: 'Domain already in use' });
    const all = await kube.get('/apis/networking.k8s.io/v1/ingresses');
    const taken = (all?.items ?? []).some((i: any) =>
      i.metadata.namespace !== nsName(p.id) && (i.spec?.rules ?? []).some((r: any) => r.host === domain));
    if (taken) return reply.code(409).send({ error: 'Domain is already routed by another workload on this server' });
    db.prepare('INSERT INTO domains (domain, project_id) VALUES (?, ?)').run(domain, p.id);
    if (p.current_deployment_id) await kube.apply(domainIngress(cfg, p.id, domain));
    return { ok: true };
  });

  app.delete('/api/projects/:id/domains/:domain', async (req, reply) => {
    const { id, domain } = req.params as any;
    if (!db.prepare('SELECT 1 FROM domains WHERE domain = ? AND project_id = ?').get(domain, id)) return notFound(reply, 'Domain');
    const name = domainIngressName(domain);
    await kube.del(objectPath('Ingress', name, nsName(id)));
    await kube.del(objectPath('Secret', `${name}-tls`, nsName(id)));
    db.prepare('DELETE FROM domains WHERE domain = ?').run(domain);
    return { ok: true };
  });

  app.post('/api/deployments/:id/rollback', async (req, reply) => {
    const d = getDeployment(Number((req.params as any).id));
    if (!d) return notFound(reply, 'Deployment');
    const p = getProject(d.project_id)!;
    if (d.target !== 'production' || d.status !== 'ready' || !d.image) return bad(reply, 'Only successful production deployments can be rolled back to');
    if (p.current_deployment_id === d.id) return bad(reply, 'That deployment is already live');
    return { deploymentId: pipeline.rollback(d) };
  });

  // Server-sent events: replay the log file, then stream live lines until the deployment finishes.
  app.get('/api/deployments/:id/logs', async (req, reply) => {
    const id = Number((req.params as any).id);
    const d = getDeployment(id);
    if (!d) return notFound(reply, 'Deployment');
    reply.hijack();
    const res = reply.raw;
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', 'x-accel-buffering': 'no' });
    const send = (chunk: string) => chunk.split('\n').filter(Boolean).forEach(l => res.write(`data: ${l}\n\n`));
    const done = () => { res.write('event: end\ndata: \n\n'); res.end(); };
    const onLine = (l: string) => send(l);
    const cleanup = () => { logs.off(`line:${id}`, onLine); logs.off(`end:${id}`, onEnd); };
    const onEnd = () => { cleanup(); done(); };
    send(logs.read(id));
    if (d.status === 'ready' || d.status === 'failed') return done();
    logs.on(`line:${id}`, onLine);
    logs.once(`end:${id}`, onEnd);
    res.on('close', cleanup);
  });

  app.get('/api/projects/:id/runtime-logs', async (req, reply) => {
    const p = getProject((req.params as any).id);
    if (!p) return notFound(reply);
    const branch = String((req.query as any).branch ?? '');
    const name = branch ? targetOf(cfg, p.id, 'preview', branch).name : 'web';
    const ns = nsName(p.id);
    const pods = await kube.get(`/api/v1/namespaces/${ns}/pods?labelSelector=app%3D${name}`);
    const pod = pods?.items?.[0]?.metadata?.name;
    if (!pod) return { pod: null, logs: '' };
    return { pod, logs: await kube.text(`/api/v1/namespaces/${ns}/pods/${pod}/log?tailLines=300&timestamps=true`).catch(e => e.message) };
  });

  app.get('/api/projects/:id/logs/stream', async (req, reply) => {
    const p = getProject((req.params as any).id);
    if (!p) return notFound(reply);
    const branch = String((req.query as any).branch ?? '');
    const name = branch ? targetOf(cfg, p.id, 'preview', branch).name : 'web';
    const namespace = nsName(p.id);
    await streamPodLogs(req, reply, {
      kube, namespace,
      listPods: async () => ((await kube.get(`/api/v1/namespaces/${namespace}/pods?labelSelector=app%3D${name}`))?.items ?? [])
        .map((i: any) => i.metadata.name),
    });
  });

  app.get('/api/projects/:id/metrics', async (req, reply) => {
    const p = getProject((req.params as any).id);
    if (!p) return notFound(reply);
    const m = await kube.get(`/apis/metrics.k8s.io/v1beta1/namespaces/${nsName(p.id)}/pods`).catch(() => null);
    return (m?.items ?? []).map((i: any) => ({
      pod: i.metadata.name, app: i.metadata.labels?.app,
      cpu: cpuQty(i.containers?.[0]?.usage?.cpu), memory: memQty(i.containers?.[0]?.usage?.memory),
    }));
  });

  app.post('/api/webhooks/github', async (req, reply) => {
    const body = (req.body ?? {}) as any;
    const repo = String(body.repository?.full_name ?? '').toLowerCase();
    const sig = req.headers['x-hub-signature-256'] as string | undefined;
    // Unverified JSON is only used to pick candidate projects; nothing acts on it before the HMAC matches.
    const projects = (db.prepare('SELECT * FROM projects WHERE repo = ?').all(repo) as unknown as Project[])
      .filter(p => verifyGithubSignature(cipher.decrypt(p.webhook_secret_enc), req.rawBody ?? Buffer.alloc(0), sig));
    if (!projects.length) return reply.code(401).send({ error: 'Invalid signature' });

    const event = req.headers['x-github-event'];
    if (event === 'ping') return { ok: true };
    if (event !== 'push' || !String(body.ref).startsWith('refs/heads/')) return reply.code(202).send({ ignored: true });
    const branch = String(body.ref).slice('refs/heads/'.length);
    if (!BRANCH.test(branch)) return bad(reply, 'Unsupported branch name');

    const result = [];
    for (const p of projects) {
      if (body.deleted) {
        if (branch !== p.prod_branch) await pipeline.removePreview(p, branch);
        result.push({ project: p.id, removedPreview: branch });
      } else {
        const sha = /^[0-9a-f]{40}$/.test(body.after) ? body.after : undefined;
        result.push({ project: p.id, deploymentId: pipeline.enqueue(p, branch, sha) });
      }
    }
    return { ok: true, result };
  });

  if (fs.existsSync(cfg.uiDir)) {
    app.register(fastifyStatic, { root: cfg.uiDir });
    app.setNotFoundHandler((req, reply) =>
      req.method === 'GET' && !req.url.startsWith('/api/') ? reply.sendFile('index.html') : reply.code(404).send({ error: 'Not found' }));
  }

  return { app, pipeline };
}

/** After a restart nothing is running, so in-flight deployments can never finish. */
export function failInterrupted(db: Db) {
  db.prepare(`UPDATE deployments SET status = 'failed', error = 'Interrupted by engine restart', finished_at = ?
    WHERE status IN ('queued', 'building', 'deploying')`).run(Date.now());
}
