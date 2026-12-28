/**
 * Calendar days of MeshBoard `date` variables.
 *
 * A `date` variable stores a calendar day as `yyyy-MM-dd`, without time and zone. The day is the one the user sees
 * in the browser's local time zone: `toISOString()` would give the UTC day, which is the day before for a local
 * midnight east of UTC, and `new Date('yyyy-MM-dd')` reads the text as UTC midnight, which is the day before west of
 * UTC.
 */

const DATE_KEY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** The local calendar day of `date` as `yyyy-MM-dd`. */
export function toLocalDateKey(date: Date): string {
  const year = date.getFullYear().toString().padStart(4, '0');
  const month = (date.getMonth() + 1).toString().padStart(2, '0');
  const day = date.getDate().toString().padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Local midnight of a stored `yyyy-MM-dd` day, for a date picker. Any other text is read by `Date` as before
 * (a value stored with a time). Returns `null` for an empty or invalid value.
 */
export function parseLocalDateKey(value: string | null | undefined): Date | null {
  if (!value) return null;
  const match = DATE_KEY.exec(value);
  const date = match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : new Date(value);
  return isNaN(date.getTime()) ? null : date;
}
