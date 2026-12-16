import {
  CRON_PRESET_DEFINITIONS, CronPreset, CronPresetDefinition, DropdownOption, HOUR_INTERVAL_VALUES, MINUTE_INTERVAL_VALUES,
  SECOND_INTERVAL_VALUES, Weekday
} from './cron-builder.models';
import { MmTranslate } from '../i18n/mm-translate';

/** Namespace of the cron builder's translation keys in `shared-ui/i18n/<lang>.json`. */
export const CRON_BUILDER_I18N_PREFIX = 'MM.SHARED_UI.CRON_BUILDER';

/**
 * English defaults of every text of `mm-cron-builder` and of the cron humanizer / parser messages
 * (mirrored in `shared-ui/i18n/en.json` under `MM.SHARED_UI.CRON_BUILDER.*`). Placeholders use single
 * braces (`{n}`, `{count}`). Preset texts are keyed by the camel-cased preset id
 * (`every-5-minutes` -> `presetEvery5Minutes` / `presetEvery5MinutesHint`).
 */
export const DEFAULT_CRON_BUILDER_MESSAGES = {
  cronExpression: 'Cron Expression',
  copied: 'Copied!',
  copyToClipboard: 'Copy to clipboard',
  quickSelect: 'Quick Select',
  tabSeconds: 'Seconds',
  tabMinutes: 'Minutes',
  tabHourly: 'Hourly',
  tabDaily: 'Daily',
  tabWeekly: 'Weekly',
  tabMonthly: 'Monthly',
  tabCustom: 'Custom',
  runEvery: 'Run every',
  generates: 'Generates:',
  atMinute: 'At minute',
  minuteSecondHint: '(mm:ss)',
  at: 'At',
  on: 'On',
  everyDay: 'Every day',
  weekdays: 'Weekdays',
  weekends: 'Weekends',
  specificDays: 'Specific days',
  onDays: 'On days',
  specificDay: 'Specific day',
  relativeDay: 'Relative day',
  onDay: 'On day',
  onThe: 'On the',
  ofEveryMonth: 'of every month',
  fieldSecond: 'Second',
  fieldMinute: 'Minute',
  fieldHour: 'Hour',
  fieldDay: 'Day',
  fieldMonth: 'Month',
  fieldWeekday: 'Weekday',
  weekdayHint: '0-6 (Sun-Sat)',
  syntaxReference: 'Syntax Reference',
  syntaxAny: 'any',
  syntaxEveryN: 'every N',
  syntaxRange: 'range',
  syntaxList: 'list',
  nextExecutions: 'Next Executions',
  everySecond: 'Every second',
  everyNSeconds: 'Every {n} seconds',
  everyMinute: 'Every minute',
  everyNMinutes: 'Every {n} minutes',
  everyHour: 'Every hour',
  everyNHours: 'Every {n} hours',
  sunday: 'Sunday',
  monday: 'Monday',
  tuesday: 'Tuesday',
  wednesday: 'Wednesday',
  thursday: 'Thursday',
  friday: 'Friday',
  saturday: 'Saturday',
  sundayShort: 'Sun',
  mondayShort: 'Mon',
  tuesdayShort: 'Tue',
  wednesdayShort: 'Wed',
  thursdayShort: 'Thu',
  fridayShort: 'Fri',
  saturdayShort: 'Sat',
  weekFirst: 'First',
  weekSecond: 'Second',
  weekThird: 'Third',
  weekFourth: 'Fourth',
  weekLast: 'Last',
  noSchedule: 'No schedule configured',
  invalidExpression: 'Invalid cron expression',
  expressionRequired: 'Cron expression is required',
  expectedSixFields: 'Expected 6 fields (second minute hour day month weekday), got {count}',
  valueOutOfRange: 'Value {value} is outside the allowed range {min}-{max}',
  rangeOutOfRange: 'Range {range} is outside the allowed range {min}-{max}',
  invalidCharacters: 'Invalid characters: {value}',
  presetEveryMinute: 'Every minute',
  presetEveryMinuteHint: 'Runs every minute',
  presetEvery5Minutes: 'Every 5 minutes',
  presetEvery5MinutesHint: 'Runs every 5 minutes',
  presetEvery15Minutes: 'Every 15 minutes',
  presetEvery15MinutesHint: 'Runs every 15 minutes',
  presetEvery30Minutes: 'Every 30 minutes',
  presetEvery30MinutesHint: 'Runs every 30 minutes',
  presetEveryHour: 'Every hour',
  presetEveryHourHint: 'Runs at the start of every hour',
  presetEvery2Hours: 'Every 2 hours',
  presetEvery2HoursHint: 'Runs every 2 hours',
  presetEvery6Hours: 'Every 6 hours',
  presetEvery6HoursHint: 'Runs every 6 hours',
  presetDailyMidnight: 'Daily at midnight',
  presetDailyMidnightHint: 'Runs every day at 00:00',
  presetDaily9am: 'Daily at 9 AM',
  presetDaily9amHint: 'Runs every day at 09:00',
  presetDaily6pm: 'Daily at 6 PM',
  presetDaily6pmHint: 'Runs every day at 18:00',
  presetWeekdays9am: 'Weekdays at 9 AM',
  presetWeekdays9amHint: 'Runs Monday-Friday at 09:00',
  presetWeeklyMonday: 'Weekly on Monday',
  presetWeeklyMondayHint: 'Runs every Monday at 09:00',
  presetWeeklyFriday: 'Weekly on Friday',
  presetWeeklyFridayHint: 'Runs every Friday at 18:00',
  presetMonthly1st: 'Monthly on 1st',
  presetMonthly1stHint: 'Runs on the 1st of every month at 00:00',
  presetMonthly15th: 'Monthly on 15th',
  presetMonthly15thHint: 'Runs on the 15th of every month at 00:00',
  presetMonthlyLastDay: 'Last day of month',
  presetMonthlyLastDayHint: 'Runs on the last day of every month',
};

/** The texts of the cron builder, humanizer and parser messages. */
export type CronBuilderMessages = { [K in keyof typeof DEFAULT_CRON_BUILDER_MESSAGES]: string };

/** The messages the humanizer uses (a subset of {@link CronBuilderMessages}). */
export type CronHumanizerMessages = Pick<CronBuilderMessages, 'noSchedule' | 'invalidExpression'>;

/** The messages of {@link CronParserService.validate} (a subset of {@link CronBuilderMessages}). */
export type CronParserMessages = Pick<CronBuilderMessages,
  'expressionRequired' | 'expectedSixFields' | 'invalidExpression' | 'valueOutOfRange' | 'rangeOutOfRange' | 'invalidCharacters'>;

/** The cron builder texts in the host language: `MM_TRANSLATE` per key, else the English default. */
export function translateCronBuilderMessages(t: MmTranslate): CronBuilderMessages {
  const out = { ...DEFAULT_CRON_BUILDER_MESSAGES } as Record<string, string>;
  for (const [member, text] of Object.entries(DEFAULT_CRON_BUILDER_MESSAGES)) {
    out[member] = t(`${CRON_BUILDER_I18N_PREFIX}.${member}`, null, text);
  }
  return out as CronBuilderMessages;
}

/** Overlays the defined members of a host's `messages` on top of `base`. */
export function withCronBuilderOverrides(base: CronBuilderMessages, overrides: Partial<CronBuilderMessages> | null | undefined): CronBuilderMessages {
  if (!overrides) {
    return base;
  }
  const defined = Object.fromEntries(Object.entries(overrides).filter(([, value]) => typeof value === 'string' && value !== ''));
  return { ...base, ...defined } as CronBuilderMessages;
}

/** Replaces `{name}` placeholders of a cron builder message; unknown placeholders stay. */
export function formatCronMessage(text: string, values: Readonly<Record<string, string | number>>): string {
  return text.replace(/\{(\w+)\}/g, (match, key: string) =>
    Object.prototype.hasOwnProperty.call(values, key) ? String(values[key]) : match);
}

/** The member base of a preset (`every-5-minutes` -> `presetEvery5Minutes`). */
export function cronPresetMessageKey(id: string): string {
  return 'preset' + id.split('-').map(part => part.charAt(0).toUpperCase() + part.slice(1)).join('');
}

/**
 * A preset with its label and description in the given texts. A host preset with texts of its own keeps them
 * when the table has no entry for its id; a definition without texts falls back to its id.
 */
export function localizeCronPreset(preset: CronPreset | CronPresetDefinition, texts: CronBuilderMessages): CronPreset {
  const table = texts as Record<string, string>;
  const key = cronPresetMessageKey(preset.id);
  const own = preset as Partial<CronPreset>;
  return {
    ...preset,
    label: table[key] ?? own.label ?? preset.id,
    description: table[`${key}Hint`] ?? own.description ?? ''
  };
}

/** All built-in presets in the given texts. */
export function localizedCronPresets(texts: CronBuilderMessages): CronPreset[] {
  return CRON_PRESET_DEFINITIONS.map(preset => localizeCronPreset(preset, texts));
}

function intervalOptions(values: readonly number[], one: string, many: string): DropdownOption<number>[] {
  return values.map(value => ({ value, label: value === 1 ? one : formatCronMessage(many, { n: value }) }));
}

/** The interval and day options of the builder in the given texts (same values as the exported English constants). */
export function localizedCronOptions(texts: CronBuilderMessages): {
  secondIntervals: DropdownOption<number>[];
  minuteIntervals: DropdownOption<number>[];
  hourIntervals: DropdownOption<number>[];
  weekdays: DropdownOption<Weekday>[];
  weekdayAbbreviations: DropdownOption<Weekday>[];
  relativeWeeks: DropdownOption<string>[];
} {
  const days: Weekday[] = [0, 1, 2, 3, 4, 5, 6];
  const names = [texts.sunday, texts.monday, texts.tuesday, texts.wednesday, texts.thursday, texts.friday, texts.saturday];
  const shortNames = [texts.sundayShort, texts.mondayShort, texts.tuesdayShort, texts.wednesdayShort, texts.thursdayShort,
    texts.fridayShort, texts.saturdayShort];
  return {
    secondIntervals: intervalOptions(SECOND_INTERVAL_VALUES, texts.everySecond, texts.everyNSeconds),
    minuteIntervals: intervalOptions(MINUTE_INTERVAL_VALUES, texts.everyMinute, texts.everyNMinutes),
    hourIntervals: intervalOptions(HOUR_INTERVAL_VALUES, texts.everyHour, texts.everyNHours),
    weekdays: days.map(value => ({ value, label: names[value] })),
    weekdayAbbreviations: days.map(value => ({ value, label: shortNames[value] })),
    relativeWeeks: [
      { value: 'first', label: texts.weekFirst },
      { value: 'second', label: texts.weekSecond },
      { value: 'third', label: texts.weekThird },
      { value: 'fourth', label: texts.weekFourth },
      { value: 'last', label: texts.weekLast }
    ]
  };
}

// English lists of earlier versions, kept as public API. They are built from DEFAULT_CRON_BUILDER_MESSAGES, so the
// English texts have one source; the component shows `localizedCronPresets` / `localizedCronOptions` in the host language.
const ENGLISH_OPTIONS = localizedCronOptions(DEFAULT_CRON_BUILDER_MESSAGES);

/** The built-in presets with their English texts. */
export const CRON_PRESETS: CronPreset[] = localizedCronPresets(DEFAULT_CRON_BUILDER_MESSAGES);
/** Second intervals with English labels. */
export const SECOND_INTERVALS: DropdownOption<number>[] = ENGLISH_OPTIONS.secondIntervals;
/** Minute intervals with English labels. */
export const MINUTE_INTERVALS: DropdownOption<number>[] = ENGLISH_OPTIONS.minuteIntervals;
/** Hour intervals with English labels. */
export const HOUR_INTERVALS: DropdownOption<number>[] = ENGLISH_OPTIONS.hourIntervals;
/** Weekdays (0 = Sunday) with English names. */
export const WEEKDAYS: DropdownOption<Weekday>[] = ENGLISH_OPTIONS.weekdays;
/** Weekdays (0 = Sunday) with English abbreviations. */
export const WEEKDAY_ABBREVIATIONS: DropdownOption<Weekday>[] = ENGLISH_OPTIONS.weekdayAbbreviations;
/** Relative weeks of the monthly tab with English labels. */
export const RELATIVE_WEEKS: DropdownOption<string>[] = ENGLISH_OPTIONS.relativeWeeks;
