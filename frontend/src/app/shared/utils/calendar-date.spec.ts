import { parseCalendarDate, toCalendarDateString } from './calendar-date';

describe('calendar date helpers', () => {
  it('preserves the calendar day when reading the API date representation', () => {
    const date = parseCalendarDate('2026-01-01T00:00:00.000Z');

    expect(date.getFullYear()).toBe(2026);
    expect(date.getMonth()).toBe(0);
    expect(date.getDate()).toBe(1);
  });

  it('serializes a local date without shifting it across UTC boundaries', () => {
    expect(toCalendarDateString(new Date(2026, 0, 1))).toBe('2026-01-01');
  });
});
