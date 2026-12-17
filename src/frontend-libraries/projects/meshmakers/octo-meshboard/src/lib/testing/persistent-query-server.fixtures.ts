import { FieldFilterOperatorsDto, type FieldFilterDto } from '@meshmakers/octo-services';
import type {
  GetSystemPersistentQueriesQueryDto,
  GetSystemPersistentQueriesQueryVariablesDto
} from '../graphQL/getSystemPersistentQueries';

/** rtId of the n-th (1-based) persistent query of {@link persistentQueryServerResult}. */
export function persistentQueryRtId(n: number): string {
  return `rt-${String(n).padStart(3, '0')}`;
}

/** Name of the n-th (1-based) persistent query of {@link persistentQueryServerResult}. */
export function persistentQueryName(n: number): string {
  return `Query ${String(n).padStart(3, '0')}`;
}

/**
 * Answers `getSystemPersistentQueries` like the asset repository for a tenant with `total` persistent
 * queries named `Query 001` … : it refuses a read without `first` or with `first` above 1000 (the runtime
 * query guard in Enforce), applies a `name` LIKE field filter (contains, case-insensitive) or an `rtId`
 * EQUALS field filter and returns the first `first` matches. Every query has the CK type `ckTypeId`.
 * Test fixture only.
 */
export function persistentQueryServerResult(
  total: number,
  variables: GetSystemPersistentQueriesQueryVariablesDto | undefined,
  ckTypeId = 'System/SimpleRtQuery'
): { data: GetSystemPersistentQueriesQueryDto } {
  const first = variables?.first;
  if (typeof first !== 'number' || first < 1 || first > 1000) {
    throw new Error(`Unbounded runtime-entity query (first=${String(first)})`);
  }
  const raw = variables?.fieldFilters ?? [];
  const filters = (Array.isArray(raw) ? raw : [raw])
    .filter((f): f is FieldFilterDto => f !== null && f !== undefined);
  let numbers = Array.from({ length: total }, (_, i) => i + 1);
  for (const filter of filters) {
    const text = String(filter.comparisonValue);
    if (filter.attributePath === 'name' && filter.operator === FieldFilterOperatorsDto.LikeDto) {
      numbers = numbers.filter(n => persistentQueryName(n).toLowerCase().includes(text.toLowerCase()));
    } else if (filter.attributePath === 'rtId' && filter.operator === FieldFilterOperatorsDto.EqualsDto) {
      numbers = numbers.filter(n => persistentQueryRtId(n) === text);
    } else {
      throw new Error(`Unexpected filter ${String(filter.operator)} on ${filter.attributePath}`);
    }
  }
  const items = numbers.slice(0, first).map(n => ({
    rtId: persistentQueryRtId(n),
    ckTypeId,
    name: persistentQueryName(n),
    description: null,
    queryCkTypeId: 'System/Entity'
  }));
  return { data: { runtime: { systemPersistentQuery: { totalCount: numbers.length, items } } } };
}
