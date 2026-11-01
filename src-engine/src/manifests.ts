import crypto from 'node:crypto';
import type { Config } from './config';

export const PROJECT_NAME = /^[a-z](?:[a-z0-9]|-(?!-)){0,22}[a-z0-9]$/; // no "--": reserved as the preview separator
export const RESERVED_NAMES = new Set(['console', 'www', 'api']);

export const nsName = (project: string) => `lab-${project}`;
const short = (s: string) => crypto.createHash('sha256').update(s).digest('hex').slice(0, 8);

export function branchSlug(branch: string) {
  const slug = branch.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  // DNS label is <=63 chars; "<project>--<slug>" with project <=24 leaves 37.
  return slug.length <= 28 && slug ? slug : `${slug.slice(0, 19).replace(/-+$/, '')}-${short(branch)}`;
}

/** Workload name + public host for a deployment target. */
export function targetOf(cfg: Config, project: string, target: 'production' | 'preview', branch: string) {
  if (target === 'production') return { name: 'web', host: `${project}.${cfg.labDomain}`, replicas: 2 };
  const slug = branchSlug(branch);
  return { name: `pv-${slug}`, host: `${project}--${slug}.${cfg.labDomain}`, replicas: 1 };
}

export const domainIngressName = (domain: string) => `dom-${short(domain)}`;

const labels = (project: string, extra: Record<string, string> = {}) => ({
  'app.kubernetes.io/managed-by': 'cloudlab', 'cloudlab/project': project, ...extra,
});

/** Namespace, tenant RBAC, quota and network isolation. Applied on every deploy (idempotent). */
export function projectBase(cfg: Config, project: string) {
  const namespace = nsName(project);
  const blocked = ['10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16', '100.64.0.0/10', '169.254.0.0/16', '127.0.0.0/8'];
  if (cfg.nodeIp) blocked.push(`${cfg.nodeIp}/32`); // host services (Postgres, Redis, ...) listen on the public IP too
  return [
    {
      apiVersion: 'v1', kind: 'Namespace',
      metadata: {
        name: namespace,
        labels: { ...labels(project), 'pod-security.kubernetes.io/enforce': 'baseline' },
      },
    },
    {
      apiVersion: 'rbac.authorization.k8s.io/v1', kind: 'RoleBinding',
      metadata: { name: 'cloudlab-engine', namespace, labels: labels(project) },
      roleRef: { apiGroup: 'rbac.authorization.k8s.io', kind: 'ClusterRole', name: 'cloudlab-tenant' },
      subjects: [{ kind: 'ServiceAccount', name: 'cloudlab-engine', namespace: 'cloudlab' }],
    },
    {
      apiVersion: 'v1', kind: 'ResourceQuota',
      metadata: { name: 'quota', namespace, labels: labels(project) },
      spec: {
        hard: {
          pods: '12', 'requests.cpu': '2', 'requests.memory': '3Gi',
          'limits.cpu': '4', 'limits.memory': '6Gi', services: '10', secrets: '30',
        },
      },
    },
    {
      apiVersion: 'networking.k8s.io/v1', kind: 'NetworkPolicy',
      metadata: { name: 'isolate', namespace, labels: labels(project) },
      spec: {
        podSelector: {},
        policyTypes: ['Ingress', 'Egress'],
        ingress: [{ from: [{ namespaceSelector: { matchLabels: { 'kubernetes.io/metadata.name': 'projectcontour' } } }] }],
        egress: [
          {
            to: [{
              namespaceSelector: { matchLabels: { 'kubernetes.io/metadata.name': 'kube-system' } },
              podSelector: { matchLabels: { 'k8s-app': 'kube-dns' } },
            }],
            ports: [{ protocol: 'UDP', port: 53 }, { protocol: 'TCP', port: 53 }],
          },
          { to: [{ ipBlock: { cidr: '0.0.0.0/0', except: blocked } }] },
        ],
      },
    },
  ];
}

export function envSecret(project: string, env: Record<string, string>) {
  return {
    apiVersion: 'v1', kind: 'Secret', type: 'Opaque',
    metadata: { name: 'env', namespace: nsName(project), labels: labels(project) },
    stringData: env,
  };
}

export const envHash = (env: Record<string, string>) =>
  crypto.createHash('sha256').update(JSON.stringify(Object.entries(env).sort())).digest('hex').slice(0, 16);

function ingress(cfg: Config, project: string, name: string, host: string, service: string) {
  return {
    apiVersion: 'networking.k8s.io/v1', kind: 'Ingress',
    metadata: {
      name, namespace: nsName(project), labels: labels(project),
      annotations: { 'cert-manager.io/cluster-issuer': cfg.clusterIssuer, 'ingress.kubernetes.io/force-ssl-redirect': 'true' },
    },
    spec: {
      ingressClassName: 'contour',
      tls: [{ hosts: [host], secretName: `${name}-tls` }],
      rules: [{
        host,
        http: { paths: [{ path: '/', pathType: 'Prefix', backend: { service: { name: service, port: { number: 80 } } } }] },
      }],
    },
  };
}

/** One Ingress per custom domain so an unpointed domain cannot break the main certificate. */
export const domainIngress = (cfg: Config, project: string, domain: string) =>
  ingress(cfg, project, domainIngressName(domain), domain, 'web');

export interface AppSpec {
  project: string;
  name: string;
  host: string;
  replicas: number;
  image: string;
  port: number;
  healthPath: string;
  envHash: string;
  deploymentId: number;
}

export function appManifests(cfg: Config, s: AppSpec) {
  const namespace = nsName(s.project);
  const l = labels(s.project, { app: s.name });
  return [
    {
      apiVersion: 'apps/v1', kind: 'Deployment',
      metadata: { name: s.name, namespace, labels: l },
      spec: {
        replicas: s.replicas,
        revisionHistoryLimit: 3,
        progressDeadlineSeconds: Math.ceil(cfg.rolloutTimeoutMs / 1000),
        selector: { matchLabels: { app: s.name } },
        strategy: { type: 'RollingUpdate', rollingUpdate: { maxUnavailable: 0, maxSurge: 1 } },
        template: {
          metadata: {
            labels: l,
            // Changing either forces a rollout, so env edits and rollbacks always restart pods.
            annotations: { 'cloudlab/env-hash': s.envHash, 'cloudlab/deployment': String(s.deploymentId) },
          },
          spec: {
            automountServiceAccountToken: false,
            enableServiceLinks: false,
            securityContext: { seccompProfile: { type: 'RuntimeDefault' } },
            // kube-router installs a new pod's firewall chain ~1s after the pod gets its IP (measured on the VPS);
            // hold the app back until the NetworkPolicy is live so it can't reach host services in that gap.
            initContainers: [{
              name: 'wait-netpol',
              image: 'busybox:1.37',
              command: ['sleep', '3'],
              resources: { requests: { cpu: '10m', memory: '8Mi' }, limits: { cpu: '50m', memory: '16Mi' } },
              securityContext: { allowPrivilegeEscalation: false, runAsUser: 65534, runAsNonRoot: true },
            }],
            containers: [{
              name: 'app',
              image: s.image,
              ports: [{ containerPort: s.port }],
              env: [{ name: 'PORT', value: String(s.port) }],
              envFrom: [{ secretRef: { name: 'env', optional: true } }],
              readinessProbe: { httpGet: { path: s.healthPath, port: s.port }, periodSeconds: 5, failureThreshold: 3 },
              livenessProbe: { tcpSocket: { port: s.port }, initialDelaySeconds: 30, periodSeconds: 20 },
              // Keep serving while kube-proxy/Envoy drop this pod from endpoints; without it rollouts drop ~2% of requests.
              lifecycle: { preStop: { sleep: { seconds: 5 } } },
              resources: { requests: { cpu: '50m', memory: '128Mi' }, limits: { cpu: '500m', memory: '512Mi' } },
              securityContext: { allowPrivilegeEscalation: false },
            }],
          },
        },
      },
    },
    {
      apiVersion: 'v1', kind: 'Service',
      metadata: { name: s.name, namespace, labels: l },
      spec: { selector: { app: s.name }, ports: [{ port: 80, targetPort: s.port }] },
    },
    ingress(cfg, s.project, s.name, s.host, s.name),
  ];
}
