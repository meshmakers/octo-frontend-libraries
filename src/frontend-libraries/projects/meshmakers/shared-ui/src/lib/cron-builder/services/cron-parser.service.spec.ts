import { CronParserService } from './cron-parser.service';
import { CronHumanizerService } from './cron-humanizer.service';

describe('CronParserService with Quartz-style expressions', () => {
  const parser = new CronParserService();
  const humanizer = new CronHumanizerService();

  it('maps "0 * * * * ?" (every minute, day of week not specified) to the minutes tab running every minute', () => {
    const schedule = parser.parse('0 * * * * ?');

    expect(schedule?.type).toBe('minutes');
    expect(schedule?.minuteInterval).toBe(1);
    expect(humanizer.toHumanReadable('0 * * * * ?')).toBe('Every minute');
  });

  it('maps "0 0/5 * * * ?" (every five minutes from minute 0) to the minutes tab running every 5 minutes', () => {
    const schedule = parser.parse('0 0/5 * * * ?');

    expect(schedule?.type).toBe('minutes');
    expect(schedule?.minuteInterval).toBe(5);
    expect(humanizer.toHumanReadable('0 0/5 * * * ?')).toBe('Every 5 minutes');
  });

  it('maps "0 0 12 ? * MON-FRI" (noon on working days) to the daily tab at 12:00:00 on weekdays', () => {
    const schedule = parser.parse('0 0 12 ? * MON-FRI');

    expect(schedule?.type).toBe('daily');
    expect(schedule?.dailyMode).toBe('weekdays');
    expect(schedule?.time).toEqual({ hour: 12, minute: 0, second: 0 });
    expect(humanizer.toHumanReadable('0 0 12 ? * MON-FRI')).toBe('At 12:00, Monday through Friday');
  });

  it('keeps the stored expression in the custom fields when it opens on a simple tab', () => {
    expect(parser.parse('0 0 12 ? * MON-FRI')?.customFields).toEqual({
      second: '0', minute: '0', hour: '12', dayOfMonth: '?', month: '*', dayOfWeek: 'MON-FRI'
    });
    expect(parser.parse('0 0/5 * * * ?')?.customFields).toEqual({
      second: '0', minute: '0/5', hour: '*', dayOfMonth: '*', month: '*', dayOfWeek: '?'
    });
  });

  it('shows an expression no simple tab can produce as custom with the stored fields unchanged', () => {
    const stored = '0 0 9-17 ? * MON-FRI';
    const schedule = parser.parse(stored);

    expect(schedule?.type).toBe('custom');
    expect(schedule?.customFields).toEqual({
      second: '0', minute: '0', hour: '9-17', dayOfMonth: '?', month: '*', dayOfWeek: 'MON-FRI'
    });
    expect(parser.generate({ type: 'custom', customFields: schedule?.customFields })).toBe(stored);
    const text = humanizer.toHumanReadable(stored);
    expect(text).toContain('between 09:00 and 17:00');
    expect(text).toContain('Monday through Friday');
  });

  it('never maps to a tab that would produce a different schedule than the stored one', () => {
    expect(parser.parse('0 0 12 * 6 *')?.type).toBe('custom');
  });

  it('still maps expressions the builder itself writes to their own tab', () => {
    expect(parser.parse('0 */5 * * * *')?.type).toBe('minutes');
    expect(parser.parse('0 0 9 * * 1-5')?.dailyMode).toBe('weekdays');
    expect(parser.parse('0 0 18 * * 5')?.type).toBe('weekly');
    expect(parser.parse('0 0 0 15 * *')?.type).toBe('monthly');
  });

  it('maps the every-1 interval the builder writes back to its own tab', () => {
    const everySecond = parser.parse('*/1 * * * * *');
    expect(everySecond?.type).toBe('seconds');
    expect(everySecond?.secondInterval).toBe(1);

    const everyHour = parser.parse('0 0 */1 * * *');
    expect(everyHour?.type).toBe('hourly');
    expect(everyHour?.hourInterval).toBe(1);
  });

  it('maps the Quartz every-1 interval "0/1" to the same tab as "*/1"', () => {
    expect(parser.parse('0/1 * * * * ?')?.type).toBe('seconds');
    expect(parser.parse('0 0/1 * * * ?')?.type).toBe('minutes');
    expect(parser.parse('0 0 0/1 * * ?')?.type).toBe('hourly');
  });
});
