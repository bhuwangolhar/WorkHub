import type { AuthSession } from '@workhub/shared';
import type { AccessTokens } from '../../common/auth/access-token';
import type { DbExecutor } from '../../common/unit-of-work';
import type { UserRow } from '../users';
import { generateRefreshToken, hashRefreshToken } from './refresh-token';
import { createRefreshTokenRepository } from './refresh-token.repository';

export interface ClientInfo {
  userAgent: string | null;
  ip: string | null;
}

export interface IssuedSession {
  session: AuthSession;
  refreshToken: string;
}

export const toAuthUser = (user: UserRow) => ({
  id: user.id,
  email: user.email,
  fullName: user.fullName,
});

/** Signs a user in: one access token plus one stored refresh token. */
export function createSessionIssuer({
  accessTokens,
  refreshTtlDays,
}: {
  accessTokens: AccessTokens;
  refreshTtlDays: number;
}) {
  return async function issueSession(
    executor: DbExecutor,
    user: UserRow,
    familyId: string,
    client: ClientInfo,
  ): Promise<IssuedSession & { tokenId: string }> {
    const refreshToken = generateRefreshToken();
    const tokenId = await createRefreshTokenRepository(executor).create({
      userId: user.id,
      familyId,
      tokenHash: hashRefreshToken(refreshToken),
      ttlDays: refreshTtlDays,
      ...client,
    });
    return {
      tokenId,
      refreshToken,
      session: {
        accessToken: accessTokens.sign(user.id),
        expiresInSeconds: accessTokens.ttlSeconds,
        user: toAuthUser(user),
      },
    };
  };
}

export type SessionIssuer = ReturnType<typeof createSessionIssuer>;
