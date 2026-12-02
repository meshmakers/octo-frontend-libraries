import { chunkForQuery, clampPageSize, QUERY_PAGE_LIMIT } from './query-page-limit';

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
