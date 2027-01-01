import type { AttendanceRecord } from '@workhub/shared';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatDay, formatDuration, formatTime } from '../time';

interface RecordsTableProps {
  records: AttendanceRecord[];
  timeZone: string;
  showMember: boolean;
  /** Absent when the viewer may not correct records. */
  onCorrect: ((record: AttendanceRecord) => void) | undefined;
}

export function RecordsTable({ records, timeZone, showMember, onCorrect }: RecordsTableProps) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Date</TableHead>
          {showMember && <TableHead>Member</TableHead>}
          <TableHead>Check-in</TableHead>
          <TableHead>Check-out</TableHead>
          <TableHead>Worked</TableHead>
          <TableHead>Note</TableHead>
          {onCorrect && (
            <TableHead>
              <span className="sr-only">Actions</span>
            </TableHead>
          )}
        </TableRow>
      </TableHeader>
      <TableBody>
        {records.map((record) => (
          <TableRow key={record.id}>
            <TableCell>{formatDay(record.workDate)}</TableCell>
            {showMember && <TableCell>{record.memberName}</TableCell>}
            <TableCell>{formatTime(record.checkInAt, timeZone)}</TableCell>
            <TableCell>
              {record.checkOutAt ? formatTime(record.checkOutAt, timeZone) : 'Open'}
            </TableCell>
            <TableCell>{record.minutes === null ? '' : formatDuration(record.minutes)}</TableCell>
            <TableCell className="whitespace-normal">
              {record.source === 'admin_correction' ? `Corrected: ${record.note ?? ''}` : ''}
            </TableCell>
            {onCorrect && (
              <TableCell className="text-right">
                <Button
                  variant="outline"
                  size="sm"
                  aria-label={`Correct ${record.memberName} on ${formatDay(record.workDate)}`}
                  onClick={() => onCorrect(record)}
                >
                  Correct
                </Button>
              </TableCell>
            )}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
