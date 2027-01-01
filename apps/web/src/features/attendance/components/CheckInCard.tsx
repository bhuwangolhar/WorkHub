import type { TodayAttendanceResponse } from '@workhub/shared';
import { QueryError } from '@/components/QueryError';
import { Button } from '@/components/ui/button';
import { useSessionAction, useToday } from '../hooks';
import { formatDay, formatDuration, formatTime } from '../time';

function status({ record, workDate }: TodayAttendanceResponse, timeZone: string): string {
  if (!record) return 'You have not checked in today.';
  const start = formatTime(record.checkInAt, timeZone);
  if (!record.checkOutAt) {
    return record.workDate === workDate
      ? `Checked in at ${start}.`
      : `Still checked in since ${start} on ${formatDay(record.workDate)}. Check out to close it.`;
  }
  const worked = formatDuration(record.minutes ?? 0);
  return `Done for today: ${start} to ${formatTime(record.checkOutAt, timeZone)} (${worked}).`;
}

export function CheckInCard({ orgId, timeZone }: { orgId: string; timeZone: string }) {
  const { data, error, isPending, refetch } = useToday(orgId);
  const action = useSessionAction(orgId);
  const record = data?.record;
  const next = !record ? 'check-in' : record.checkOutAt ? null : 'check-out';

  return (
    <section className="max-w-md space-y-3 rounded-lg border p-4" aria-labelledby="today">
      <h2 id="today" className="text-lg font-semibold">
        Today’s attendance
      </h2>
      {isPending && <p role="status">Loading...</p>}
      {error && <QueryError error={error} onRetry={() => void refetch()} />}
      {data && <p>{status(data, timeZone)}</p>}
      {data && next && (
        <Button disabled={action.isPending} onClick={() => action.mutate(next)}>
          {next === 'check-in' ? 'Check in' : 'Check out'}
        </Button>
      )}
    </section>
  );
}
