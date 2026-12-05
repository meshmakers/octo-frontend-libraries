/** Longest error detail the type selectors show; the full error goes to the console. */
export const MAX_CK_TYPE_LOAD_ERROR_DETAIL_LENGTH = 200;

/**
 * The text a type selector shows for a failed type query: the message template with `{0}` replaced by the error
 * detail on one line, cut to {@link MAX_CK_TYPE_LOAD_ERROR_DETAIL_LENGTH} characters. A replacer function inserts the
 * detail, so `$&` or `$1` in a server message stays literal text. The text is rendered by interpolation, never as HTML.
 */
export function formatCkTypeLoadError(template: string, error: unknown): string {
  const raw = error instanceof Error && error.message ? error.message : String(error);
  const oneLine = raw.replace(/\s+/g, ' ').trim();
  const detail =
    oneLine.length > MAX_CK_TYPE_LOAD_ERROR_DETAIL_LENGTH
      ? `${oneLine.substring(0, MAX_CK_TYPE_LOAD_ERROR_DETAIL_LENGTH)}…`
      : oneLine;
  return template.replace('{0}', () => detail);
}
