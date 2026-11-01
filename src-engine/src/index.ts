import fs from 'node:fs';
import path from 'node:path';
import { buildApp, failInterrupted } from './app';
import { loadConfig } from './config';
import { openDb } from './db';
import { kubeClient } from './kube';
import { spawnExec } from './pipeline';

const cfg = loadConfig();
fs.mkdirSync(cfg.dataDir, { recursive: true });
fs.rmSync(path.join(cfg.dataDir, 'work'), { recursive: true, force: true });
const db = openDb(path.join(cfg.dataDir, 'cloudlab.db'));
failInterrupted(db);

const { app } = buildApp({ cfg, db, kube: kubeClient(), exec: spawnExec });
app.listen({ host: cfg.host, port: cfg.port }).catch(err => {
  app.log.error(err);
  process.exit(1);
});
