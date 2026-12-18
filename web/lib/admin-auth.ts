import crypto from 'crypto';
import { cookies } from 'next/headers';

export const ADMIN_COOKIE_NAME = 'sf_admin_session';

const loginAttempts = new Map<string, { count: number; resetAt: number }>();

export function checkAdminLoginRateLimit(ip: string): {
  allowed: boolean;
  retryAfterSeconds: number;
} {
  const now = Date.now();
  const windowMs = 60_000;
  const maxAttempts = 5;

  const entry = loginAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(ip, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (entry.count >= maxAttempts) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
    };
  }

  entry.count += 1;
  return { allowed: true, retryAfterSeconds: 0 };
}

export function verifyAdminPassword(password: string): boolean {
  const configuredHash = process.env.ADMIN_PASSWORD_HASH;
  if (!configuredHash || !password) return false;

  const candidateHash = crypto.createHash('sha256').update(password).digest('hex');

  if (configuredHash.length === 64 && /^[a-f0-9]+$/i.test(configuredHash)) {
    const a = Buffer.from(candidateHash.toLowerCase(), 'utf8');
    const b = Buffer.from(configuredHash.toLowerCase(), 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  const a = Buffer.from(password, 'utf8');
  const b = Buffer.from(configuredHash, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function getSessionSecret(): string {
  return (
    process.env.AGENT_HMAC_SECRET ||
    process.env.ADMIN_PASSWORD_HASH ||
    'dev-fallback-secret'
  );
}

export function createAdminSessionToken(): string {
  const exp = Date.now() + 8 * 60 * 60 * 1000;
  const payload = `admin:${exp}`;
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payload)
    .digest('hex');
  return `${payload}:${sig}`;
}

export function verifyAdminSessionToken(token: string | undefined): boolean {
  if (!token) return false;
  const parts = token.split(':');
  if (parts.length !== 3) return false;
  const [role, expStr, sig] = parts;
  if (role !== 'admin') return false;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || Date.now() > exp) return false;

  const expected = crypto
    .createHmac('sha256', getSessionSecret())
    .update(`${role}:${expStr}`)
    .digest('hex');

  try {
    const a = Buffer.from(sig, 'hex');
    const b = Buffer.from(expected, 'hex');
    return a.length > 0 && a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function isAdminAuthenticated(): boolean {
  const token = cookies().get(ADMIN_COOKIE_NAME)?.value;
  return verifyAdminSessionToken(token);
}
