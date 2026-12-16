/**
 * Cron Expression Builder - Type definitions and models
 * Supports 6-field cron format: second minute hour day month weekday
 */

export type ScheduleType = 'seconds' | 'minutes' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'custom';

export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = Sunday, 6 = Saturday

export interface CronBuilderConfig {
  /** Show preset quick-select buttons */
  showPresets?: boolean;
  /** Show human-readable description of the cron expression */
  showHumanReadable?: boolean;
  /** Show next execution times */
  showNextExecutions?: boolean;
  /** Number of next executions to show (default: 3) */
  maxNextExecutions?: number;
  /** Show copy to clipboard button */
  showCopyButton?: boolean;
  /** Allow custom/advanced tab for direct cron editing */
  allowCustom?: boolean;
  /** Schedule types offered as tabs; all when omitted */
  scheduleTypes?: readonly ScheduleType[];
  /** Default schedule type to show */
  defaultScheduleType?: ScheduleType;
  /** Locale for human-readable output ('en' | 'de') */
  locale?: string;
}

export const DEFAULT_CRON_BUILDER_CONFIG: CronBuilderConfig = {
  showPresets: true,
  showHumanReadable: true,
  showNextExecutions: true,
  maxNextExecutions: 3,
  showCopyButton: true,
  allowCustom: true,
  defaultScheduleType: 'daily',
  locale: 'en'
};

export interface CronSchedule {
  type: ScheduleType;
  /** For seconds tab: interval in seconds */
  secondInterval?: number;
  /** For minutes tab: interval in minutes */
  minuteInterval?: number;
  /** For hourly tab */
  hourInterval?: number;
  hourMinute?: number;
  hourSecond?: number;
  /** For daily/weekly tab */
  time?: { hour: number; minute: number; second: number };
  /** For daily tab: 'every' | 'weekdays' | 'weekends' | 'specific' */
  dailyMode?: 'every' | 'weekdays' | 'weekends' | 'specific';
  /** For weekly/daily specific: selected days (0-6, 0=Sunday) */
  selectedDays?: Weekday[];
  /** For monthly tab */
  monthlyMode?: 'specific' | 'relative';
  dayOfMonth?: number;
  relativeWeek?: 'first' | 'second' | 'third' | 'fourth' | 'last';
  relativeDay?: Weekday;
  /** For custom tab: raw cron fields */
  customFields?: CronFields;
}

export interface CronFields {
  second: string;
  minute: string;
  hour: string;
  dayOfMonth: string;
  month: string;
  dayOfWeek: string;
}

export interface CronValidationResult {
  isValid: boolean;
  error?: string;
  /** The cron parser's own (English) message when `error` comes from the parser. */
  detail?: string;
  errorField?: keyof CronFields;
}

export interface CronPreset {
  id: string;
  label: string;
  description: string;
  expression: string;
  category?: 'frequent' | 'hourly' | 'daily' | 'weekly' | 'monthly';
}

/** A built-in preset without its texts (label and description come from the cron builder messages). */
export type CronPresetDefinition = Omit<CronPreset, 'label' | 'description'>;

/**
 * The built-in presets: id, expression and category. Their texts live in `DEFAULT_CRON_BUILDER_MESSAGES`
 * (`presetEvery5Minutes` / `presetEvery5MinutesHint`, see `cronPresetMessageKey`); `CRON_PRESETS` in
 * `cron-builder.messages.ts` is the English list built from both.
 */
export const CRON_PRESET_DEFINITIONS: readonly CronPresetDefinition[] = [
  // Frequent
  { id: 'every-minute', expression: '0 * * * * *', category: 'frequent' },
  { id: 'every-5-minutes', expression: '0 */5 * * * *', category: 'frequent' },
  { id: 'every-15-minutes', expression: '0 */15 * * * *', category: 'frequent' },
  { id: 'every-30-minutes', expression: '0 */30 * * * *', category: 'frequent' },
  // Hourly
  { id: 'every-hour', expression: '0 0 * * * *', category: 'hourly' },
  { id: 'every-2-hours', expression: '0 0 */2 * * *', category: 'hourly' },
  { id: 'every-6-hours', expression: '0 0 */6 * * *', category: 'hourly' },
  // Daily
  { id: 'daily-midnight', expression: '0 0 0 * * *', category: 'daily' },
  { id: 'daily-9am', expression: '0 0 9 * * *', category: 'daily' },
  { id: 'daily-6pm', expression: '0 0 18 * * *', category: 'daily' },
  // Weekly
  { id: 'weekdays-9am', expression: '0 0 9 * * 1-5', category: 'weekly' },
  { id: 'weekly-monday', expression: '0 0 9 * * 1', category: 'weekly' },
  { id: 'weekly-friday', expression: '0 0 18 * * 5', category: 'weekly' },
  // Monthly
  { id: 'monthly-1st', expression: '0 0 0 1 * *', category: 'monthly' },
  { id: 'monthly-15th', expression: '0 0 0 15 * *', category: 'monthly' },
  { id: 'monthly-last-day', expression: '0 0 0 L * *', category: 'monthly' }
];

export interface DropdownOption<T = string | number> {
  value: T;
  label: string;
}

/** Interval values of the seconds, minutes and hours tabs (labels: `localizedCronOptions`). */
export const SECOND_INTERVAL_VALUES: readonly number[] = [1, 2, 5, 10, 15, 20, 30];
export const MINUTE_INTERVAL_VALUES: readonly number[] = [1, 2, 5, 10, 15, 20, 30];
export const HOUR_INTERVAL_VALUES: readonly number[] = [1, 2, 3, 4, 6, 8, 12];

/** Generate options for hours (0-23) */
export function generateHourOptions(): DropdownOption<number>[] {
  return Array.from({ length: 24 }, (_, i) => ({
    value: i,
    label: i.toString().padStart(2, '0')
  }));
}

/** Generate options for minutes/seconds (0-59) */
export function generateMinuteOptions(): DropdownOption<number>[] {
  return Array.from({ length: 60 }, (_, i) => ({
    value: i,
    label: i.toString().padStart(2, '0')
  }));
}

/** Generate options for day of month (1-31) */
export function generateDayOfMonthOptions(): DropdownOption<number>[] {
  return Array.from({ length: 31 }, (_, i) => ({
    value: i + 1,
    label: (i + 1).toString()
  }));
}
