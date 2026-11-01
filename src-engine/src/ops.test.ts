process.env.NODE_ENV = 'test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { buildApp } from './app';
import { loadConfig } from './config';
import { openDb } from './db';
import type { Kube } from './kube';

const NS = '/apis/apps/v1/namespaces/convobox-prod';
const deployment = (name: string, image: string) => ({
  metadata: { name, annotations: { 'meta.helm.sh/release-name': name } },
  spec: { replicas: 2, selector: { matchLabels: { app: name } }, template: { spec: { containers: [{ image }] } } },
  status: { readyReplicas: 2, updatedReplicas: 2, conditions: [{ type: 'Progressing', lastUpdateTime: '2026-11-01T02:44:57Z' }] },
});
const pod = (name: string, app: string, owner = app) => ({
  metadata: { name, labels: { app, 'pod-template-hash': 'h1' }, ownerReferences: [{ kind: 'ReplicaSet', name: `${owner}-h1` }] },
  status: { phase: 'Running', startTime: '2026-11-01T02:45:00Z', containerStatuses: [{ ready: true, restartCount: 1 }] },
});

async function setup() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cloudlab-ops-'));
  const cfg = loadConfig({
    DATA_DIR: dataDir, UI_DIR: path.join(dataDir, 'none'), CLOUDLAB_MASTER_KEY: crypto.randomBytes(32).toString('base64'),
    ADMIN_PASSWORD: 'correct horse battery', CLOUDLAB_VERSION: 'v9',
  });
  const patches: { path: string; body: any }[] = [];
  const streams: { path: string; signal: AbortSignal }[] = [];
  const kube: Kube = {
    async apply(o) { return o; },
    async del() {},
    async patch(p, body) { patches.push({ path: p, body }); return {}; },
    async text(p) { return `logs of ${p.split('/pods/')[1].split('/')[0]}`; },
    async stream(p, signal) {
      streams.push({ path: p, signal });
      const pod = p.split('/pods/')[1].split('/')[0];
      return (async function* () {
        // second line split across chunks, as the kubelet does
        yield new TextEncoder().encode(`2026-11-01T06:00:01Z hello from ${pod}\n2026-11-01T06:00:02Z sec`);
        yield new TextEncoder().encode('ond line\n');
        await new Promise(r => signal.addEventListener('abort', r)); // follow=true: stays open until the client leaves
      })();
    },
    async get(p) {
      if (p === `${NS}/deployments`) return { items: [deployment('cbserver', 'localhost:5000/cbserver:2.1.189-vps1'), deployment('cbclient', 'localhost:5000/cbclient:cb-2.1.131')] };
      if (p === '/api/v1/namespaces/convobox-prod/pods') return { items: [pod('cbserver-a', 'cbserver'), pod('cbserver-b', 'cbserver'), pod('cbclient-a', 'cbclient'), pod('worker-a', 'cbserver', 'cbserver-worker')] };
      if (p.includes('/ingresses')) return { items: [{ spec: { rules: [{ host: 'api.convobox.in', http: { paths: [{ backend: { service: { name: 'cbserver' } } }] } }] } }] };
      if (p.includes('metrics.k8s.io')) return { items: [{ metadata: { name: 'cbserver-a' }, containers: [{ usage: { cpu: '120004000n', memory: '307200Ki' } }] }] };
      return null;
    },
  };
  const series = (labels: string[], rows: number[][]) => ({ labels: ['time', ...labels], data: rows });
  const netdataCalls: string[] = [];
  const netdata = async (p: string) => {
    netdataCalls.push(p);
    if (p === '/api/v1/info') return { cores_total: '8' };
    const chart = new URL(`http://x${p}`).searchParams.get('chart');
    return ({
      'system.cpu': series(['user', 'system', 'iowait'], [[100, 10, 5, 1], [160, 20, 5, 0]]),
      'system.ram': series(['free', 'used', 'cached', 'buffers'], [[100, 1000, 4000, 26000, 1000]]),
      'system.load': series(['load1', 'load5', 'load15'], [[100, 0.5, 0.4, 0.3]]),
      'net.eth0': series(['received', 'sent'], [[100, 800, 200]]),
      'system.io': series(['in', 'out'], [[100, 50, 70]]),
      'disk_space./': series(['avail', 'used', 'reserved_for_root'], [[100, 299, 88, 19]]),
    } as any)[chart!];
  };
  fs.writeFileSync(path.join(dataDir, 'storage.json'), JSON.stringify({
    generatedAt: 1793500000, dirs: [{ path: '/var/lib/postgresql', bytes: 26e9 }, { path: '/srv/seaweed', bytes: 40e9 }],
  }));
  const { app } = buildApp({ cfg, db: openDb(':memory:'), kube, exec: async () => {}, netdata });
  const login = await app.inject({ method: 'POST', url: '/api/login', payload: { username: 'admin', password: 'correct horse battery' } });
  const c = login.cookies.find(x => x.name === 'cl_session')!;
  const headers = { cookie: `cl_session=${c.value}`, 'x-csrf-token': login.json().csrf };
  return { app, headers, patches, netdataCalls, streams };
}

test('ConvoBox workloads list pods, hosts, versions and usage', async () => {
  const { app, headers } = await setup();
  const res = await app.inject({ url: '/api/convobox', headers });
  assert.equal(res.statusCode, 200);
  const server = res.json().workloads.find((w: any) => w.name === 'cbserver');
  assert.equal(server.tag, '2.1.189-vps1');
  assert.equal(server.helmRelease, 'cbserver');
  assert.deepEqual(server.hosts, ['api.convobox.in']);
  assert.deepEqual(server.pods.map((p: any) => p.name), ['cbserver-a', 'cbserver-b']);
  assert.equal(server.pods[0].cpu, '120m');
  assert.equal(server.pods[0].memory, '300Mi');
  assert.equal((await app.inject({ url: '/api/convobox' })).statusCode, 401, 'requires login');
});

test('restart only patches the restartedAt annotation; scale uses the scale subresource', async () => {
  const { app, headers, patches } = await setup();
  assert.equal((await app.inject({ method: 'POST', url: '/api/convobox/cbserver/restart', headers })).statusCode, 200);
  assert.equal(patches[0].path, `${NS}/deployments/cbserver`);
  assert.deepEqual(Object.keys(patches[0].body.spec.template.metadata.annotations), ['kubectl.kubernetes.io/restartedAt']);
  assert.equal(patches[0].body.spec.template.spec, undefined, 'never touches the pod spec');

  assert.equal((await app.inject({ method: 'POST', url: '/api/convobox/cbclient/scale', headers, payload: { replicas: 3 } })).statusCode, 200);
  assert.deepEqual(patches[1], { path: `${NS}/deployments/cbclient/scale`, body: { spec: { replicas: 3 } } });

  assert.equal((await app.inject({ method: 'POST', url: '/api/convobox/cbclient/scale', headers, payload: { replicas: 50 } })).statusCode, 400);
  assert.equal((await app.inject({ method: 'POST', url: '/api/convobox/postgres/restart', headers })).statusCode, 404);
  assert.equal((await app.inject({ method: 'POST', url: '/api/convobox/cbserver/restart', headers: { cookie: headers.cookie } })).statusCode, 403, 'CSRF');
  assert.equal(patches.length, 2);
});

test('logs are only served for pods of that workload', async () => {
  const { app, headers } = await setup();
  assert.equal((await app.inject({ url: '/api/convobox/cbserver/logs?pod=cbserver-b', headers })).json().logs, 'logs of cbserver-b');
  assert.equal((await app.inject({ url: '/api/convobox/cbserver/logs?pod=cbclient-a', headers })).json().pod, null);
});

test('server metrics are shaped from Netdata', async () => {
  const { app, headers, netdataCalls } = await setup();
  const m = (await app.inject({ url: '/api/server/metrics?range=6h', headers })).json();
  assert.equal(m.cores, 8);
  assert.equal(m.ramTotalMiB, 32000);
  assert.deepEqual(m.cpu, [[100, 16], [160, 25]]);
  assert.deepEqual(m.ram, [[100, 4000]]);
  assert.deepEqual(m.net, [[100, 800, 200]]);
  assert.deepEqual(m.disk, { usedGiB: 88, availGiB: 299, reservedGiB: 19 });
  assert.ok(netdataCalls.some(c => c.includes('after=-21600')));
  assert.equal((await app.inject({ url: '/api/server/metrics?range=1y', headers })).statusCode, 400);
});

test('storage breakdown is labelled and sorted by size', async () => {
  const { app, headers } = await setup();
  const s = (await app.inject({ url: '/api/server/storage', headers })).json();
  assert.deepEqual(s.dirs.map((d: any) => d.label), ['SeaweedFS (S3 media)', 'PostgreSQL']);
  assert.equal((await app.inject({ url: '/api/health' })).json().version, 'v9');
});

test('live logs stream every pod of a workload over SSE and close upstream streams on disconnect', async () => {
  const { app, headers, streams } = await setup();
  const addr = await app.listen({ port: 0, host: '127.0.0.1' });
  const ac = new AbortController();
  try {
    const res = await fetch(`${addr}/api/convobox/cbserver/logs/stream`, { headers: { cookie: headers.cookie }, signal: ac.signal });
    assert.equal(res.headers.get('content-type'), 'text/event-stream');
    const reader = res.body!.getReader();
    let text = '';
    while ((text.match(/second line/g) ?? []).length < 2) text += new TextDecoder().decode((await reader.read()).value);
    assert.match(text, /event: pods\ndata: \["cbserver-a","cbserver-b"\]/);
    const events = text.split('\n').filter(l => l.startsWith('data: {')).map(l => JSON.parse(l.slice(6)));
    assert.deepEqual(events.filter(e => e.pod === 'cbserver-a').map(e => e.line), ['hello from cbserver-a', 'second line']);
    assert.equal(events[0].ts, '2026-11-01T06:00:01Z');
    assert.ok(streams.every(s => s.path.includes('follow=true') && s.path.includes('tailLines=200')));
    assert.ok(!streams.some(s => s.path.includes('worker')), 'only this workload');
  } finally {
    ac.abort();
  }
  await new Promise(r => setTimeout(r, 100));
  assert.ok(streams.length === 2 && streams.every(s => s.signal.aborted), 'kube log streams closed when the browser leaves');
  await app.close();
});

test('live logs require a session', async () => {
  const { app } = await setup();
  assert.equal((await app.inject({ url: '/api/convobox/cbserver/logs/stream' })).statusCode, 401);
});
