import { chunkForQuery, clampPageSize, MAX_QUERY_PAGES, QUERY_PAGE_LIMIT, readAllPages } from './query-page-limit';

describe('QUERY_PAGE_LIMIT (AB#8905)', () => {
  it('does not exceed the page size the asset repository serves', () => {
    expect(QUERY_PAGE_LIMIT).toBeLessThanOrEqual(1000);
    expect(QUERY_PAGE_LIMIT).toBeGreaterThan(0);
  });
});

describe('clampPageSize (AB#8905)', () => {
  it('keeps a page size within the limit', () => {
    expect(clampPageSize(100)).toBe(100);
    expect(clampPageSize(1000)).toBe(1000);
  });

  it('cuts a larger page size to the limit', () => {
    expect(clampPageSize(2000)).toBe(QUERY_PAGE_LIMIT);
    expect(clampPageSize(5000)).toBe(QUERY_PAGE_LIMIT);
  });

  it('gives the limit for a missing or invalid page size', () => {
    expect(clampPageSize(undefined)).toBe(QUERY_PAGE_LIMIT);
    expect(clampPageSize(null)).toBe(QUERY_PAGE_LIMIT);
    expect(clampPageSize(0)).toBe(QUERY_PAGE_LIMIT);
    expect(clampPageSize(-5)).toBe(QUERY_PAGE_LIMIT);
    expect(clampPageSize(Number.NaN)).toBe(QUERY_PAGE_LIMIT);
  });

  it('rounds a fractional page size down', () => {
    expect(clampPageSize(10.7)).toBe(10);
  });
});

describe('chunkForQuery (AB#8905)', () => {
  it('returns no block for an empty list', () => {
    expect(chunkForQuery([])).toEqual([]);
  });

  it('keeps up to 1000 ids in one block', () => {
    const ids = Array.from({ length: 1000 }, (_, i) => i);
    expect(chunkForQuery(ids)).toEqual([ids]);
  });

  it('splits 2500 ids into blocks of at most 1000, in order, each id once', () => {
    const ids = Array.from({ length: 2500 }, (_, i) => `id${i}`);
    const blocks = chunkForQuery(ids);
    expect(blocks.map((b) => b.length)).toEqual([1000, 1000, 500]);
    expect(blocks.flat()).toEqual(ids);
  });

  it('refuses a block size below 1', () => {
    expect(() => chunkForQuery([1], 0)).toThrow(RangeError);
  });
});

describe('readAllPages (AB#9825)', () => {
  /** A connection of `total` rows served in pages of `size`, cursors are offsets as on the server. */
  function pagedSource(total: number, size: number) {
    const calls: (string | null)[] = [];
    const fetchPage = async (after: string | null) => {
      calls.push(after);
      const start = after === null ? 0 : Number(after) + 1;
      const end = Math.min(start + size, total);
      const items = Array.from({ length: end - start }, (_, i) => start + i);
      return { items, pageInfo: { hasNextPage: end < total, endCursor: String(end - 1) } };
    };
    return { calls, fetchPage };
  }

  it('reads one page when everything fits into it', async () => {
    const source = pagedSource(1000, 1000);
    const rows = await readAllPages(source.fetchPage);
    expect(rows.length).toBe(1000);
    expect(source.calls).toEqual([null]);
  });

  it('reads every row exactly once over several pages', async () => {
    const source = pagedSource(2500, 1000);
    const rows = await readAllPages(source.fetchPage);
    expect(rows.length).toBe(2500);
    expect(new Set(rows).size).toBe(2500);
    expect(source.calls).toEqual([null, '999', '1999']);
  });

  it('drops null rows and stops on a missing page', async () => {
    const rows = await readAllPages<number>(async () => ({ items: [1, null, 2, undefined] }));
    expect(rows).toEqual([1, 2]);
    expect(await readAllPages<number>(async () => null)).toEqual([]);
  });

  it('stops when the cursor does not move', async () => {
    let calls = 0;
    const rows = await readAllPages<number>(async () => {
      calls++;
      return { items: [calls], pageInfo: { hasNextPage: true, endCursor: 'same' } };
    });
    expect(rows).toEqual([1, 2]);
    expect(calls).toBe(2);
  });

  it('rejects when a page fails - no partial list', async () => {
    let calls = 0;
    const failing = async () => {
      calls++;
      if (calls === 2) {
        throw new Error('page 2 failed');
      }
      return { items: [calls], pageInfo: { hasNextPage: true, endCursor: String(calls) } };
    };
    await expect(readAllPages(failing)).rejects.toThrow('page 2 failed');
  });

  it('stops after MAX_QUERY_PAGES pages', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    let calls = 0;
    await readAllPages<number>(async () => {
      calls++;
      return { items: [calls], pageInfo: { hasNextPage: true, endCursor: String(calls) } };
    });
    expect(calls).toBe(MAX_QUERY_PAGES);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});
