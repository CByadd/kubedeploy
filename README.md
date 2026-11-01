# Cloud Lab

A self-hosted, Vercel-style deploy platform for the Hostinger VPS. Connect a GitHub repo: every push
builds an image with BuildKit, pushes it to the local registry and rolls it out on k3s. The production
branch goes to `https://<project>.lab.convobox.in`, and every other branch gets
`https://<project>--<branch>.lab.convobox.in`.

```
GitHub push ──HMAC-signed webhook──▶ engine (ns cloudlab) ──buildctl──▶ buildkitd (host) ──push──▶ localhost:5000/lab/<p>:<sha>
                                        │
                                        └─ server-side apply ─▶ ns lab-<p>: Deployment · Service · Ingress (contour + cert-manager)
                                                                           ResourceQuota · NetworkPolicy · Secret "env"
```

- **engine** (`src-engine`): Fastify + SQLite (`node:sqlite`), one admin account, HttpOnly/Secure/SameSite=Strict
  session cookie, CSRF token on every mutation, login rate limit, AES-256-GCM encrypted env vars and webhook secrets.
- **dashboard** (`src-ui`): React/Vite, served by the engine itself (same origin, no CORS).

## What a project gets

| | |
|---|---|
| Namespace | `lab-<project>` with Pod Security `baseline` |
| Workloads | production `web` (2 replicas), previews `pv-<branch>` (1 replica); `RollingUpdate` with `maxUnavailable: 0`, HTTP readiness probe on the health path, CPU/memory limits |
| Quota | 12 pods, 2 CPU / 3 Gi requested, 4 CPU / 6 Gi limits |
| Network | ingress only from Envoy (`projectcontour`); egress to DNS and the public internet only. Private ranges and the node IP are blocked, so apps cannot reach Postgres, Redis, SeaweedFS or ConvoBox |
| TLS | per-host Let's Encrypt cert via `letsencrypt-prod`, with HTTP redirected to HTTPS |

**Builds.** A repo `Dockerfile` is used as is. Without one, the engine generates a Dockerfile:
Next.js or a Node app with a `start` script → `node:24-alpine` running as a non-root user on port 3000.
A `build` script that outputs `dist/`, `build/` or `out/` (Vite etc.) → `nginx-unprivileged` on port 8080 with SPA fallback.
A plain `index.html` → nginx. Env vars are passed to the build as the BuildKit secret `env`
(a sourceable `KEY='value'` file), so `VITE_*`/`NEXT_PUBLIC_*` work. Your own Dockerfile can use it with
`RUN --mount=type=secret,id=env sh -c '. /run/secrets/env; npm run build'`. At runtime the same vars come from the Secret `env`.

**Rollback** re-deploys an earlier production image without rebuilding, using the current env vars.
If a production rollout fails (readiness never passes within 5 min), it is marked failed and production
is pointed back at the last good image. The old pods keep serving throughout.

## Safety rails for the shared VPS

- The engine's ServiceAccount can only *write* in `lab-*` namespaces. This is enforced by the
  `ValidatingAdmissionPolicy` `cloudlab-lab-namespaces-only`, not just by engine code. In each project namespace
  it gets a RoleBinding to `cloudlab-tenant`. Outside them it can only list Ingresses.
- Custom domains under `convobox.in`, or already routed by any other Ingress on the cluster, are refused.
- Builds run one at a time on Cloud Lab's **own** buildkitd (`buildkit-cloudlab.service`, socket
  `/run/buildkit-cloudlab/buildkitd.sock`, capped at 4 CPUs / 8 GB). ConvoBox's `buildkit.service` runs `RUN` steps
  on the host network, but this one runs them on bridge `cloudlab-bk0` (10.88.0.0/16). `cloudlab-build-fw`
  drops anything from that bridge to the host or to private ranges, so a repo's Dockerfile or npm install scripts
  can't reach Postgres, Redis, S3 or the kube API during a build. The internet and DNS still work. Files are in `deploy/builder/`.
- Running apps are held back 3 s by a `wait-netpol` init container, because kube-router applies a new pod's
  NetworkPolicy about 1 s after it starts. Pods sleep 5 s in `preStop` so rollouts don't drop requests.
- State lives in `/srv/cloudlab` (SQLite, build logs). It never touches the ConvoBox Postgres/Redis.

## Setup (VPS)

1. DNS at GoDaddy (`convobox.in` → DNS → Add record):
   **Type `A`, Name `*.lab`, Value `201.18.206.78`, TTL 600.**
   This one record covers `console.lab.convobox.in`, every project and every preview.
2. From this folder on your PC (Git Bash), the first time with `--builder` to also install the isolated buildkitd:
   ```bash
   bash deploy/update.sh --builder
   ```
3. The admin password is in `/root/cloudlab-admin-password` (root-only). Sign in at
   `https://console.lab.convobox.in` and change it under Settings.
4. Private repos: add a fine-grained GitHub token with read-only *Contents* access:
   `kubectl -n cloudlab patch secret cloudlab-secrets -p '{"stringData":{"GITHUB_TOKEN":"…"}}'`,
   then `kubectl -n cloudlab rollout restart deploy/cloudlab-engine`.

## Using it

1. **New project**: name (becomes the subdomain), `owner/repo`, production branch.
2. **Git tab**: add the shown webhook in GitHub (payload URL, `application/json`, the secret, push events).
3. Push. Watch the build log live, open the URL when it's `ready`.
4. **Environment** and **Domains** tabs: changes apply on the next deploy. Domains need an `A` record to `201.18.206.78` first.
5. Deleting a branch on GitHub deletes its preview.

## ConvoBox, server and storage

- **Workloads** shows the ConvoBox deployments in `convobox-prod` (cbserver, cbserver-worker, cbclient, cbadmin,
  omnibroker, the `-test` copies). For each: ready replicas, image tag, Helm release, hosts, pods with restarts
  and live CPU/RAM, and pod logs. **Restart** does a zero-downtime `rollout restart`. **Scale** sets 0-6 replicas.
  That's all it can do. The Role `cloudlab-convobox-operator` has no access to secrets or configmaps, and the
  admission policy rejects any change to images, env or pod spec. Deploying new ConvoBox versions stays with Helm.
  A Helm upgrade resets the replica count to the chart's value.
- **Monitoring**: CPU, RAM, load, network and disk I/O for 1h / 6h / 24h / 7d, read live from the Netdata that
  already runs on the VPS. The engine uses host networking to reach `127.0.0.1:19999`, and Netdata's config is untouched.
- **Storage**: disk used/free, plus a breakdown (SeaweedFS, PostgreSQL, backups, container images, build caches,
  registry, logs) from `cloudlab-storage-scan.timer`. That timer runs a read-only `du` every 15 min at idle I/O priority.

## Updating Cloud Lab

Change code locally, then from the repo root on your PC:

```bash
bash deploy/update.sh
```

It runs the engine tests and dashboard build, uploads the folder, rebuilds the image on the isolated builder,
and restarts the engine (~1 min; running builds are interrupted). The version shows at the bottom of the sidebar.
Add `--builder` only when `deploy/builder/` changed.

## Operations

| Task | Command (on the VPS, `export KUBECONFIG=/etc/rancher/k3s/k3s.yaml`) |
|---|---|
| Upgrade Cloud Lab | `bash deploy/update.sh` from your PC |
| Engine logs | `kubectl -n cloudlab logs deploy/cloudlab-engine` |
| A project's pods | `kubectl -n lab-<project> get pods,ingress,certificate` |
| Back up state | `kubectl -n cloudlab exec deploy/cloudlab-engine -- node -e "const s=require('node:sqlite');s.backup(new s.DatabaseSync('/data/cloudlab.db'),'/data/backup.db')"` → `/srv/cloudlab/backup.db`. Keep `CLOUDLAB_MASTER_KEY` from the Secret alongside it, because env vars can't be decrypted without it |
| Reset admin password | `kubectl -n cloudlab exec deploy/cloudlab-engine -- node -e "new (require('node:sqlite').DatabaseSync)('/data/cloudlab.db').exec('delete from users')"`, set a new `ADMIN_PASSWORD` in the Secret, then `kubectl -n cloudlab rollout restart deploy/cloudlab-engine`. The admin is re-created on boot |
| Free registry space | old `lab/*` tags stay in the registry; prune with `registry garbage-collect` when needed |

## Development

```bash
npm install --prefix src-engine && npm install --prefix src-ui
npm test                      # engine: auth, webhook signatures, build/deploy pipeline, manifests
npm run build --prefix src-ui && npm run dev --prefix src-engine   # http://localhost:14000
```

`src-engine/dev.env` (gitignored) holds local-only settings (`COOKIE_SECURE=false`, a dev master key, the
dev admin password). Locally there is no BuildKit or k3s, so deploys stop at the `buildctl` step.

## Known limits

- One admin account. No teams.
- Builds are serialized. Preview and production share one set of env vars.
- Each preview host gets its own Let's Encrypt certificate. Let's Encrypt allows 50 per registered domain per week,
  shared with ConvoBox's `convobox.in` certs. Fine for normal use, but avoid scripted branch storms.
  A wildcard cert would need DNS-01 through the GoDaddy API.
