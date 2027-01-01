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
      {/* Attendance, approvals and holidays arrive with Steps 20 to 28. */}
    </section>
  );
}
