import { QueryError } from '@/components/QueryError';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useBalances } from '../hooks';

export function Balances({ orgId, year }: { orgId: string; year: number }) {
  const { data, error, isPending, refetch } = useBalances(orgId, year);

  return (
    <section className="space-y-3" aria-labelledby="balances">
      <h2 id="balances" className="text-lg font-semibold">
        My balances
      </h2>
      {isPending && <p role="status">Loading balances...</p>}
      {error && <QueryError error={error} onRetry={() => void refetch()} />}
      {data?.items.length === 0 && (
        <p className="text-muted-foreground">No balances allocated for {year}.</p>
      )}
      {data && data.items.length > 0 && (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Type</TableHead>
              <TableHead>Allocated</TableHead>
              <TableHead>Used</TableHead>
              <TableHead>Pending</TableHead>
              <TableHead>Remaining</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.items.map((item) => (
              <TableRow key={item.leaveTypeId}>
                <TableCell>{item.leaveTypeName}</TableCell>
                <TableCell>{item.allocatedDays}</TableCell>
                <TableCell>{item.usedDays}</TableCell>
                <TableCell>{item.pendingDays}</TableCell>
                <TableCell>{item.remainingDays}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </section>
  );
}
