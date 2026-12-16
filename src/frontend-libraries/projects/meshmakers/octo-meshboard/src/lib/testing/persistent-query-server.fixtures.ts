import type { FieldFilterDto } from '@meshmakers/octo-services';
import type {
  GetSystemPersistentQueriesQueryDto,
  GetSystemPersistentQueriesQueryVariablesDto
} from '../graphQL/getSystemPersistentQueries';

/** Name of the n-th (1-based) persistent query of {@link persistentQueryServerResult}. */
export function persistentQueryName(n: number): string {
  return `Query ${String(n).padStart(3, '0')}`;
}

/**
 * Answers `getSystemPersistentQueries` like the asset repository for a tenant with `total` persistent
 * queries named `Query 001` … : it refuses a read without `first` or with `first` above 1000 (the runtime
 * query guard in Enforce), applies a `name` LIKE field filter (contains, case-insensitive) and returns
 * the first `first` matches. Test fixture only.
 */
export function persistentQueryServerResult(
  total: number,
  variables: GetSystemPersistentQueriesQueryVariablesDto | undefined
): { data: GetSystemPersistentQueriesQueryDto } {
  const first = variables?.first;
  if (typeof first !== 'number' || first < 1 || first > 1000) {
    throw new Error(`Unbounded runtime-entity query (first=${String(first)})`);
  }
  const raw = variables?.fieldFilters ?? [];
  const filters = (Array.isArray(raw) ? raw : [raw])
    .filter((f): f is FieldFilterDto => f !== null && f !== undefined);
  let names = Array.from({ length: total }, (_, i) => persistentQueryName(i + 1));
  for (const filter of filters) {
    if (filter.attributePath !== 'name') {
      throw new Error(`Unexpected filter on ${filter.attributePath}`);
    }
    const text = String(filter.comparisonValue).toLowerCase();
    names = names.filter(name => name.toLowerCase().includes(text));
  }
  const items = names.slice(0, first).map(name => ({
    rtId: `rt-${name.slice(-3)}`,
    ckTypeId: 'System/SimpleRtQuery',
    name,
    description: null,
    queryCkTypeId: 'System/Entity'
  }));
  return { data: { runtime: { systemPersistentQuery: { totalCount: names.length, items } } } };
}
