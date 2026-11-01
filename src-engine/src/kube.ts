import fs from 'node:fs';

// Minimal Kubernetes REST client: server-side apply, get, delete, list. In-cluster TLS trust comes
// from NODE_EXTRA_CA_CERTS pointing at the service-account CA (set in deploy/cloudlab.yaml).
export interface Kube {
  apply(obj: any): Promise<any>;
  get(path: string): Promise<any | null>;
  /** JSON merge patch. */
  patch(path: string, body: any): Promise<any>;
  del(path: string): Promise<void>;
  text(path: string): Promise<string>;
  /** Streaming GET (e.g. pod logs with follow=true); abort via the signal. */
  stream(path: string, signal: AbortSignal): Promise<AsyncIterable<Uint8Array>>;
}

const KINDS: Record<string, [prefix: string, plural: string, namespaced: boolean]> = {
  Namespace: ['/api/v1', 'namespaces', false],
  Secret: ['/api/v1', 'secrets', true],
  Service: ['/api/v1', 'services', true],
  ResourceQuota: ['/api/v1', 'resourcequotas', true],
  Deployment: ['/apis/apps/v1', 'deployments', true],
  Ingress: ['/apis/networking.k8s.io/v1', 'ingresses', true],
  NetworkPolicy: ['/apis/networking.k8s.io/v1', 'networkpolicies', true],
  RoleBinding: ['/apis/rbac.authorization.k8s.io/v1', 'rolebindings', true],
};

export function objectPath(kind: string, name: string, namespace?: string) {
  const k = KINDS[kind];
  if (!k) throw new Error(`unsupported kind ${kind}`);
  const [prefix, plural, namespaced] = k;
  return namespaced ? `${prefix}/namespaces/${namespace}/${plural}/${name}` : `${prefix}/${plural}/${name}`;
}

export function kubeClient(env: NodeJS.ProcessEnv = process.env): Kube {
  const saDir = '/var/run/secrets/kubernetes.io/serviceaccount';
  const server = env.KUBE_API ?? `https://${env.KUBERNETES_SERVICE_HOST}:${env.KUBERNETES_SERVICE_PORT}`;
  // Re-read per request: projected service-account tokens rotate.
  const token = () => env.KUBE_TOKEN ?? fs.readFileSync(`${saDir}/token`, 'utf8').trim();

  async function call(method: string, path: string, body?: string, contentType?: string, signal?: AbortSignal) {
    const res = await fetch(server + path, {
      method,
      headers: { authorization: `Bearer ${token()}`, ...(contentType ? { 'content-type': contentType } : {}) },
      body,
      signal,
    });
    return res;
  }
  async function fail(res: Response, what: string): Promise<never> {
    const data: any = await res.json().catch(() => ({}));
    throw new Error(`kube ${what}: ${res.status} ${data.message ?? res.statusText}`);
  }

  return {
    async apply(obj) {
      const path = objectPath(obj.kind, obj.metadata.name, obj.metadata.namespace);
      const res = await call('PATCH', `${path}?fieldManager=cloudlab&force=true`, JSON.stringify(obj), 'application/apply-patch+yaml');
      if (!res.ok) await fail(res, `apply ${obj.kind}/${obj.metadata.name}`);
      return res.json();
    },
    async get(path) {
      const res = await call('GET', path);
      if (res.status === 404) return null;
      if (!res.ok) await fail(res, `get ${path}`);
      return res.json();
    },
    async patch(path, body) {
      const res = await call('PATCH', path, JSON.stringify(body), 'application/merge-patch+json');
      if (!res.ok) await fail(res, `patch ${path}`);
      return res.json();
    },
    async del(path) {
      const res = await call('DELETE', path);
      if (!res.ok && res.status !== 404) await fail(res, `delete ${path}`);
    },
    async text(path) {
      const res = await call('GET', path);
      if (!res.ok) await fail(res, `get ${path}`);
      return res.text();
    },
    async stream(path, signal) {
      const res = await call('GET', path, undefined, undefined, signal);
      if (!res.ok || !res.body) await fail(res, `stream ${path}`);
      return res.body as unknown as AsyncIterable<Uint8Array>;
    },
  };
}
