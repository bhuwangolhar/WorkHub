import type { AuthSession, LoginRequest, MeResponse, RegisterOrgRequest } from '@workhub/shared';
import { randomUUID } from 'node:crypto';
import type { AccessTokens } from '../../common/auth/access-token';
import {
  EmailTakenError,
  InvalidCredentialsError,
  UnauthorizedError,
} from '../../common/errors/app-error';
import { createUnitOfWork, type DbExecutor } from '../../common/unit-of-work';
import type { Database } from '../../db/client';
import { createMemberRepository } from '../members';
import { createOrganizationRepository, createOrganizationWithUniqueSlug } from '../organizations';
import { createDefaultRoles, createRoleRepository } from '../roles';
import { createUserRepository, type UserRow } from '../users';
import { hashPassword, verifyPassword } from './password';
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

export interface AuthServiceOptions {
  db: Database;
  accessTokens: AccessTokens;
  refreshTtlDays: number;
}

const toAuthUser = (user: UserRow) => ({ id: user.id, email: user.email, fullName: user.fullName });

export function createAuthService({ db, accessTokens, refreshTtlDays }: AuthServiceOptions) {
  const unitOfWork = createUnitOfWork(db);

  async function issueSession(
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
  }

  return {
    async registerOrganization(
      input: RegisterOrgRequest,
      client: ClientInfo,
    ): Promise<IssuedSession> {
      // Hash before the transaction: it is slow and needs no database connection.
      const passwordHash = await hashPassword(input.password);
      return unitOfWork(async (tx) => {
        const user = await createUserRepository(tx).createIfEmailFree({
          email: input.email,
          fullName: input.fullName,
          passwordHash,
        });
        if (!user) throw new EmailTakenError();
        const organization = await createOrganizationWithUniqueSlug(tx, {
          name: input.organizationName,
          createdByUserId: user.id,
        });
        const roleIds = await createDefaultRoles(tx, organization.id);
        await createMemberRepository(tx).add({
          orgId: organization.id,
          userId: user.id,
          roleId: roleIds.owner,
        });
        return issueSession(tx, user, randomUUID(), client);
      });
    },

    async login(input: LoginRequest, client: ClientInfo): Promise<IssuedSession> {
      const users = createUserRepository(db);
      const user = await users.findByEmail(input.email);
      const passwordMatches = await verifyPassword(user?.passwordHash, input.password);
      if (!user || !passwordMatches || !user.isActive) throw new InvalidCredentialsError();
      await users.recordLogin(user.id);
      return issueSession(db, user, randomUUID(), client);
    },

    /** Rotation: the presented token is revoked and a new one in the same family replaces it. */
    async refresh(token: string, client: ClientInfo): Promise<IssuedSession> {
      return unitOfWork(async (tx) => {
        const tokens = createRefreshTokenRepository(tx);
        const current = await tokens.claim(hashRefreshToken(token));
        const user = current ? await createUserRepository(tx).findById(current.userId) : undefined;
        if (!current || !user?.isActive) {
          throw new UnauthorizedError('Your session has ended, sign in again');
        }
        const next = await issueSession(tx, user, current.familyId, client);
        await tokens.setReplacedBy(current.id, next.tokenId);
        return next;
      });
    },

    async logout(token: string): Promise<void> {
      await createRefreshTokenRepository(db).revokeFamilyOf(hashRefreshToken(token));
    },

    async getMe(userId: string): Promise<MeResponse> {
      const user = await createUserRepository(db).findById(userId);
      if (!user?.isActive) throw new UnauthorizedError();
      const memberships = await createMemberRepository(db).listActiveByUser(userId);
      const organizations = await createOrganizationRepository(db).findByIds(
        memberships.map((membership) => membership.orgId),
      );
      const roleNames = await createRoleRepository(db).findNamesByIds(
        memberships.map((membership) => membership.roleId),
      );
      const byId = new Map(organizations.map((organization) => [organization.id, organization]));
      return {
        user: toAuthUser(user),
        memberships: memberships.flatMap(({ orgId, roleId }) => {
          const organization = byId.get(orgId);
          const role = roleNames.get(roleId);
          if (!organization || !role) return [];
          return [{ orgId, orgName: organization.name, orgSlug: organization.slug, role }];
        }),
      };
    },
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
