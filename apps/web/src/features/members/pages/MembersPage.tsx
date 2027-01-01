import type { Member, Organization } from '@workhub/shared';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useSession } from '@/features/auth/session';
import { InviteDialog } from '@/features/invitations/components/InviteDialog';
import { PendingInvitations } from '@/features/invitations/components/PendingInvitations';
import { useOrganization, useOrgId } from '@/features/organizations/hooks';
import { MemberFilters } from '../components/MemberFilters';
import { MembersTable, type MemberActions } from '../components/MembersTable';
import { RemoveMemberDialog } from '../components/RemoveMemberDialog';
import { useChangeRole, useChangeStatus, useMembers, useRemoveMember } from '../hooks';
import { useMemberListQuery } from '../useMemberListQuery';

function Members({ organization }: { organization: Organization }) {
  const session = useSession();
  const { query, update } = useMemberListQuery();
  const { data, error, isPending, isPlaceholderData, refetch } = useMembers(
    organization.id,
    query,
    true,
  );
  const { mutate: changeRole } = useChangeRole(organization.id);
  const { mutate: changeStatus } = useChangeStatus(organization.id);
  const { mutate: removeMember } = useRemoveMember(organization.id);
  const [removing, setRemoving] = useState<Member | null>(null);

  const actions = useMemo<MemberActions>(
    () => ({
      changeRole: (member, role) => changeRole({ memberId: member.id, role }),
      changeStatus: (member) =>
        changeStatus({
          memberId: member.id,
          status: member.status === 'active' ? 'deactivated' : 'active',
        }),
      remove: setRemoving,
    }),
    [changeRole, changeStatus],
  );

  // Removing the only row of the last page would otherwise leave an empty page.
  const lastPage = data ? Math.max(Math.ceil(data.total / query.pageSize), 1) : undefined;
  const pageIsGone = !isPlaceholderData && lastPage !== undefined && query.page > lastPage;
  useEffect(() => {
    if (pageIsGone) update({ page: lastPage });
  }, [pageIsGone, lastPage, update]);

  const filtered = Boolean(query.search || query.role || query.status || query.department);

  return (
    <>
      <MemberFilters orgId={organization.id} query={query} onChange={update} />
      {isPending && <p role="status">Loading members...</p>}
      {error && (
        <div className="space-y-2">
          <p role="alert" className="text-destructive">
            {error.message}
          </p>
          <Button variant="outline" onClick={() => void refetch()}>
            Try again
          </Button>
        </div>
      )}
      {data?.total === 0 ? (
        <p>{filtered ? 'No members match these filters.' : 'No members yet.'}</p>
      ) : (
        data && (
          <div aria-busy={isPlaceholderData} className={isPlaceholderData ? 'opacity-60' : ''}>
            <MembersTable
              members={data.items}
              total={data.total}
              query={query}
              onChange={update}
              organization={organization}
              currentUserId={session.status === 'authenticated' ? session.user.id : ''}
              actions={actions}
            />
          </div>
        )
      )}
      <RemoveMemberDialog
        member={removing}
        onCancel={() => setRemoving(null)}
        onConfirm={(member) => {
          removeMember(member.id);
          setRemoving(null);
        }}
      />
    </>
  );
}

export function MembersPage() {
  const { data: organization } = useOrganization(useOrgId());
  // The shell shows loading and errors for the organization itself.
  if (!organization) return null;

  const canRead = organization.permissions.includes('members:read');
  const canInvite = organization.permissions.includes('members:invite');

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Members</h1>
        {canInvite && <InviteDialog organization={organization} />}
      </div>
      {canRead ? (
        // Keyed, so switching organization drops the typed search and open dialogs.
        <Members key={organization.id} organization={organization} />
      ) : (
        <p>You don’t have permission to view members.</p>
      )}
      {canInvite && <PendingInvitations orgId={organization.id} timeZone={organization.timezone} />}
    </section>
  );
}
