import { TZDate } from '@date-fns/tz';

// Everything here reads and writes clock times in the organization's time zone, whatever the
// browser's own zone is.

export const formatTime = (instant: string, timeZone: string) =>
  new Intl.DateTimeFormat('en-IN', { timeStyle: 'short', timeZone }).format(new Date(instant));

export const formatDay = (day: string) =>
  new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(day));

export const formatMonth = (month: string) =>
  new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${month}-01`),
  );

export const formatDuration = (minutes: number) =>
  `${String(Math.floor(minutes / 60))}h ${String(minutes % 60).padStart(2, '0')}m`;

/** "YYYY-MM-DD" and "HH:mm" of an instant. */
export function toClock(instant: string, timeZone: string): { date: string; time: string } {
  const iso = new TZDate(new Date(instant).getTime(), timeZone).toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
}

/** The instant at which the organization's clocks show this date and time. */
export function toInstant(date: string, time: string, timeZone: string): string {
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number);
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  return new TZDate(year, month - 1, day, hours, minutes, timeZone).toISOString();
}

export const currentMonth = (timeZone: string) =>
  toClock(new Date().toISOString(), timeZone).date.slice(0, 7);

export function shiftDate(date: string, days: number): string {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next.toISOString().slice(0, 10);
}

export function shiftMonth(month: string, months: number): string {
  const next = new Date(`${month}-01`);
  next.setUTCMonth(next.getUTCMonth() + months);
  return next.toISOString().slice(0, 7);
}

export const monthRange = (month: string) => ({
  from: `${month}-01`,
  to: shiftDate(`${shiftMonth(month, 1)}-01`, -1),
});
