import { createHash, randomBytes } from 'node:crypto';

/** 256 random bits. The raw value goes only to its holder; the database keeps the hash. */
export function generateOpaqueToken(): string {
  return randomBytes(32).toString('base64url');
}

/** A fast hash is enough: the input is random, so it can't be guessed like a password. */
export function hashOpaqueToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
