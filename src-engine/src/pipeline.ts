import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import type { Config } from './config';
import type { Cipher } from './crypto';
import type { Db, Deployment, Project } from './db';
import { envFile, planBuild } from './dockerfile';
import { objectPath, type Kube } from './kube';
import type { BuildLogs } from './logs';
import {
  appManifests, domainIngress, envHash, envSecret, nsName, projectBase, targetOf,
} from './manifests';

export type Exec = (cmd: string, args: string[], opts: { cwd?: string; onLine: (line: string) => void }) => Promise<void>;

export const spawnExec: Exec = (cmd, args, { cwd, onLine }) =>
  new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] });
    readline.createInterface({ input: p.stdout }).on('line', onLine);
    readline.createInterface({ input: p.stderr }).on('line', onLine);
    p.on('error', reject);
    p.on('close', code => (code === 0 ? resolve() : reject(new Error(`${cmd} exited with code ${code}`))));
  });

export interface PipelineDeps {
  db: Db;
  kube: Kube;
  exec: Exec;
  logs: BuildLogs;
  cfg: Config;
  cipher: Cipher;
  sleep?: (ms: number) => Promise<void>;
}

export class Pipeline {
  // shortcut: builds run one at a time to protect ConvoBox's CPU; add a worker pool if queues get long.
  private queue: Promise<void> = Promise.resolve();
  private sleep: (ms: number) => Promise<void>;

  constructor(private d: PipelineDeps) {
    this.sleep = d.sleep ?? (ms => new Promise(r => setTimeout(r, ms)));
  }

  /** Queue a build+deploy of `branch` (optionally pinned to `sha`). Returns the deployment id. */
  enqueue(project: Project, branch: string, sha?: string) {
    const target = branch === project.prod_branch ? 'production' : 'preview';
    const id = this.insert(project.id, target, branch, sha ?? null, null, null, null);
    this.schedule(id);
    return id;
  }

  /** Re-deploy an earlier production image without rebuilding. */
  rollback(from: Deployment) {
    const id = this.insert(from.project_id, 'production', from.branch, from.sha, from.image, from.port, from.id);
    this.schedule(id);
    return id;
  }

  /** Resolves when everything queued so far has finished (used by tests and shutdown). */
  idle() {
    return this.queue;
  }

  private insert(project: string, target: string, branch: string, sha: string | null, image: string | null, port: number | null, rollbackOf: number | null) {
    const r = this.d.db.prepare(
      `INSERT INTO deployments (project_id, target, branch, sha, image, port, status, rollback_of, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'queued', ?, ?)`,
    ).run(project, target, branch, sha, image, port, rollbackOf, Date.now());
    return Number(r.lastInsertRowid);
  }

  private schedule(id: number) {
    this.queue = this.queue.then(() => this.run(id)).catch(err => console.error(`deployment ${id}:`, err));
  }

  private update(id: number, fields: Partial<Deployment>) {
    const keys = Object.keys(fields);
    this.d.db.prepare(`UPDATE deployments SET ${keys.map(k => `${k} = ?`).join(', ')} WHERE id = ?`)
      .run(...keys.map(k => (fields as any)[k]), id);
  }

  private getDeployment = (id: number) => this.d.db.prepare('SELECT * FROM deployments WHERE id = ?').get(id) as unknown as Deployment;
  private getProject = (id: string) => this.d.db.prepare('SELECT * FROM projects WHERE id = ?').get(id) as unknown as Project | undefined;

  env(projectId: string) {
    const rows = this.d.db.prepare('SELECT key, value_enc FROM env_vars WHERE project_id = ?').all(projectId) as any[];
    return Object.fromEntries(rows.map(r => [r.key, this.d.cipher.decrypt(r.value_enc)]));
  }

  private async run(id: number) {
    const { logs } = this.d;
    const log = (l: string) => logs.append(id, l);
    let dep = this.getDeployment(id);
    const project = this.getProject(dep.project_id);
    if (!project) return; // deleted while queued
    try {
      if (!dep.image) {
        this.update(id, { status: 'building' });
        await this.build(project, dep, log);
      } else {
        log(`Rollback: re-deploying ${dep.image}`);
      }
      dep = this.getDeployment(id);
      this.update(id, { status: 'deploying' });
      const url = await this.deploy(project, dep, log);
      this.update(id, { status: 'ready', url, finished_at: Date.now() });
      if (dep.target === 'production') {
        this.d.db.prepare('UPDATE projects SET current_deployment_id = ? WHERE id = ?').run(id, project.id);
      }
      log(`Ready: ${url}`);
    } catch (err: any) {
      log(`ERROR: ${err.message}`);
      this.update(id, { status: 'failed', error: String(err.message).slice(0, 500), finished_at: Date.now() });
      await this.revertProduction(project, dep, log);
    } finally {
      logs.end(id);
    }
  }

  private async build(project: Project, dep: Deployment, log: (l: string) => void) {
    const { cfg, exec } = this.d;
    const work = path.join(cfg.dataDir, 'work', String(dep.id));
    const src = path.join(work, 'src');
    const dfDir = path.join(work, 'df');
    const secretFile = path.join(work, 'env');
    fs.rmSync(work, { recursive: true, force: true });
    fs.mkdirSync(src, { recursive: true });
    fs.mkdirSync(dfDir);
    try {
      const auth = cfg.githubToken
        ? ['-c', `http.https://github.com/.extraheader=AUTHORIZATION: basic ${Buffer.from(`x-access-token:${cfg.githubToken}`).toString('base64')}`]
        : [];
      const ref = dep.sha ?? dep.branch;
      log(`Fetching github.com/${project.repo} @ ${ref}`);
      await exec('git', ['init', '-q'], { cwd: src, onLine: log });
      await exec('git', [...auth, 'fetch', '--depth', '1', `https://github.com/${project.repo}.git`, ref], { cwd: src, onLine: log });
      await exec('git', ['checkout', '-q', 'FETCH_HEAD'], { cwd: src, onLine: log });
      let sha = '';
      await exec('git', ['rev-parse', 'HEAD'], { cwd: src, onLine: l => (sha = l.trim()) });
      fs.rmSync(path.join(src, '.git'), { recursive: true, force: true }); // never ship .git into a static site

      const plan = planBuild(src, project.port);
      log(`Build plan: ${plan.kind === 'dockerfile' ? "repo's Dockerfile" : `generated ${plan.kind} Dockerfile`}, port ${plan.port}`);
      if (plan.dockerfile) fs.writeFileSync(path.join(dfDir, 'Dockerfile'), plan.dockerfile);
      fs.writeFileSync(secretFile, envFile(this.env(project.id)), { mode: 0o600 });

      const image = `${cfg.registry}/lab/${project.id}:${sha}`;
      log(`Building ${image}`);
      await exec('buildctl', [
        '--addr', cfg.buildkitAddr, 'build',
        '--frontend', 'dockerfile.v0',
        '--local', `context=${src}`,
        '--local', `dockerfile=${plan.dockerfile ? dfDir : src}`,
        '--secret', `id=env,src=${secretFile}`,
        '--output', `type=image,name=${image},push=true`,
        '--progress', 'plain',
      ], { onLine: log });
      this.update(dep.id, { sha, image, port: plan.port });
    } finally {
      fs.rmSync(work, { recursive: true, force: true });
    }
  }

  private async deploy(project: Project, dep: Deployment, log: (l: string) => void) {
    const { cfg, kube } = this.d;
    const env = this.env(project.id);
    const t = targetOf(cfg, project.id, dep.target, dep.branch);
    log(`Applying ${dep.target} to namespace ${nsName(project.id)}`);
    for (const obj of projectBase(cfg, project.id)) await kube.apply(obj);
    await kube.apply(envSecret(project.id, env));
    const objs = appManifests(cfg, {
      project: project.id, name: t.name, host: t.host, replicas: t.replicas,
      image: dep.image!, port: dep.port ?? 3000, healthPath: project.health_path,
      envHash: envHash(env), deploymentId: dep.id,
    });
    for (const obj of objs) await kube.apply(obj);
    if (dep.target === 'production') {
      const domains = this.d.db.prepare('SELECT domain FROM domains WHERE project_id = ?').all(project.id) as any[];
      for (const { domain } of domains) await kube.apply(domainIngress(cfg, project.id, domain));
    }
    await this.waitForRollout(project.id, t.name, log);
    return `https://${t.host}`;
  }

  private async waitForRollout(project: string, name: string, log: (l: string) => void) {
    const path = objectPath('Deployment', name, nsName(project));
    const deadline = Date.now() + this.d.cfg.rolloutTimeoutMs;
    let last = '';
    while (Date.now() < deadline) {
      const d = await this.d.kube.get(path);
      const st = d?.status ?? {};
      const want = d?.spec?.replicas ?? 1;
      const msg = `Rollout: ${st.updatedReplicas ?? 0}/${want} updated, ${st.availableReplicas ?? 0} available`;
      if (msg !== last) log((last = msg));
      if (st.conditions?.some((c: any) => c.type === 'Progressing' && c.reason === 'ProgressDeadlineExceeded')) break;
      if (st.observedGeneration >= d.metadata.generation && st.updatedReplicas === want
        && st.availableReplicas === want && (st.replicas ?? want) === want) return;
      await this.sleep(2000);
    }
    throw new Error('Rollout did not become ready in time (failing readiness probe or crash loop?); check runtime logs');
  }

  /** A failed production rollout is pointed back at the last good image; old pods kept serving meanwhile (maxUnavailable 0). */
  private async revertProduction(project: Project, failed: Deployment, log: (l: string) => void) {
    if (failed.target !== 'production' || !project.current_deployment_id) return;
    const good = this.getDeployment(project.current_deployment_id);
    if (!good?.image || good.id === failed.id) return;
    try {
      log(`Reverting production to deployment #${good.id}`);
      await this.deploy(project, good, log);
    } catch (err: any) {
      log(`Revert failed: ${err.message}`);
    }
  }

  async removePreview(project: Project, branch: string) {
    const t = targetOf(this.d.cfg, project.id, 'preview', branch);
    const ns = nsName(project.id);
    for (const [kind, name] of [['Ingress', t.name], ['Service', t.name], ['Deployment', t.name], ['Secret', `${t.name}-tls`]]) {
      await this.d.kube.del(objectPath(kind, name, ns));
    }
  }
}
