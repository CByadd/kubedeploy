import crypto from 'node:crypto';

export type Cipher = ReturnType<typeof makeCipher>;

// AES-256-GCM; blob = iv(12) | tag(16) | ciphertext, base64.
export function makeCipher(keyB64: string) {
  const key = Buffer.from(keyB64, 'base64');
  if (key.length !== 32) throw new Error('CLOUDLAB_MASTER_KEY must be 32 random bytes, base64 encoded');
  return {
    encrypt(plain: string) {
      const iv = crypto.randomBytes(12);
      const c = crypto.createCipheriv('aes-256-gcm', key, iv);
      const ct = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
      return Buffer.concat([iv, c.getAuthTag(), ct]).toString('base64');
    },
    decrypt(blob: string) {
      const b = Buffer.from(blob, 'base64');
      const d = crypto.createDecipheriv('aes-256-gcm', key, b.subarray(0, 12));
      d.setAuthTag(b.subarray(12, 28));
      return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
    },
  };
}

const SCRYPT = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

export function hashPassword(password: string) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64, SCRYPT);
  return `scrypt$${salt.toString('base64')}$${hash.toString('base64')}`;
}

export function verifyPassword(password: string, stored: string) {
  const [, salt, hash] = stored.split('$');
  const expected = Buffer.from(hash ?? '', 'base64');
  const got = crypto.scryptSync(password, Buffer.from(salt ?? '', 'base64'), 64, SCRYPT);
  return expected.length === got.length && crypto.timingSafeEqual(expected, got);
}

export function safeEqual(a: string | undefined, b: string) {
  const x = Buffer.from(a ?? '');
  const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

// GitHub sends X-Hub-Signature-256: sha256=<hex hmac of the raw body>.
export function verifyGithubSignature(secret: string, raw: Buffer, header: string | undefined) {
  const expected = 'sha256=' + crypto.createHmac('sha256', secret).update(raw).digest('hex');
  return safeEqual(header, expected);
}

export const randomToken = () => crypto.randomBytes(32).toString('base64url');
export const sha256 = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
