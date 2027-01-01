import type { Organization } from '@workhub/shared';
import { useSearchParams } from 'react-router';
import { Button } from '@/components/ui/button';
import { currentMonth } from '@/features/attendance/time';
import { useOrganization, useOrgId } from '@/features/organizations/hooks';
import { Balances } from '../components/Balances';
import { Holidays } from '../components/Holidays';
import { LeaveTypes } from '../components/LeaveTypes';
import { useAllocate } from '../hooks';

function Leave({ organization }: { organization: Organization }) {
  const { id: orgId, permissions } = organization;
  const [params, setParams] = useSearchParams();
  const allocate = useAllocate(orgId);

  // The year in the organization's zone, which can differ from the browser's around New Year.
  const thisYear = Number(currentMonth(organization.timezone).slice(0, 4));
  const requested = Number(params.get('year'));
  const year = requested >= 2000 && requested <= 2100 ? requested : thisYear;
  const canConfigure = permissions.includes('leave:configure');
  const show = (next: number) => setParams({ year: String(next) }, { replace: true });

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" onClick={() => show(year - 1)}>
          Previous year
        </Button>
        <p role="status" className="font-medium">
          {year}
        </p>
        <Button variant="outline" onClick={() => show(year + 1)}>
          Next year
        </Button>
        {canConfigure && (
          <Button disabled={allocate.isPending} onClick={() => allocate.mutate(year)}>
            Allocate balances for {year}
          </Button>
        )}
      </div>
      <Balances orgId={orgId} year={year} />
      <Holidays orgId={orgId} year={year} canConfigure={canConfigure} />
      <LeaveTypes orgId={orgId} canConfigure={canConfigure} />
    </>
  );
}

export function LeavePage() {
  const { data: organization } = useOrganization(useOrgId());
  // The shell shows loading and errors for the organization itself.
  if (!organization) return null;

  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-semibold">Leave</h1>
      {/* Keyed, so switching organization closes any open dialog. */}
      <Leave key={organization.id} organization={organization} />
    </section>
  );
}
