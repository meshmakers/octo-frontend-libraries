/**
 * Largest page the OctoMesh asset repository serves (AB#8793): its page-size guard refuses a
 * runtime query whose `first` is above this value, a query that selects `items` without
 * `first`, and a key lookup by more `rtIds` than this. Every library caller that reads runtime
 * entities pages with at most this many rows per request.
 */
export const QUERY_PAGE_LIMIT = 1000;

/** `requested` bounded to `1..QUERY_PAGE_LIMIT`; a missing or invalid value gives the limit. */
export function clampPageSize(requested: number | null | undefined): number {
  const size = Math.floor(Number(requested));
  if (!Number.isFinite(size) || size < 1) {
    return QUERY_PAGE_LIMIT;
  }
  return Math.min(size, QUERY_PAGE_LIMIT);
}

/**
 * Splits `items` into blocks of at most `size` entries (default {@link QUERY_PAGE_LIMIT}), in
 * their original order — for an `rtId IN` filter or an `rtIds` lookup over more ids than one
 * request may carry.
 */
export function chunkForQuery<T>(items: readonly T[], size: number = QUERY_PAGE_LIMIT): T[][] {
  if (!Number.isInteger(size) || size < 1) {
    throw new RangeError(`chunk size must be a positive integer, got ${size}`);
  }
  const blocks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    blocks.push(items.slice(i, i + size));
  }
  return blocks;
}
