import { DatabaseSync } from 'node:sqlite';

export type Db = DatabaseSync;

export interface Project {
  id: string;
  repo: string;
  prod_branch: string;
  port: number | null;
  health_path: string;
  webhook_secret_enc: string;
  current_deployment_id: number | null;
  created_at: number;
}

export interface Deployment {
  id: number;
  project_id: string;
  target: 'production' | 'preview';
  branch: string;
  sha: string | null;
  image: string | null;
  port: number | null;
  status: 'queued' | 'building' | 'deploying' | 'ready' | 'failed';
  url: string | null;
  error: string | null;
  rollback_of: number | null;
  created_at: number;
  finished_at: number | null;
}

export function openDb(file: string): Db {
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY, username TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      csrf TEXT NOT NULL, expires_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY, repo TEXT NOT NULL, prod_branch TEXT NOT NULL DEFAULT 'main',
      port INTEGER, health_path TEXT NOT NULL DEFAULT '/', webhook_secret_enc TEXT NOT NULL,
      current_deployment_id INTEGER, created_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS env_vars (
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE, key TEXT NOT NULL,
      value_enc TEXT NOT NULL, PRIMARY KEY (project_id, key));
    CREATE TABLE IF NOT EXISTS domains (
      domain TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE);
    CREATE TABLE IF NOT EXISTS deployments (
      id INTEGER PRIMARY KEY AUTOINCREMENT, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      target TEXT NOT NULL, branch TEXT NOT NULL, sha TEXT, image TEXT, port INTEGER,
      status TEXT NOT NULL, url TEXT, error TEXT, rollback_of INTEGER,
      created_at INTEGER NOT NULL, finished_at INTEGER);
  `);
  return db;
}
