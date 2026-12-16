import { Injectable } from '@angular/core';
import { MmTranslate, injectMmT } from '../../i18n/mm-translate';
import { CRON_BUILDER_I18N_PREFIX, CronHumanizerMessages, DEFAULT_CRON_BUILDER_MESSAGES } from '../cron-builder.messages';
import cronstrue from 'cronstrue';
import 'cronstrue/locales/de.js';
import 'cronstrue/locales/en.js';

/**
 * German has no serial comma: cronstrue joins lists of three or more with the English ", and" pattern for every
 * locale ("Montag, Mittwoch, Freitag, und Samstag"), and its German texts for added ranges or days start with
 * ", und" as well. German puts no comma before "und", so every ", und " becomes " und " (AB#6082).
 */
function germanListCommas(text: string): string {
  return text.replace(/, und /g, ' und ');
}

/**
 * Service for converting cron expressions to human-readable text.
 * Supports multiple locales (EN, DE). Its own texts ("No schedule configured", "Invalid cron
 * expression") come from the host translation (`MM_TRANSLATE`, keys `MM.SHARED_UI.CRON_BUILDER.*`),
 * else English; a caller's `messages` win.
 */
@Injectable({
  providedIn: 'root'
})
export class CronHumanizerService {
  private readonly t: MmTranslate;

  constructor() {
    try {
      this.t = injectMmT();
    } catch {
      // Created with `new` outside an injection context: no host translation, English texts.
      this.t = (_key, _params, fallback) => fallback ?? '';
    }
  }

  /**
   * Convert a cron expression to human-readable text
   * @param expression The cron expression (5 or 6 fields)
   * @param locale The locale for output ('en' | 'de')
   * @param messages Optional texts for an empty or invalid expression (win over the host translation)
   * @returns Human-readable description or error message
   */
  toHumanReadable(expression: string, locale = 'en', messages?: Partial<CronHumanizerMessages>): string {
    if (!expression || expression.trim() === '') {
      return this.message('noSchedule', messages);
    }

    try {
      const normalized = this.normalizeLocale(locale);
      const text = cronstrue.toString(expression, {
        locale: normalized,
        use24HourTimeFormat: true,
        verbose: false
      });
      return normalized === 'de' ? germanListCommas(text) : text;
    } catch {
      // Return a friendly error message
      return this.message('invalidExpression', messages);
    }
  }

  /**
   * Get a detailed description with additional context
   */
  toDetailedDescription(expression: string, locale = 'en', messages?: Partial<CronHumanizerMessages>): {
    summary: string;
    frequency: string;
    timing: string;
  } {
    const summary = this.toHumanReadable(expression, locale, messages);

    if (summary === this.message('invalidExpression', messages) || summary === this.message('noSchedule', messages)) {
      return {
        summary,
        frequency: '-',
        timing: '-'
      };
    }

    // Try to extract frequency and timing from the expression
    const parts = expression.trim().split(/\s+/);
    let frequency = 'Custom';
    let timing = '-';

    if (parts.length >= 5) {
      const [second, minute, hour, dayOfMonth, , dayOfWeek] = parts;

      // Determine frequency
      if (second.includes('/')) {
        frequency = 'Every few seconds';
      } else if (minute.includes('/')) {
        frequency = 'Every few minutes';
      } else if (hour.includes('/')) {
        frequency = 'Hourly';
      } else if (dayOfMonth !== '*' && dayOfWeek === '*') {
        frequency = 'Monthly';
      } else if (dayOfWeek !== '*') {
        if (dayOfWeek === '1-5') {
          frequency = 'Weekdays';
        } else if (dayOfWeek === '0,6' || dayOfWeek === '6,0') {
          frequency = 'Weekends';
        } else {
          frequency = 'Weekly';
        }
      } else {
        frequency = 'Daily';
      }

      // Determine timing
      const hourNum = parseInt(hour, 10);
      const minuteNum = parseInt(minute, 10);
      if (!isNaN(hourNum) && !isNaN(minuteNum)) {
        timing = `${hourNum.toString().padStart(2, '0')}:${minuteNum.toString().padStart(2, '0')}`;
      } else if (hour.includes('/')) {
        timing = 'Recurring';
      }
    }

    return { summary, frequency, timing };
  }

  /**
   * Check if a locale is supported
   */
  isLocaleSupported(locale: string): boolean {
    const supported = ['en', 'de'];
    return supported.includes(this.normalizeLocale(locale));
  }

  /**
   * Get list of supported locales
   */
  getSupportedLocales(): { code: string; name: string }[] {
    return [
      { code: 'en', name: 'English' },
      { code: 'de', name: 'German' }
    ];
  }

  private message(member: keyof CronHumanizerMessages, messages?: Partial<CronHumanizerMessages>): string {
    return messages?.[member] || this.t(`${CRON_BUILDER_I18N_PREFIX}.${member}`, null, DEFAULT_CRON_BUILDER_MESSAGES[member]);
  }

  private normalizeLocale(locale: string): string {
    const normalized = locale.toLowerCase().split('-')[0];
    // Default to English if locale not supported
    return ['en', 'de'].includes(normalized) ? normalized : 'en';
  }
}
