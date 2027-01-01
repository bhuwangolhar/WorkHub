import { countWorkingDays } from '@workhub/shared';
import { describe, expect, it } from 'vitest';

const weekdays = [1, 2, 3, 4, 5];
const count = (start: string, end: string, holidays: string[] = [], workingDays = weekdays) =>
  countWorkingDays(start, end, { workingDays, holidays: new Set(holidays) });

// 2 March 2026 is a Monday.
describe('countWorkingDays', () => {
  it.each([
    ['one working day', '2026-03-02', '2026-03-02', 1],
    ['one day off', '2026-03-07', '2026-03-07', 0],
    ['a weekend only', '2026-03-07', '2026-03-08', 0],
    ['Monday to Sunday', '2026-03-02', '2026-03-08', 5],
    ['Friday to Monday', '2026-03-06', '2026-03-09', 2],
    ['across a month end', '2026-03-30', '2026-04-02', 4],
    ['across a year end', '2026-12-31', '2027-01-04', 3],
    ['a leap February', '2028-02-28', '2028-03-01', 3],
    ['a normal February', '2026-02-27', '2026-03-02', 2],
    ['a whole leap year', '2028-01-01', '2028-12-31', 260],
  ])('counts %s', (_name, start, end, expected) => {
    expect(count(start, end)).toBe(expected);
  });

  it('skips holidays, and does not count one twice when it falls on a day off', () => {
    expect(count('2026-03-02', '2026-03-06', ['2026-03-04'])).toBe(4);
    expect(count('2026-03-02', '2026-03-08', ['2026-03-07'])).toBe(5);
    expect(count('2026-03-04', '2026-03-04', ['2026-03-04'])).toBe(0);
  });

  it('follows the organization week', () => {
    expect(count('2026-03-02', '2026-03-08', [], [1, 2, 3, 4, 5, 6])).toBe(6);
    expect(count('2026-03-02', '2026-03-08', [], [7, 1, 2, 3, 4])).toBe(5);
  });

  it.each([
    ['2026-03-05', '2026-03-04'],
    ['2026-02-30', '2026-03-02'],
    ['2027-02-29', '2027-03-02'],
    ['soon', '2026-03-02'],
    ['2026-01-01', '2027-06-01'],
  ])('rejects %s to %s', (start, end) => {
    expect(() => count(start, end)).toThrow(RangeError);
  });
});
