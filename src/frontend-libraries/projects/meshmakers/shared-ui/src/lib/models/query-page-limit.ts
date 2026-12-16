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

/** One page of a connection as a paged query selects it (`items` plus `pageInfo`). */
export interface QueryConnectionPage<T> {
  items?: (T | null | undefined)[] | null;
  pageInfo?: { hasNextPage?: boolean | null; endCursor?: string | null } | null;
}

/**
 * The rejection of {@link readAllPages} when a list cannot be read completely (lost connection, no new cursor,
 * page limit). `message` is an English developer diagnostic for logs and is never shown in the UI: a caller that
 * shows an error to the user checks `instanceof PagedReadIncompleteError` and shows its own translated text
 * (AB#6082 M8b; the MeshBoard widgets show their translated "load failed" texts).
 */
export class PagedReadIncompleteError extends Error {
  constructor(
    message: string,
    /** Rows read before the read stopped. */
    readonly rows: number,
  ) {
    super(message);
    this.name = 'PagedReadIncompleteError';
  }
}

/** Upper bound of pages {@link readAllPages} reads (1000 pages of 1000 rows). */
export const MAX_QUERY_PAGES = 1000;

/**
 * Reads every page of a connection: `fetchPage(after)` returns one page (request it with
 * `first` at most {@link QUERY_PAGE_LIMIT}); the next page starts after its `endCursor` while
 * `hasNextPage` is true (AB#8913, AB#9825). A failing page rejects - never a partial list.
 * A missing first connection is an empty list; a missing connection on a later page, a page
 * that says there is more without a cursor or with the cursor it was asked after, and more than
 * {@link MAX_QUERY_PAGES} pages reject as well.
 */
export async function readAllPages<T>(
  fetchPage: (after: string | null) => Promise<QueryConnectionPage<T> | null | undefined>,
): Promise<T[]> {
  const items: T[] = [];
  let after: string | null = null;
  for (let page = 0; page < MAX_QUERY_PAGES; page++) {
    const connection = await fetchPage(after);
    if (!connection && page > 0) {
      // i18n-raw-ok: developer diagnostic (PagedReadIncompleteError); UI callers show their own translated text
      throw new PagedReadIncompleteError(`Paged read lost its connection after ${items.length} rows; the list would be incomplete.`, items.length);
    }
    if (!connection?.pageInfo?.hasNextPage) {
      items.push(...(connection?.items ?? []).filter((i): i is T => i !== null && i !== undefined));
      return items;
    }
    const next = connection.pageInfo.endCursor ?? null;
    if (!next || next === after) {
      // i18n-raw-ok: developer diagnostic (PagedReadIncompleteError); UI callers show their own translated text
      throw new PagedReadIncompleteError(`Paged read got no new cursor after ${items.length} rows; the list would be incomplete.`, items.length);
    }
    items.push(...(connection.items ?? []).filter((i): i is T => i !== null && i !== undefined));
    after = next;
  }
  // i18n-raw-ok: developer diagnostic (PagedReadIncompleteError); UI callers show their own translated text
  throw new PagedReadIncompleteError(`Paged read stopped after ${MAX_QUERY_PAGES} pages (${items.length} rows); the list would be incomplete.`, items.length);
}
