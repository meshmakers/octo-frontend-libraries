import { CronHumanizerService } from './cron-humanizer.service';

describe('CronHumanizerService list punctuation (AB#6082)', () => {
  const humanizer = new CronHumanizerService();

  describe('German: no comma before "und"', () => {
    it('joins two days with "und"', () => {
      expect(humanizer.toHumanReadable('0 0 9 ? * MON,FRI', 'de')).toBe('Um 09:00, nur jeden Montag und Freitag');
    });

    it('joins three or more days without a comma before "und"', () => {
      expect(humanizer.toHumanReadable('0 0 9 ? * MON,WED,SAT', 'de')).toBe('Um 09:00, nur jeden Montag, Mittwoch und Samstag');
      expect(humanizer.toHumanReadable('0 0 9 ? * MON,WED,FRI,SAT', 'de')).toBe(
        'Um 09:00, nur jeden Montag, Mittwoch, Freitag und Samstag');
    });

    it('joins days of the month, minutes and months the same way', () => {
      expect(humanizer.toHumanReadable('0 0 9 1,15 * ?', 'de')).toBe('Um 09:00, an Tag 1 und 15 des Monats');
      expect(humanizer.toHumanReadable('0 0 9 1,15,20 * ?', 'de')).toBe('Um 09:00, an Tag 1, 15 und 20 des Monats');
      expect(humanizer.toHumanReadable('0 0,15,30 * * * ?', 'de')).toBe('Bei Minute 0, 15 und 30');
      expect(humanizer.toHumanReadable('0 0 9 ? JAN,MAR,MAY *', 'de-AT')).toBe('Um 09:00, nur im Januar, März und Mai');
    });

    it('keeps the comma that separates the parts of the description', () => {
      expect(humanizer.toHumanReadable('0 0 12 ? * MON-FRI', 'de')).toContain('Um 12:00, ');
    });
  });

  describe('English keeps the serial comma', () => {
    it('joins two days with "and"', () => {
      expect(humanizer.toHumanReadable('0 0 9 ? * MON,FRI', 'en')).toBe('At 09:00, only on Monday and Friday');
    });

    it('joins three or more items with ", and"', () => {
      expect(humanizer.toHumanReadable('0 0 9 ? * MON,WED,SAT', 'en')).toBe('At 09:00, only on Monday, Wednesday, and Saturday');
      expect(humanizer.toHumanReadable('0 0 9 1,15,20 * ?', 'en')).toBe('At 09:00, on day 1, 15, and 20 of the month');
    });
  });
});
