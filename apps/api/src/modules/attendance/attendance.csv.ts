import type { AttendanceReportResponse } from '@workhub/shared';
import { stringify } from 'csv-stringify';
import type { Response } from 'express';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const columns = [
  { key: 'memberName', header: 'Member' },
  { key: 'daysPresent', header: 'Days present' },
  { key: 'daysCompleted', header: 'Days completed' },
  { key: 'totalHours', header: 'Total hours' },
  { key: 'longSessions', header: 'Sessions over 16 hours' },
];

export async function streamReportCsv(
  res: Response,
  report: AttendanceReportResponse,
): Promise<void> {
  res.attachment(`attendance-${report.month}.csv`);
  res.type('text/csv; charset=utf-8');

  const rows = report.items.map((item) => ({
    ...item,
    totalHours: (item.totalMinutes / 60).toFixed(2),
  }));
  const csv = stringify({
    header: true,
    columns,
    // Lets Excel read non-English names as UTF-8.
    bom: true,
    // A name starting with =, +, - or @ must not run as a spreadsheet formula.
    escape_formulas: true,
  });

  try {
    await pipeline(Readable.from(rows), csv, res);
  } catch (error) {
    // The person cancelled the download: nothing is wrong on this side.
    if ((error as NodeJS.ErrnoException).code !== 'ERR_STREAM_PREMATURE_CLOSE') throw error;
  }
}
