/**
 * The members of a (partial) messages object that carry a text. A host's `liveMessages` object
 * answers `undefined` for a key without translation; spreading it over the English defaults would
 * erase them, so callers spread `definedMessages(source)` instead. Reads every getter once, i.e.
 * the texts of the language active right now. Internal helper, not exported from the package.
 */
export function definedMessages<T extends object>(messages: Partial<T> | null | undefined): Partial<T> {
  const result: Partial<T> = {};
  if (!messages) {
    return result;
  }
  for (const key of Object.keys(messages) as (keyof T)[]) {
    const value = messages[key];
    if (value !== undefined && value !== null && (value as unknown) !== '') {
      result[key] = value;
    }
  }
  return result;
}
