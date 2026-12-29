import crypto from 'node:crypto';
export { maskSecret, redactText } from './redact';

export const UNIFIED_KEY_PREFIX = 'sk-tl-';

export function hashApiKey(rawKey: string): string {
  return crypto.createHash('sha256').update(rawKey, 'utf8').digest('hex');
}

export function generateUnifiedKey(): {
  key: string;
  prefix: string;
  last4: string;
  keyHash: string;
} {
  const token = crypto.randomBytes(24).toString('base64url');
  const key = `${UNIFIED_KEY_PREFIX}${token}`;
  const prefix = key.slice(0, 10);
  const last4 = key.slice(-4);
  const keyHash = hashApiKey(key);
  return { key, prefix, last4, keyHash };
}

export function verifyApiKeyHash(providedKey: string, storedHash: string): boolean {
  if (!providedKey || !storedHash) return false;
  const providedHash = hashApiKey(providedKey);
  const a = Buffer.from(providedHash, 'hex');
  const b = Buffer.from(storedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
