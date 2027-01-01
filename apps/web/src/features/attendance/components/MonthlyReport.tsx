import type { AttendanceScope } from '@workhub/shared';
import { QueryError } from '@/components/QueryError';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useExportReport, useReport } from '../hooks';
import { formatDuration, formatMonth } from '../time';

export function MonthlyReport({
  orgId,
  month,
  scope,
}: {
  orgId: string;
  month: string;
  scope: AttendanceScope;
}) {
  const { data, error, isPending, refetch } = useReport(orgId, month, scope);
  const exportCsv = useExportReport(orgId);

  return (
    <section className="space-y-3" aria-labelledby="monthly-report">
      <div className="flex items-center justify-between gap-3">
        <h2 id="monthly-report" className="text-lg font-semibold">
          Report for {formatMonth(month)}
        </h2>
        <Button
          variant="outline"
          disabled={!data?.items.length || exportCsv.isPending}
          onClick={() => exportCsv.mutate({ month, scope })}
        >
          {exportCsv.isPending ? 'Preparing...' : 'Export CSV'}
        </Button>
      </div>
      {isPending && <p role="status">Loading the report...</p>}
      {error && <QueryError error={error} onRetry={() => void refetch()} />}
      {data?.items.length === 0 && <p className="text-muted-foreground">Nothing to report.</p>}
      {data && data.items.length > 0 && (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Member</TableHead>
              <TableHead>Days present</TableHead>
              <TableHead>Days completed</TableHead>
              <TableHead>Total time</TableHead>
              <TableHead>Over 16 hours</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.items.map((item) => (
              <TableRow key={item.memberId}>
                <TableCell>{item.memberName}</TableCell>
                <TableCell>{item.daysPresent}</TableCell>
                <TableCell>{item.daysCompleted}</TableCell>
                <TableCell>{formatDuration(item.totalMinutes)}</TableCell>
                <TableCell>{item.longSessions}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </section>
  );
}
