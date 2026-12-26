import jwt from 'jsonwebtoken';

const ISSUER = 'workhub';
const AUDIENCE = 'workhub-web';

export function createAccessTokens({ secret, ttlSeconds }: { secret: string; ttlSeconds: number }) {
  return {
    ttlSeconds,
    sign(userId: string): string {
      return jwt.sign({}, secret, {
        algorithm: 'HS256',
        expiresIn: ttlSeconds,
        subject: userId,
        issuer: ISSUER,
        audience: AUDIENCE,
      });
    },
    /** Returns the user id, or null for any invalid or expired token. */
    verify(token: string): string | null {
      try {
        const payload = jwt.verify(token, secret, {
          algorithms: ['HS256'], // Never trust the algorithm named in the token.
          issuer: ISSUER,
          audience: AUDIENCE,
        });
        return typeof payload === 'string' ? null : (payload.sub ?? null);
      } catch {
        return null;
      }
    },
  };
}

export type AccessTokens = ReturnType<typeof createAccessTokens>;
