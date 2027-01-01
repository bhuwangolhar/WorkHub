import { CheckInCard } from '@/features/attendance/components/CheckInCard';
import { useOrganization, useOrgId } from '@/features/organizations/hooks';

export function DashboardPage() {
  const { data: organization } = useOrganization(useOrgId());
  if (!organization) return null;

  return (
    <section className="space-y-2">
      <h1 className="text-2xl font-semibold">Dashboard</h1>
      <p>
        You are signed in to <strong>{organization.name}</strong> as {organization.role}.
      </p>
      {organization.permissions.includes('attendance:read_own') && (
        <CheckInCard orgId={organization.id} timeZone={organization.timezone} />
      )}
      {/* Approvals and holidays arrive with Steps 23 and 28. */}
    </section>
  );
}
