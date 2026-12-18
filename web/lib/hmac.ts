import crypto from 'crypto';
import type { SupabaseClient } from '@supabase/supabase-js';

const NONCE_TTL_MS = 5 * 60 * 1000;

function getHmacSecret(): string {
  const secret = process.env.AGENT_HMAC_SECRET;
  if (!secret) {
    throw new Error('Missing AGENT_HMAC_SECRET');
  }
  return secret;
}

export function generateAgentToken(participantId: string): string {
  return crypto
    .createHmac('sha256', getHmacSecret())
    .update(participantId)
    .digest('hex');
}

export function computeAgentSignature(nonce: string, body: string): string {
  return crypto
    .createHmac('sha256', getHmacSecret())
    .update(`${body}${nonce}`)
    .digest('hex');
}

export function verifyAgentSignature(
  token: string,
  nonce: string,
  body: string,
  sig: string
): boolean {
  if (!token || !nonce || !sig) return false;
  try {
    const expected = computeAgentSignature(nonce, body);
    const sigBuf = Buffer.from(sig, 'hex');
    const expectedBuf = Buffer.from(expected, 'hex');
    if (sigBuf.length === 0 || sigBuf.length !== expectedBuf.length) {
      return false;
    }
    return crypto.timingSafeEqual(sigBuf, expectedBuf);
  } catch {
    return false;
  }
}

export async function verifyAndConsumeNonce(
  supabase: SupabaseClient,
  nonce: string
): Promise<{ ok: boolean; error?: string }> {
  if (!nonce || nonce.length < 8 || nonce.length > 128) {
    return { ok: false, error: 'Invalid nonce' };
  }

  const now = new Date();
  const expiresAt = new Date(now.getTime() + NONCE_TTL_MS).toISOString();

  const { error } = await supabase.from('nonces').insert({
    nonce,
    used_at: now.toISOString(),
    expires_at: expiresAt,
  });

  if (error) {
    if (error.code === '23505') {
      return { ok: false, error: 'Replay detected: duplicate nonce' };
    }
    return { ok: false, error: 'Nonce verification failed' };
  }

  return { ok: true };
}
