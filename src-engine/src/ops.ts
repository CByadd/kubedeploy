import type { FastifyInstance } from 'fastify';
import fs from 'node:fs';
import path from 'node:path';
import type { Config } from './config';
import type { Kube } from './kube';
import { streamPodLogs } from './logstream';

export type Netdata = (apiPath: string) => Promise<any>;

export const netdataFetch = (base: string): Netdata => async apiPath => {
  const res = await fetch(base + apiPath);
  if (!res.ok) throw new Error(`netdata ${res.status}`);
  return res.json();
};

const NAME = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;
const RANGES: Record<string, number> = { '1h': 3600, '6h': 6 * 3600, '24h': 86400, '7d': 7 * 86400 };

// Labels for the storage breakdown written by deploy/storage/cloudlab-storage-scan.
export const STORAGE_LABELS: Record<string, string> = {
  '/srv/seaweed': 'SeaweedFS (S3 media)',
  '/var/lib/postgresql': 'PostgreSQL',
  '/srv/backup': 'Backups (pgBackRest)',
  '/var/lib/rancher/k3s/agent/containerd': 'Container images & layers',
  '/var/lib/buildkit': 'ConvoBox build cache',
  '/var/lib/buildkit-cloudlab': 'Cloud Lab build cache',
  '/srv/registry': 'Image registry',
  '/var/log': 'Logs',
  '/srv/restore': 'Restore staging',
  '/srv/build': 'Build sources',
  '/srv/cloudlab': 'Cloud Lab data',
};

const UNITS: Record<string, number> = { n: 1e-9, u: 1e-6, m: 1e-3, '': 1, k: 1e3, K: 1e3, M: 1e6, G: 1e9, Ki: 1024, Mi: 1024 ** 2, Gi: 1024 ** 3 };
const parseQty = (q?: string) => {
  const m = q?.match(/^([\d.]+)([a-zA-Z]*)$/);
  return m && m[2] in UNITS ? Number(m[1]) * UNITS[m[2]] : null;
};
/** metrics-server reports e.g. "509093n" / "301280Ki"; show "1m"-style millicores and MiB. */
export const cpuQty = (q?: string) => { const v = parseQty(q); return v === null ? null : `${Math.round(v * 1000)}m`; };
export const memQty = (q?: string) => { const v = parseQty(q); return v === null ? null : `${Math.round(v / 1024 ** 2)}Mi`; };
const matches = (labels: Record<string, string> = {}, sel: Record<string, string> = {}) =>
  Object.entries(sel).every(([k, v]) => labels[k] === v);

/** ConvoBox (convobox-prod) monitoring + restart/scale, and VPS metrics/storage from Netdata. */
export function registerOps(app: FastifyInstance, o: { cfg: Config; kube: Kube; netdata: Netdata }) {
  const { cfg, kube, netdata } = o;
  const ns = cfg.convoboxNamespace;

  async function workloads() {
    const [deps, pods, ings, metrics] = await Promise.all([
      kube.get(`/apis/apps/v1/namespaces/${ns}/deployments`),
      kube.get(`/api/v1/namespaces/${ns}/pods`),
      kube.get(`/apis/networking.k8s.io/v1/namespaces/${ns}/ingresses`),
      kube.get(`/apis/metrics.k8s.io/v1beta1/namespaces/${ns}/pods`).catch(() => null),
    ]);
    const usage = new Map<string, any>((metrics?.items ?? []).map((m: any) => [m.metadata.name, m.containers?.[0]?.usage ?? {}]));
    return (deps?.items ?? []).map((d: any) => {
      const image: string = d.spec.template.spec.containers[0]?.image ?? '';
      const hosts = (ings?.items ?? []).flatMap((i: any) => (i.spec?.rules ?? [])
        .filter((r: any) => (r.http?.paths ?? []).some((p: any) => p.backend?.service?.name === d.metadata.name))
        .map((r: any) => r.host));
      const progressing = (d.status?.conditions ?? []).find((c: any) => c.type === 'Progressing');
      return {
        name: d.metadata.name,
        replicas: d.spec.replicas ?? 0,
        ready: d.status?.readyReplicas ?? 0,
        updated: d.status?.updatedReplicas ?? 0,
        image,
        tag: image.includes(':') ? image.slice(image.lastIndexOf(':') + 1) : 'latest',
        helmRelease: d.metadata.annotations?.['meta.helm.sh/release-name'] ?? null,
        updatedAt: progressing?.lastUpdateTime ?? d.metadata.creationTimestamp,
        hosts: [...new Set(hosts)],
        // Owner ReplicaSet is "<deployment>-<pod-template-hash>"; a label selector alone also catches e.g. cbserver-worker pods.
        pods: (pods?.items ?? []).filter((p: any) => matches(p.metadata.labels, d.spec.selector?.matchLabels)
          && (p.metadata.ownerReferences ?? []).some((o: any) => o.kind === 'ReplicaSet' && o.name === `${d.metadata.name}-${p.metadata.labels?.['pod-template-hash']}`)).map((p: any) => ({
          name: p.metadata.name,
          phase: p.status?.phase,
          ready: (p.status?.containerStatuses ?? []).every((c: any) => c.ready),
          restarts: (p.status?.containerStatuses ?? []).reduce((n: number, c: any) => n + (c.restartCount ?? 0), 0),
          startedAt: p.status?.startTime ?? null,
          cpu: cpuQty(usage.get(p.metadata.name)?.cpu),
          memory: memQty(usage.get(p.metadata.name)?.memory),
        })),
      };
    });
  }

  async function findWorkload(name: string) {
    if (!NAME.test(name)) return undefined;
    return (await workloads()).find((w: any) => w.name === name);
  }

  app.get('/api/convobox', async () => ({ namespace: ns, workloads: await workloads() }));

  app.post('/api/convobox/:name/restart', async (req, reply) => {
    const w = await findWorkload((req.params as any).name);
    if (!w) return reply.code(404).send({ error: 'Workload not found' });
    // Same as `kubectl rollout restart`; the admission policy allows nothing else on convobox-prod deployments.
    await kube.patch(`/apis/apps/v1/namespaces/${ns}/deployments/${w.name}`, {
      spec: { template: { metadata: { annotations: { 'kubectl.kubernetes.io/restartedAt': new Date().toISOString() } } } },
    });
    req.log.info({ audit: 'convobox.restart', workload: w.name, user: req.session?.username });
    return { ok: true };
  });

  app.post('/api/convobox/:name/scale', async (req, reply) => {
    const replicas = Number((req.body as any)?.replicas);
    if (!Number.isInteger(replicas) || replicas < 0 || replicas > 6) return reply.code(400).send({ error: 'Replicas must be 0-6' });
    const w = await findWorkload((req.params as any).name);
    if (!w) return reply.code(404).send({ error: 'Workload not found' });
    await kube.patch(`/apis/apps/v1/namespaces/${ns}/deployments/${w.name}/scale`, { spec: { replicas } });
    req.log.info({ audit: 'convobox.scale', workload: w.name, replicas, user: req.session?.username });
    return { ok: true };
  });

  app.get('/api/convobox/:name/logs', async (req, reply) => {
    const w = await findWorkload((req.params as any).name);
    if (!w) return reply.code(404).send({ error: 'Workload not found' });
    const pod = String((req.query as any).pod || w.pods[0]?.name || '');
    if (!w.pods.some((p: any) => p.name === pod)) return { pod: null, logs: '' };
    const logs = await kube.text(`/api/v1/namespaces/${ns}/pods/${pod}/log?tailLines=300&timestamps=true`).catch(e => e.message);
    return { pod, logs };
  });

  // Live tail of all pods of a workload (or ?pod=one), as server-sent events.
  app.get('/api/convobox/:name/logs/stream', async (req, reply) => {
    const w = await findWorkload((req.params as any).name);
    if (!w) return reply.code(404).send({ error: 'Workload not found' });
    const only = (req.query as any).pod ? String((req.query as any).pod) : undefined;
    await streamPodLogs(req, reply, {
      kube, namespace: ns, only,
      listPods: async () => ((await findWorkload(w.name))?.pods ?? []).map((p: any) => p.name),
    });
  });

  app.get('/api/server/metrics', async (req, reply) => {
    const range = String((req.query as any).range ?? '1h');
    const after = RANGES[range];
    if (!after) return reply.code(400).send({ error: 'range must be one of 1h, 6h, 24h, 7d' });
    const q = (chart: string) =>
      netdata(`/api/v1/data?chart=${chart}&after=-${after}&points=150&group=average&format=json&options=abs|seconds|flip`);
    const [info, cpu, ram, load, net, io, disk] = await Promise.all([
      netdata('/api/v1/info').catch(() => ({})),
      q('system.cpu'), q('system.ram'), q('system.load'), q('net.eth0'), q('system.io'), q('disk_space./'),
    ]);
    const col = (r: any, name: string) => r.labels.indexOf(name);
    const pick = (r: any, f: (row: number[]) => number[]) => (r?.data ?? []).map((row: number[]) => [row[0], ...f(row)]);
    const sum = (row: number[]) => row.slice(1).reduce((a, b) => a + (b ?? 0), 0);
    const last = disk?.data?.at(-1) ?? [];
    return {
      range,
      cores: Number(info.cores_total) || null,
      ramTotalMiB: ram?.data?.length ? sum(ram.data.at(-1)) : null,
      cpu: pick(cpu, r => [sum(r)]),
      ram: pick(ram, r => [r[col(ram, 'used')]]),
      load: pick(load, r => [r[col(load, 'load1')]]),
      net: pick(net, r => [r[col(net, 'received')], r[col(net, 'sent')]]),
      io: pick(io, r => [r[col(io, 'in')], r[col(io, 'out')]]),
      disk: { usedGiB: last[col(disk, 'used')] ?? null, availGiB: last[col(disk, 'avail')] ?? null, reservedGiB: last[col(disk, 'reserved_for_root')] ?? 0 },
    };
  });

  app.get('/api/server/storage', async () => {
    let scan: { generatedAt: number; dirs: { path: string; bytes: number }[] } | null = null;
    try { scan = JSON.parse(fs.readFileSync(path.join(cfg.dataDir, 'storage.json'), 'utf8')); } catch { /* scan not run yet */ }
    return {
      generatedAt: scan?.generatedAt ?? null,
      dirs: (scan?.dirs ?? []).map(d => ({ ...d, label: STORAGE_LABELS[d.path] ?? d.path })).sort((a, b) => b.bytes - a.bytes),
    };
  });
}
