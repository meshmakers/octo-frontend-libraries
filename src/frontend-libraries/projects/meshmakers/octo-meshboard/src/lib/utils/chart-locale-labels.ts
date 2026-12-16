/**
 * Chart label callbacks in the host format locale (AB#11195).
 *
 * Kendo chart format strings (`{0:n0}`) and the default axis labels format through Kendo's
 * `IntlService`. That service does not follow `MM_FORMAT_LOCALE`: every Kendo category axis item
 * (`kendo-chart-category-axis-item`, `kendo-chart-x-axis-item`) sets the shared root
 * `CldrIntlService.localeId` back to Angular's `LOCALE_ID` when it is created (kendo-angular-charts
 * 24.x), and a host with a fixed bootstrap `LOCALE_ID` (the Studio: `de-AT`) never sees that reset.
 * The widgets therefore format chart labels themselves through `content` callbacks, but only when the
 * host provides `MM_FORMAT_LOCALE`; without it the earlier Kendo output stays unchanged.
 *
 * Kendo calls a `content` callback only when it draws, and redraws for a changed input, so a widget
 * builds these callbacks in a `computed` that reads the format locale: a live switch hands Kendo a
 * new callback and the labels redraw without reloading the data.
 */

/** A Kendo label callback argument: the point or axis value. */
export interface ChartLabelArgs {
  value: unknown;
}

/**
 * Value axis labels: the number with grouping in `locale` (`500 000` de-AT, `500,000` en-US). Up to
 * six fraction digits, so small axis steps (`0.25`) stay readable; Kendo already rounds the axis
 * values to their step. A value that is not a finite number is shown as Kendo would (`String`).
 */
export function chartAxisNumberLabel(locale: string): (e: ChartLabelArgs) => string {
  const format = new Intl.NumberFormat(locale, { maximumFractionDigits: 6 });
  return (e) => (typeof e.value === 'number' && Number.isFinite(e.value) ? format.format(e.value) : String(e.value ?? ''));
}

/**
 * Data labels with Kendo's `{0:n0}` meaning in `locale`: rounded to an integer, grouped, plus the
 * configured suffix (`1 234 567 kWh` de-AT, `1,234,567 kWh` en-US). No value draws no text.
 */
export function chartIntegerDataLabel(locale: string, suffix: string): (e: ChartLabelArgs) => string {
  const format = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
  return (e) => (typeof e.value === 'number' && Number.isFinite(e.value) ? `${format.format(e.value)}${suffix}` : '');
}

const DAY_CATEGORY = /^(\d{4})-(\d{2})-(\d{2})(?:\s(.+))?$/;

/**
 * Heatmap day axis category (`2026-12-16`, or `2026-03-08 00-15` for sub-hour buckets) in `locale`:
 * a day as a short date (`16.12.26` de-AT, `12/16/26` en-US), a sub-hour bucket as day and month
 * plus its unchanged bucket part (`08.03. 00-15`, `03/08 00-15`). The category is already a calendar
 * day, so it is formatted in UTC and never shifts. Any other text stays as it is.
 */
export function heatmapDayLabel(value: string, locale: string): string {
  const match = DAY_CATEGORY.exec(value);
  if (!match) {
    return value;
  }
  const month = Number(match[2]) - 1;
  const dayOfMonth = Number(match[3]);
  const date = new Date(Date.UTC(Number(match[1]), month, dayOfMonth));
  if (date.getUTCMonth() !== month || date.getUTCDate() !== dayOfMonth) {
    return value;
  }
  if (match[4] === undefined) {
    return new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeZone: 'UTC' }).format(date);
  }
  const day = new Intl.DateTimeFormat(locale, { day: '2-digit', month: '2-digit', timeZone: 'UTC' }).format(date);
  return `${day} ${match[4]}`;
}
