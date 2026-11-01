// Same-origin API client: session lives in HttpOnly cookie, mutations carry CSRF token.
let csrf = '';
export const setCsrf = (t: string) => { csrf = t; };
export const getCsrf = () => csrf;

export class AuthError extends Error {}

export async function api<T = unknown>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method: opts.method ?? 'GET',
    credentials: 'same-origin',
    headers: {
      ...(opts.body !== undefined ? { 'content-type': 'application/json' } : {}),
      ...(csrf ? { 'x-csrf-token': csrf } : {}),
    },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && path !== '/login') throw new AuthError('Not signed in');
  if (!res.ok) throw new Error(data.error ?? res.statusText);
  return data as T;
}

export interface Deployment {
  id: number;
  project_id: string;
  target: 'production' | 'preview';
  branch: string;
  sha: string | null;
  image: string | null;
  status: 'queued' | 'building' | 'deploying' | 'ready' | 'failed';
  url: string | null;
  error: string | null;
  rollback_of: number | null;
  created_at: number;
  finished_at: number | null;
}

export interface Project {
  id: string;
  repo: string;
  prodBranch: string;
  port: number | null;
  healthPath: string;
  productionUrl: string;
  current: Deployment | null;
  latest: Deployment | null;
  domains: string[];
  createdAt: number;
}

export interface ProjectDetail extends Project {
  deployments: Deployment[];
  env: string[];
  webhook: { path: string; secret: string };
}

export interface PodInfo {
  name: string;
  phase: string;
  ready: boolean;
  restarts: number;
  startedAt: string | null;
  cpu: string | null;
  memory: string | null;
}

export interface Workload {
  name: string;
  replicas: number;
  ready: number;
  updated: number;
  image: string;
  tag: string;
  helmRelease: string | null;
  updatedAt: string;
  hosts: string[];
  pods: PodInfo[];
}

export interface WorkloadsResponse {
  namespace: string;
  workloads: Workload[];
}

export interface ServerMetrics {
  range: '1h' | '6h' | '24h' | '7d';
  cores: number | null;
  ramTotalMiB: number | null;
  cpu: [number, number][]; // [timestamp, sum(cpu%)]
  ram: [number, number][]; // [timestamp, usedMiB]
  load: [number, number][]; // [timestamp, load1]
  net: [number, number, number][]; // [timestamp, received, sent]
  io: [number, number, number][]; // [timestamp, in, out]
  disk: {
    usedGiB: number | null;
    availGiB: number | null;
    reservedGiB: number;
  };
}

export interface StorageDir {
  path: string;
  bytes: number;
  label: string;
}

export interface StorageResponse {
  generatedAt: number | null;
  dirs: StorageDir[];
}

export interface HealthResponse {
  status: string;
  version: string;
}
