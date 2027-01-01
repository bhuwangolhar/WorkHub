import type { LoginRequest, MeResponse, RegisterOrgRequest } from '@workhub/shared';
import { randomUUID } from 'node:crypto';
import type { AccessTokens } from '../../common/auth/access-token';
import {
  EmailTakenError,
  InvalidCredentialsError,
  UnauthorizedError,
} from '../../common/errors/app-error';
import type { ClientInfo } from '../../common/http/client-info';
import { createUnitOfWork, type Transaction } from '../../common/unit-of-work';
import type { Database } from '../../db/client';
import { createTenantContext, setTenantContext } from '../../db/tenant-context';
import { audit } from '../audit';
import { createMemberRepository } from '../members';
import { createOrganizationWithUniqueSlug } from '../organizations';
import { createDefaultRoles } from '../roles';
import { listMemberships } from '../tenancy';
import { createUserRepository } from '../users';
import { hashPassword, verifyPassword } from './password';
import { hashRefreshToken } from './refresh-token';
import { createRefreshTokenRepository } from './refresh-token.repository';
import { createSessionIssuer, toAuthUser, type IssuedSession } from './session-issuer';

export interface AuthServiceOptions {
  db: Database;
  accessTokens: AccessTokens;
  refreshTtlDays: number;
}

export function createAuthService({ db, accessTokens, refreshTtlDays }: AuthServiceOptions) {
  const unitOfWork = createUnitOfWork(db);
  const { withUser } = createTenantContext(db);
  const issueSession = createSessionIssuer({ accessTokens, refreshTtlDays });

  /** An account is global, so a sign-in appears in the log of each organization it can reach. */
  async function recordLoginInEachOrganization(
    tx: Transaction,
    userId: string,
    client: ClientInfo,
  ) {
    const members = createMemberRepository(tx);
    await setTenantContext(tx, { orgId: '', userId });
    for (const { orgId } of await members.listActiveByUser(userId)) {
      await setTenantContext(tx, { orgId, userId });
      const member = await members.findActive(orgId, userId);
      if (!member) continue;
      await audit.record(
        tx,
        { orgId, memberId: member.id, userId, client },
        { action: 'auth.login', entityType: 'member', entityId: member.id },
      );
    }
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
        // The new tenant's id is chosen here, so that its rows pass the policies' WITH CHECK.
        const orgId = randomUUID();
        await setTenantContext(tx, { orgId, userId: user.id });
        const organization = await createOrganizationWithUniqueSlug(tx, {
          id: orgId,
          name: input.organizationName,
          createdByUserId: user.id,
        });
        const roleIds = await createDefaultRoles(tx, organization.id);
        await createMemberRepository(tx).add({
          orgId: organization.id,
          userId: user.id,
          roleId: roleIds.owner,
        });
        const member = await createMemberRepository(tx).findByUser(orgId, user.id);
        if (!member) throw new Error('The owner could not be read back');
        await audit.record(
          tx,
          { orgId, memberId: member.id, userId: user.id, client },
          { action: 'organization.created', entityType: 'organization', entityId: orgId },
        );
        return issueSession(tx, user, randomUUID(), client);
      });
    },

    async login(input: LoginRequest, client: ClientInfo): Promise<IssuedSession> {
      const users = createUserRepository(db);
      const user = await users.findByEmail(input.email);
      const passwordMatches = await verifyPassword(user?.passwordHash, input.password);
      if (!user || !passwordMatches || !user.isActive) throw new InvalidCredentialsError();
      return unitOfWork(async (tx) => {
        await createUserRepository(tx).recordLogin(user.id);
        await recordLoginInEachOrganization(tx, user.id, client);
        return issueSession(tx, user, randomUUID(), client);
      });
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
      return withUser(userId, async (tx) => {
        const user = await createUserRepository(tx).findById(userId);
        if (!user?.isActive) throw new UnauthorizedError();
        return { user: toAuthUser(user), memberships: await listMemberships(tx, userId) };
      });
    },
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
