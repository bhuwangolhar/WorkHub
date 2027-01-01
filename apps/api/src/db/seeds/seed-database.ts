import { SYSTEM_ROLES } from '@workhub/shared';
import { randomUUID } from 'node:crypto';
import { hashPassword } from '../../modules/auth';
import { createDepartmentRepository } from '../../modules/departments';
import { createLeaveRepository } from '../../modules/leave';
import { createMemberRepository } from '../../modules/members';
import { createOrganizationRepository } from '../../modules/organizations';
import { createProfileRepository } from '../../modules/profiles';
import { createDefaultRoles } from '../../modules/roles';
import { createSystemRepository } from '../../modules/system';
import { listMemberships } from '../../modules/tenancy';
import { createUserRepository } from '../../modules/users';
import { createUnitOfWork, type DbExecutor } from '../../common/unit-of-work';
import type { Database } from '../client';
import { createTenantContext } from '../tenant-context';

/** Two tenants, so isolation can be demonstrated and tested. */
export const DEMO_ORGANIZATIONS = [
  { name: 'Acme Corp', slug: 'acme' },
  { name: 'Globex', slug: 'globex' },
] as const;

/** Public on purpose: these accounts exist so that anyone can try the demo. */
export const DEMO_PASSWORD = 'workhub-demo-2026';

export const demoEmail = (role: string, slug: string) => `${role}@${slug}.example`;

/** Adds what is missing and never overwrites what a visitor has since changed. */
async function seedPeople(tx: DbExecutor, orgId: string) {
  const members = createMemberRepository(tx);
  const departments = createDepartmentRepository(tx);
  const profiles = createProfileRepository(tx);
  const users = createUserRepository(tx);
  const slug = (await createOrganizationRepository(tx).findById(orgId))?.slug ?? '';

  async function memberId(role: string) {
    const user = await users.findByEmail(demoEmail(role, slug));
    const member = user && (await members.findByUser(orgId, user.id));
    return member?.id;
  }

  const ids = new Map<string, string>();
  for (const [name, headRole] of [
    ['Engineering', 'manager'],
    ['People', 'admin'],
  ] as const) {
    const head = (await memberId(headRole)) ?? null;
    const row =
      (await departments.findByName(orgId, name)) ??
      (await departments.create({ orgId, name, headMemberId: head }));
    if (row) ids.set(name, row.id);
  }

  const people = [
    ['owner', 'Founder', undefined, undefined],
    ['admin', 'HR Lead', 'People', 'owner'],
    ['manager', 'Engineering Manager', 'Engineering', 'owner'],
    ['employee', 'Software Engineer', 'Engineering', 'manager'],
  ] as const;
  for (const [role, jobTitle, department, managerRole] of people) {
    const id = await memberId(role);
    if (!id) continue;
    await profiles.createIfMissing(orgId, id, {
      jobTitle,
      departmentId: department ? (ids.get(department) ?? null) : null,
      managerMemberId: managerRole ? ((await memberId(managerRole)) ?? null) : null,
      employmentType: 'full_time',
    });
  }
}

const DEMO_LEAVE_TYPES = [
  { name: 'Casual', annualQuotaDays: 12, isPaid: true },
  { name: 'Sick', annualQuotaDays: 10, isPaid: true },
  { name: 'Unpaid', annualQuotaDays: 30, isPaid: false },
];
const DEMO_HOLIDAYS = [
  ['01-26', 'Republic Day'],
  ['08-15', 'Independence Day'],
  ['10-02', 'Gandhi Jayanti'],
] as const;

/** Types, holidays and balances for this year and next. */
async function seedLeave(tx: DbExecutor, orgId: string) {
  const leave = createLeaveRepository(tx);
  const organization = await createOrganizationRepository(tx).findById(orgId);
  const year = await leave.currentYear(organization?.timezone ?? 'UTC');
  for (const type of DEMO_LEAVE_TYPES) await leave.createType({ orgId, ...type });

  const memberIds = await createMemberRepository(tx).listActiveIds(orgId);
  for (const each of [year, year + 1]) {
    for (const [monthDay, name] of DEMO_HOLIDAYS) {
      await leave.addHoliday({ orgId, holidayDate: `${String(each)}-${monthDay}`, name });
    }
    await leave.allocate(orgId, memberIds, each);
  }
}

/**
 * Idempotent: safe to run any number of times. It obeys Row-Level Security like the app does, so
 * each organization is written inside its own tenant transaction.
 */
export async function seedDatabase(db: Database): Promise<void> {
  const unitOfWork = createUnitOfWork(db);
  const { withTenant, withUser } = createTenantContext(db);
  const passwordHash = await hashPassword(DEMO_PASSWORD);

  // Takes the caller's executor: inside a transaction, asking the pool for a second connection
  // would deadlock when the pool has only one (as the seed command does).
  async function ensureUser(executor: DbExecutor, email: string, fullName: string) {
    const users = createUserRepository(executor);
    const user =
      (await users.createIfEmailFree({ email, fullName, passwordHash })) ??
      (await users.findByEmail(email));
    if (!user) throw new Error('Demo user could not be created');
    return user.id;
  }

  for (const demo of DEMO_ORGANIZATIONS) {
    const ownerId = await ensureUser(db, demoEmail('owner', demo.slug), `${demo.name} owner`);
    // Without a tenant, only the owner's own memberships are visible: enough to find the id.
    const existing = await withUser(ownerId, async (tx) =>
      (await listMemberships(tx, ownerId)).find((membership) => membership.orgSlug === demo.slug),
    );
    const orgId = existing?.orgId ?? randomUUID();

    await withTenant({ orgId, userId: ownerId }, async (tx) => {
      if (!existing) {
        const created = await createOrganizationRepository(tx).createIfSlugFree({
          id: orgId,
          ...demo,
          createdByUserId: ownerId,
        });
        if (!created) {
          throw new Error(`The slug "${demo.slug}" belongs to another organization`);
        }
      }
      const roleIds = await createDefaultRoles(tx, orgId);
      for (const role of SYSTEM_ROLES) {
        const userId = await ensureUser(tx, demoEmail(role, demo.slug), `${demo.name} ${role}`);
        await createMemberRepository(tx).add({ orgId, userId, roleId: roleIds[role] });
      }
      await seedPeople(tx, orgId);
      await seedLeave(tx, orgId);
    });
  }

  await unitOfWork((tx) => createSystemRepository(tx).upsert('seed.version', '1'));
}
