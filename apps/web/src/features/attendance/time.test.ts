import { describe, expect, it } from 'vitest';
import { formatDuration, monthRange, shiftMonth, toClock, toInstant } from './time';

describe('attendance time', () => {
  it('converts between instants and organization clock times', () => {
    expect(toClock('2026-03-01T19:00:00.000Z', 'Asia/Kolkata')).toEqual({
      date: '2026-03-02',
      time: '00:30',
    });
    expect(new Date(toInstant('2026-03-02', '00:30', 'Asia/Kolkata')).toISOString()).toBe(
      '2026-03-01T19:00:00.000Z',
    );
  });

  it('knows where months end, including a leap February', () => {
    expect(monthRange('2028-02')).toEqual({ from: '2028-02-01', to: '2028-02-29' });
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
  });

  it('writes durations as hours and minutes', () => {
    expect(formatDuration(65)).toBe('1h 05m');
  });
});
