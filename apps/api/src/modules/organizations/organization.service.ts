import type { Organization, Permission, UpdateOrganizationRequest } from '@workhub/shared';
import { NotFoundError } from '../../common/errors/app-error';
import type { DbExecutor } from '../../common/unit-of-work';
import { audit, type AuditActor } from '../audit';
import { createOrganizationRepository, type OrganizationRow } from './organization.repository';

interface Viewer {
  orgId: string;
  role: string;
  permissions: ReadonlySet<Permission>;
}

function toDto(row: OrganizationRow, viewer: Viewer): Organization {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    plan: row.plan,
    timezone: row.timezone,
    workingDays: row.workingDays,
    role: viewer.role,
    permissions: [...viewer.permissions].sort(),
  };
}

/** Both functions run on the caller's tenant transaction. */
export async function getOrganization(db: DbExecutor, viewer: Viewer): Promise<Organization> {
  const row = await createOrganizationRepository(db).findById(viewer.orgId);
  if (!row) throw new NotFoundError('Organization not found');
  return toDto(row, viewer);
}

export async function updateOrganization(
  db: DbExecutor,
  viewer: Viewer & AuditActor,
  input: UpdateOrganizationRequest,
): Promise<Organization> {
  const row = await createOrganizationRepository(db).update(viewer.orgId, {
    ...input,
    workingDays: input.workingDays?.toSorted((a, b) => a - b),
  });
  if (!row) throw new NotFoundError('Organization not found');
  await audit.record(db, viewer, {
    action: 'organization.updated',
    entityType: 'organization',
    entityId: viewer.orgId,
    metadata: { fields: Object.keys(input) },
  });
  return toDto(row, viewer);
}
