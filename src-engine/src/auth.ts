import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Config } from './config';
import { hashPassword, randomToken, safeEqual, sha256, verifyPassword } from './crypto';
import type { Db } from './db';

const COOKIE = 'cl_session';
const SESSION_MS = 7 * 24 * 3600_000;
const PUBLIC = new Set(['/api/health', '/api/login', '/api/webhooks/github']);
const DUMMY_HASH = hashPassword(randomToken()); // keeps login timing equal for unknown users

declare module 'fastify' {
  interface FastifyRequest { session?: { user_id: number; username: string; csrf: string } }
}

export function registerAuth(app: FastifyInstance, db: Db, cfg: Config) {
  if (cfg.adminPassword && !db.prepare('SELECT 1 FROM users').get()) {
    db.prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(cfg.adminUser, hashPassword(cfg.adminPassword));
    app.log.info(`created admin user "${cfg.adminUser}"`);
  }

  const cookieOpts = { path: '/', httpOnly: true, secure: cfg.cookieSecure, sameSite: 'strict' as const };
  const failures = new Map<string, { n: number; reset: number }>();

  app.addHook('onRequest', async (req, reply) => {
    const url = req.url.split('?')[0];
    if (!url.startsWith('/api/') || PUBLIC.has(url)) return;
    const token = req.cookies[COOKIE];
    const s = token && db.prepare(
      `SELECT s.user_id, u.username, s.csrf FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > ?`,
    ).get(sha256(token), Date.now()) as FastifyRequest['session'];
    if (!s) return reply.code(401).send({ error: 'Not signed in' });
    if (req.method !== 'GET' && req.method !== 'HEAD' && !safeEqual(req.headers['x-csrf-token'] as string, s.csrf)) {
      return reply.code(403).send({ error: 'Missing or invalid CSRF token' });
    }
    req.session = s;
  });

  app.post('/api/login', async (req, reply) => {
    const now = Date.now();
    const f = failures.get(req.ip);
    if (f && f.reset > now && f.n >= 10) return reply.code(429).send({ error: 'Too many attempts, try again later' });

    const { username, password } = (req.body ?? {}) as { username?: string; password?: string };
    const user = db.prepare('SELECT id, username, password_hash FROM users WHERE username = ?').get(String(username ?? '')) as any;
    const ok = verifyPassword(String(password ?? ''), user?.password_hash ?? DUMMY_HASH) && !!user;
    if (!ok) {
      failures.set(req.ip, f && f.reset > now ? { n: f.n + 1, reset: f.reset } : { n: 1, reset: now + 15 * 60_000 });
      return reply.code(401).send({ error: 'Invalid username or password' });
    }
    failures.delete(req.ip);
    db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(now);
    const token = randomToken();
    const csrf = randomToken();
    db.prepare('INSERT INTO sessions (token_hash, user_id, csrf, expires_at) VALUES (?, ?, ?, ?)')
      .run(sha256(token), user.id, csrf, now + SESSION_MS);
    reply.setCookie(COOKIE, token, { ...cookieOpts, maxAge: SESSION_MS / 1000 });
    return { username: user.username, csrf };
  });

  app.post('/api/logout', async (req, reply) => {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(req.cookies[COOKIE]!));
    reply.clearCookie(COOKIE, cookieOpts);
    return { ok: true };
  });

  app.get('/api/me', async req => ({ username: req.session!.username, csrf: req.session!.csrf }));

  app.post('/api/password', async (req, reply) => {
    const { current, next } = (req.body ?? {}) as { current?: string; next?: string };
    const user = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.session!.user_id) as any;
    if (!verifyPassword(String(current ?? ''), user.password_hash)) return reply.code(400).send({ error: 'Current password is wrong' });
    if (!next || next.length < 12) return reply.code(400).send({ error: 'New password must be at least 12 characters' });
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(next), req.session!.user_id);
    db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').run(req.session!.user_id, sha256(req.cookies[COOKIE]!));
    return { ok: true };
  });
}
