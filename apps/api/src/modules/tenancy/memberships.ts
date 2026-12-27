import type { Membership } from '@workhub/shared';
import type { DbExecutor } from '../../common/unit-of-work';
import { createMemberRepository } from '../members';
import { createOrganizationRepository } from '../organizations';
import { createRoleRepository } from '../roles';

/** The organizations a user actively belongs to. Call inside a user context. */
export async function listMemberships(db: DbExecutor, userId: string): Promise<Membership[]> {
  const memberships = await createMemberRepository(db).listActiveByUser(userId);
  const organizations = await createOrganizationRepository(db).findByIds(
    memberships.map((membership) => membership.orgId),
  );
  const roleNames = await createRoleRepository(db).findNamesByIds(
    memberships.map((membership) => membership.roleId),
  );
  const byId = new Map(organizations.map((organization) => [organization.id, organization]));

  return memberships.flatMap(({ orgId, roleId }) => {
    const organization = byId.get(orgId);
    const role = roleNames.get(roleId);
    if (!organization || !role) return [];
    return [{ orgId, orgName: organization.name, orgSlug: organization.slug, role }];
  });
}
