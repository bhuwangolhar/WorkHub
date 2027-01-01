/** Calendar dates as "YYYY-MM-DD". All arithmetic is in UTC, so no clock change can shift a day. */
const DAY_MS = 24 * 60 * 60 * 1000;
export const MAX_RANGE_DAYS = 366;

function toUtc(date: string): number {
  const time = Date.parse(`${date}T00:00:00Z`);
  // Date.parse accepts 30 February and rolls it over, so compare what comes back.
  if (Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== date) {
    throw new RangeError(`Not a calendar date: ${date}`);
  }
  return time;
}

export interface WorkingCalendar {
  /** ISO weekdays that are worked: 1 is Monday, 7 is Sunday. */
  workingDays: readonly number[];
  holidays: ReadonlySet<string>;
}

/**
 * The days from `start` to `end`, both included, that are working weekdays and not holidays.
 * A holiday that falls on a day off changes nothing.
 */
export function countWorkingDays(start: string, end: string, calendar: WorkingCalendar): number {
  const first = toUtc(start);
  const last = toUtc(end);
  if (last < first) throw new RangeError('The end date is before the start date');
  if ((last - first) / DAY_MS >= MAX_RANGE_DAYS) throw new RangeError('The range is too long');

  const worked = new Set(calendar.workingDays);
  let count = 0;
  for (let time = first; time <= last; time += DAY_MS) {
    const day = new Date(time);
    const isoWeekday = day.getUTCDay() || 7;
    if (worked.has(isoWeekday) && !calendar.holidays.has(day.toISOString().slice(0, 10))) {
      count += 1;
    }
  }
  return count;
}
