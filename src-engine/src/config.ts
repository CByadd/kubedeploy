import path from 'node:path';

export type Config = ReturnType<typeof loadConfig>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env) {
  const dataDir = path.resolve(env.DATA_DIR ?? './data');
  return {
    host: env.HOST ?? '127.0.0.1',
    port: Number(env.PORT ?? 14000),
    dataDir,
    uiDir: env.UI_DIR ?? path.resolve(__dirname, '../../src-ui/dist'),
    masterKey: env.CLOUDLAB_MASTER_KEY ?? '',
    adminUser: env.ADMIN_USER ?? 'admin',
    adminPassword: env.ADMIN_PASSWORD ?? '',
    cookieSecure: env.COOKIE_SECURE !== 'false',
    // Projects get <name>.<labDomain>, previews <name>--<branch>.<labDomain>.
    labDomain: env.LAB_DOMAIN ?? 'lab.localhost',
    // Custom domains under these suffixes are refused, so a project can never claim a ConvoBox host.
    reservedDomains: (env.RESERVED_DOMAINS ?? 'convobox.in').split(',').map(s => s.trim()).filter(Boolean),
    registry: env.REGISTRY ?? 'localhost:5000',
    buildkitAddr: env.BUILDKIT_HOST ?? 'unix:///run/buildkit-cloudlab/buildkitd.sock',
    clusterIssuer: env.CLUSTER_ISSUER ?? 'letsencrypt-prod',
    nodeIp: env.NODE_IP ?? '',
    githubToken: env.GITHUB_TOKEN ?? '',
    rolloutTimeoutMs: Number(env.ROLLOUT_TIMEOUT_MS ?? 300_000),
    convoboxNamespace: env.CONVOBOX_NAMESPACE ?? 'convobox-prod',
    netdataUrl: env.NETDATA_URL ?? 'http://127.0.0.1:19999',
    version: env.CLOUDLAB_VERSION ?? 'dev',
  };
}
