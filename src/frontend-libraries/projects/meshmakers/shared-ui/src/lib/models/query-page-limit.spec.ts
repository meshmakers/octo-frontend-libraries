import { chunkForQuery, clampPageSize, MAX_QUERY_PAGES, PagedReadIncompleteError, QUERY_PAGE_LIMIT, readAllPages } from './query-page-limit';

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

  it('drops null rows and reads a missing first connection as an empty list', async () => {
    const rows = await readAllPages<number>(async () => ({ items: [1, null, 2, undefined] }));
    expect(rows).toEqual([1, 2]);
    expect(await readAllPages<number>(async () => null)).toEqual([]);
  });

  it('rejects when a later page has no connection - no partial list', async () => {
    let calls = 0;
    await expect(readAllPages<number>(async () => {
      calls++;
      return calls === 1 ? { items: [1], pageInfo: { hasNextPage: true, endCursor: 'c1' } } : undefined;
    })).rejects.toThrow('incomplete');
    expect(calls).toBe(2);
  });

  it('rejects when the cursor does not move - no partial list', async () => {
    let calls = 0;
    await expect(readAllPages<number>(async () => {
      calls++;
      return { items: [calls], pageInfo: { hasNextPage: true, endCursor: 'same' } };
    })).rejects.toThrow('incomplete');
    expect(calls).toBe(2);
  });

  it('rejects when a page says there is more but sends no cursor', async () => {
    await expect(readAllPages<number>(async () => ({ items: [1], pageInfo: { hasNextPage: true, endCursor: null } })))
      .rejects.toThrow('incomplete');
  });

  it('rejects every incomplete read with a PagedReadIncompleteError, so UI callers can show their own text (AB#6082 M8b)', async () => {
    let calls = 0;
    const lost = readAllPages<number>(async () => {
      calls++;
      return calls === 1 ? { items: [1, 2], pageInfo: { hasNextPage: true, endCursor: 'c1' } } : undefined;
    });
    await expect(lost).rejects.toBeInstanceOf(PagedReadIncompleteError);
    await expect(lost).rejects.toMatchObject({ name: 'PagedReadIncompleteError', rows: 2 });
    const stuck = readAllPages<number>(async () => ({ items: [1], pageInfo: { hasNextPage: true, endCursor: null } }));
    await expect(stuck).rejects.toBeInstanceOf(PagedReadIncompleteError);
    let pages = 0;
    const endless = readAllPages<number>(async () => {
      pages++;
      return { items: [pages], pageInfo: { hasNextPage: true, endCursor: String(pages) } };
    });
    await expect(endless).rejects.toMatchObject({ name: 'PagedReadIncompleteError', rows: MAX_QUERY_PAGES });
  });

  it('passes a failing page through unchanged (not a PagedReadIncompleteError)', async () => {
    const failure = new Error('page failed');
    await expect(readAllPages(async () => { throw failure; })).rejects.toBe(failure);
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

  it('rejects after MAX_QUERY_PAGES pages instead of returning a partial list', async () => {
    let calls = 0;
    await expect(readAllPages<number>(async () => {
      calls++;
      return { items: [calls], pageInfo: { hasNextPage: true, endCursor: String(calls) } };
    })).rejects.toThrow(`after ${MAX_QUERY_PAGES} pages`);
    expect(calls).toBe(MAX_QUERY_PAGES);
  });
});
