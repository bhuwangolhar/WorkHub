import type { AttendanceRecord, AttendanceScope, Organization, Permission } from '@workhub/shared';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { QueryError } from '@/components/QueryError';
import { Button } from '@/components/ui/button';
import { useOrganization, useOrgId } from '@/features/organizations/hooks';
import { CheckInCard } from '../components/CheckInCard';
import { CorrectionDialog } from '../components/CorrectionDialog';
import { MonthlyReport } from '../components/MonthlyReport';
import { RecordsTable } from '../components/RecordsTable';
import { useRecords } from '../hooks';
import { currentMonth, formatMonth, monthRange, shiftMonth } from '../time';

const VIEWS: { scope: AttendanceScope; label: string; permission: Permission }[] = [
  { scope: 'mine', label: 'My attendance', permission: 'attendance:read_own' },
  { scope: 'team', label: 'My team', permission: 'attendance:read_team' },
  { scope: 'all', label: 'Everyone', permission: 'attendance:read_all' },
];
const PAGE_SIZE = 31;

function Attendance({ organization }: { organization: Organization }) {
  const { id: orgId, timezone: timeZone, permissions } = organization;
  const [params, setParams] = useSearchParams();
  const [correcting, setCorrecting] = useState<AttendanceRecord | null>(null);

  // A view or month from a hand-edited URL falls back to something this person may see.
  const views = VIEWS.filter((view) => permissions.includes(view.permission));
  const scope = views.find((view) => view.scope === params.get('view'))?.scope ?? views[0]?.scope;
  const requested = params.get('month') ?? '';
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(requested) ? requested : currentMonth(timeZone);
  const page = Math.max(Number.parseInt(params.get('page') ?? '1', 10) || 1, 1);

  const { data, error, isPending, refetch } = useRecords(orgId, {
    scope: scope ?? 'mine',
    ...monthRange(month),
    page,
    pageSize: PAGE_SIZE,
  });

  function update(changes: { view?: string; month?: string; page?: number }) {
    setParams(
      { view: scope ?? 'mine', month, ...changes, page: String(changes.page ?? 1) },
      { replace: true },
    );
  }

  if (!scope) return <p>You don’t have permission to view attendance.</p>;
  const pages = data ? Math.max(Math.ceil(data.total / PAGE_SIZE), 1) : 1;

  return (
    <>
      {permissions.includes('attendance:read_own') && (
        <CheckInCard orgId={orgId} timeZone={timeZone} />
      )}
      {views.length > 1 && (
        <div className="flex gap-2" role="group" aria-label="Whose attendance">
          {views.map((view) => (
            <Button
              key={view.scope}
              variant={view.scope === scope ? 'default' : 'outline'}
              aria-pressed={view.scope === scope}
              onClick={() => update({ view: view.scope })}
            >
              {view.label}
            </Button>
          ))}
        </div>
      )}
      <div className="flex items-center gap-3">
        <Button variant="outline" onClick={() => update({ month: shiftMonth(month, -1) })}>
          Previous month
        </Button>
        <p role="status" className="font-medium">
          {formatMonth(month)}
        </p>
        <Button variant="outline" onClick={() => update({ month: shiftMonth(month, 1) })}>
          Next month
        </Button>
      </div>
      {isPending && <p role="status">Loading attendance...</p>}
      {error && <QueryError error={error} onRetry={() => void refetch()} />}
      {data?.total === 0 && <p>No attendance recorded in this month.</p>}
      {data && data.items.length > 0 && (
        <RecordsTable
          records={data.items}
          timeZone={timeZone}
          showMember={scope !== 'mine'}
          onCorrect={permissions.includes('attendance:correct') ? setCorrecting : undefined}
        />
      )}
      {pages > 1 && (
        <div className="flex items-center gap-2 text-sm">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => update({ page: page - 1 })}
          >
            Previous page
          </Button>
          <span>
            Page {page} of {pages}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= pages}
            onClick={() => update({ page: page + 1 })}
          >
            Next page
          </Button>
        </div>
      )}
      <MonthlyReport orgId={orgId} month={month} scope={scope} />
      <CorrectionDialog
        orgId={orgId}
        timeZone={timeZone}
        record={correcting}
        onClose={() => setCorrecting(null)}
      />
    </>
  );
}

export function AttendancePage() {
  const { data: organization } = useOrganization(useOrgId());
  // The shell shows loading and errors for the organization itself.
  if (!organization) return null;

  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold">Attendance</h1>
      {/* Keyed, so switching organization closes any open dialog. */}
      <Attendance key={organization.id} organization={organization} />
    </section>
  );
}
