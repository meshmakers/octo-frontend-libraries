import { OctoGraphQlDataSource } from './octo-graph-ql-data-source';
import { FieldFilterDto, FieldFilterOperatorsDto, OCTO_HANDLES_PAGE_OUT_OF_RANGE, OctoErrorLink, SearchFilterDto, SearchFilterTypesDto, SortDto, SortOrdersDto } from '@meshmakers/octo-services';
import { ListViewComponent, FetchDataOptions, FetchResultTyped } from '@meshmakers/shared-ui';
import { FilterOperator } from '@progress/kendo-data-query';
import { State } from '@progress/kendo-data-query/dist/npm/state';
import { Observable, of } from 'rxjs';
import { CombinedGraphQLErrors, ServerError } from '@apollo/client';

interface TestDto {
  id: string;
  name: string;
}

/**
 * Concrete implementation for testing the abstract OctoGraphQlDataSource
 */
class TestableDataSource extends OctoGraphQlDataSource<TestDto> {
  constructor() {
    super(null as unknown as ListViewComponent);
  }

  // Expose protected methods for testing
  public testGetFieldFilterDefinitions(state: State): FieldFilterDto[] | null {
    return this.getFieldFilterDefinitions(state);
  }

  public testGetSearchFilterDefinitions(textSearchValue: string | null): SearchFilterDto | null {
    return this.getSearchFilterDefinitions(textSearchValue);
  }

  public testGetSortDefinitions(state: State): SortDto[] | null {
    return this.getSortDefinitions(state);
  }

  public setSearchFilterAttributePaths(paths: string[]): void {
    this.searchFilterAttributePaths = paths;
  }

  public getSearchFilterAttributePathsValue(): string[] {
    return this.searchFilterAttributePaths;
  }

  public getPageOutOfRangeContext(): Record<string, unknown> {
    return this.pageOutOfRangeContext;
  }

  // Required abstract method implementation
  public override fetchData(_queryOptions: FetchDataOptions): Observable<FetchResultTyped<TestDto> | null> {
    return of(null);
  }
}

describe('OctoGraphQlDataSource', () => {
  let dataSource: TestableDataSource;

  beforeEach(() => {
    dataSource = new TestableDataSource();
  });

  it('should create an instance', () => {
    expect(dataSource).toBeTruthy();
  });

  // =========================================================================
  // searchFilterAttributePaths Tests
  // =========================================================================

  describe('searchFilterAttributePaths', () => {
    it('should initialize with empty array', () => {
      expect(dataSource.getSearchFilterAttributePathsValue()).toEqual([]);
    });

    it('should set and get search filter attribute paths', () => {
      const paths = ['name', 'description', 'code'];
      dataSource.setSearchFilterAttributePaths(paths);
      expect(dataSource.getSearchFilterAttributePathsValue()).toEqual(paths);
    });
  });

  // =========================================================================
  // getFieldFilterDefinitions Tests
  // =========================================================================

  describe('getFieldFilterDefinitions', () => {
    it('should return null when state has no filter', () => {
      const state: State = {};
      const result = dataSource.testGetFieldFilterDefinitions(state);
      expect(result).toBeNull();
    });

    it('should return null when filter has no filters array', () => {
      const state: State = { filter: { logic: 'and', filters: [] } };
      state.filter!.filters = undefined as never;
      const result = dataSource.testGetFieldFilterDefinitions(state);
      expect(result).toBeNull();
    });

    it('should return empty array when filters array is empty', () => {
      const state: State = { filter: { logic: 'and', filters: [] } };
      const result = dataSource.testGetFieldFilterDefinitions(state);
      expect(result).toEqual([]);
    });

    it('should throw error for composite filter descriptor', () => {
      const state: State = {
        filter: {
          logic: 'and',
          filters: [
            {
              logic: 'or',
              filters: [
                { field: 'name', operator: 'eq', value: 'test' }
              ]
            }
          ]
        }
      };
      expect(() => dataSource.testGetFieldFilterDefinitions(state))
        .toThrowError('Composite filter descriptor not supported');
    });

    // Filter Operator Mapping Tests

    it('should map "eq" operator to EqualsDto', () => {
      const state: State = {
        filter: {
          logic: 'and',
          filters: [{ field: 'name', operator: 'eq', value: 'test' }]
        }
      };
      const result = dataSource.testGetFieldFilterDefinitions(state);

      expect(result).toEqual([{
        attributePath: 'name',
        operator: FieldFilterOperatorsDto.EqualsDto,
        comparisonValue: 'test'
      }]);
    });

    it('should map "neq" operator to NotEqualsDto', () => {
      const state: State = {
        filter: {
          logic: 'and',
          filters: [{ field: 'status', operator: 'neq', value: 'inactive' }]
        }
      };
      const result = dataSource.testGetFieldFilterDefinitions(state);

      expect(result?.[0].operator).toBe(FieldFilterOperatorsDto.NotEqualsDto);
      expect(result?.[0].comparisonValue).toBe('inactive');
    });

    it('should map "lt" operator to LessThanDto', () => {
      const state: State = {
        filter: {
          logic: 'and',
          filters: [{ field: 'age', operator: 'lt', value: 18 }]
        }
      };
      const result = dataSource.testGetFieldFilterDefinitions(state);

      expect(result?.[0].operator).toBe(FieldFilterOperatorsDto.LessThanDto);
      expect(result?.[0].comparisonValue).toBe(18);
    });

    it('should map "lte" operator to LessEqualThanDto', () => {
      const state: State = {
        filter: {
          logic: 'and',
          filters: [{ field: 'price', operator: 'lte', value: 100 }]
        }
      };
      const result = dataSource.testGetFieldFilterDefinitions(state);

      expect(result?.[0].operator).toBe(FieldFilterOperatorsDto.LessEqualThanDto);
      expect(result?.[0].comparisonValue).toBe(100);
    });

    it('should map "gt" operator to GreaterThanDto', () => {
      const state: State = {
        filter: {
          logic: 'and',
          filters: [{ field: 'count', operator: 'gt', value: 0 }]
        }
      };
      const result = dataSource.testGetFieldFilterDefinitions(state);

      expect(result?.[0].operator).toBe(FieldFilterOperatorsDto.GreaterThanDto);
      expect(result?.[0].comparisonValue).toBe(0);
    });

    it('should map "gte" operator to GreaterEqualThanDto', () => {
      const state: State = {
        filter: {
          logic: 'and',
          filters: [{ field: 'quantity', operator: 'gte', value: 1 }]
        }
      };
      const result = dataSource.testGetFieldFilterDefinitions(state);

      expect(result?.[0].operator).toBe(FieldFilterOperatorsDto.GreaterEqualThanDto);
      expect(result?.[0].comparisonValue).toBe(1);
    });

    it('should map "contains" operator to LikeDto', () => {
      const state: State = {
        filter: {
          logic: 'and',
          filters: [{ field: 'description', operator: 'contains', value: 'search' }]
        }
      };
      const result = dataSource.testGetFieldFilterDefinitions(state);

      expect(result?.[0].operator).toBe(FieldFilterOperatorsDto.LikeDto);
      expect(result?.[0].comparisonValue).toBe('search');
    });

    it('should map "doesnotcontain" operator to MatchRegExDto with negation pattern', () => {
      const state: State = {
        filter: {
          logic: 'and',
          filters: [{ field: 'name', operator: 'doesnotcontain', value: 'test' }]
        }
      };
      const result = dataSource.testGetFieldFilterDefinitions(state);

      expect(result?.[0].operator).toBe(FieldFilterOperatorsDto.MatchRegExDto);
      expect(result?.[0].comparisonValue).toBe('^(?!.*test).*$');
    });

    it('should map "startswith" operator to MatchRegExDto with prefix pattern', () => {
      const state: State = {
        filter: {
          logic: 'and',
          filters: [{ field: 'code', operator: 'startswith', value: 'PRE' }]
        }
      };
      const result = dataSource.testGetFieldFilterDefinitions(state);

      expect(result?.[0].operator).toBe(FieldFilterOperatorsDto.MatchRegExDto);
      expect(result?.[0].comparisonValue).toBe('PRE.*');
    });

    it('should map "endswith" operator to MatchRegExDto with suffix pattern', () => {
      const state: State = {
        filter: {
          logic: 'and',
          filters: [{ field: 'filename', operator: 'endswith', value: '.pdf' }]
        }
      };
      const result = dataSource.testGetFieldFilterDefinitions(state);

      expect(result?.[0].operator).toBe(FieldFilterOperatorsDto.MatchRegExDto);
      expect(result?.[0].comparisonValue).toBe('.*.pdf');
    });

    it('should map "isnull" operator to EqualsDto with null value', () => {
      const state: State = {
        filter: {
          logic: 'and',
          filters: [{ field: 'deletedAt', operator: 'isnull', value: null }]
        }
      };
      const result = dataSource.testGetFieldFilterDefinitions(state);

      expect(result?.[0].operator).toBe(FieldFilterOperatorsDto.EqualsDto);
      expect(result?.[0].comparisonValue).toBeNull();
    });

    it('should map "isnotnull" operator to NotEqualsDto with null value', () => {
      const state: State = {
        filter: {
          logic: 'and',
          filters: [{ field: 'assignedTo', operator: 'isnotnull', value: null }]
        }
      };
      const result = dataSource.testGetFieldFilterDefinitions(state);

      expect(result?.[0].operator).toBe(FieldFilterOperatorsDto.NotEqualsDto);
      expect(result?.[0].comparisonValue).toBeNull();
    });

    it('should map "isempty" operator to EqualsDto with empty string', () => {
      const state: State = {
        filter: {
          logic: 'and',
          filters: [{ field: 'notes', operator: 'isempty', value: '' }]
        }
      };
      const result = dataSource.testGetFieldFilterDefinitions(state);

      expect(result?.[0].operator).toBe(FieldFilterOperatorsDto.EqualsDto);
      expect(result?.[0].comparisonValue).toBe('');
    });

    it('should map "isnotempty" operator to NotEqualsDto with empty string', () => {
      const state: State = {
        filter: {
          logic: 'and',
          filters: [{ field: 'title', operator: 'isnotempty', value: '' }]
        }
      };
      const result = dataSource.testGetFieldFilterDefinitions(state);

      expect(result?.[0].operator).toBe(FieldFilterOperatorsDto.NotEqualsDto);
      expect(result?.[0].comparisonValue).toBe('');
    });

    it('should throw error for unsupported operator', () => {
      const state: State = {
        filter: {
          logic: 'and',
          filters: [{ field: 'name', operator: 'unsupported' as unknown as FilterOperator, value: 'test' }]
        }
      };

      expect(() => dataSource.testGetFieldFilterDefinitions(state))
        .toThrowError('The filter operator is not supported');
    });

    it('should handle multiple filters', () => {
      const state: State = {
        filter: {
          logic: 'and',
          filters: [
            { field: 'name', operator: 'contains', value: 'test' },
            { field: 'status', operator: 'eq', value: 'active' },
            { field: 'count', operator: 'gt', value: 5 }
          ]
        }
      };
      const result = dataSource.testGetFieldFilterDefinitions(state);

      expect(result?.length).toBe(3);
      expect(result?.[0].attributePath).toBe('name');
      expect(result?.[0].operator).toBe(FieldFilterOperatorsDto.LikeDto);
      expect(result?.[1].attributePath).toBe('status');
      expect(result?.[1].operator).toBe(FieldFilterOperatorsDto.EqualsDto);
      expect(result?.[2].attributePath).toBe('count');
      expect(result?.[2].operator).toBe(FieldFilterOperatorsDto.GreaterThanDto);
    });

    it('should preserve different value types', () => {
      const dateValue = new Date('2024-01-15');
      const state: State = {
        filter: {
          logic: 'and',
          filters: [
            { field: 'stringField', operator: 'eq', value: 'text' },
            { field: 'numberField', operator: 'eq', value: 42 },
            { field: 'boolField', operator: 'eq', value: true },
            { field: 'dateField', operator: 'eq', value: dateValue }
          ]
        }
      };
      const result = dataSource.testGetFieldFilterDefinitions(state);

      expect(result?.[0].comparisonValue).toBe('text');
      expect(result?.[1].comparisonValue).toBe(42);
      expect(result?.[2].comparisonValue).toBe(true);
      expect(result?.[3].comparisonValue).toEqual(dateValue);
    });
  });

  // =========================================================================
  // getSearchFilterDefinitions Tests
  // =========================================================================

  describe('getSearchFilterDefinitions', () => {
    beforeEach(() => {
      dataSource.setSearchFilterAttributePaths(['name', 'description', 'code']);
    });

    it('should return null for null search value', () => {
      const result = dataSource.testGetSearchFilterDefinitions(null);
      expect(result).toBeNull();
    });

    it('should return null for empty string search value', () => {
      const result = dataSource.testGetSearchFilterDefinitions('');
      expect(result).toBeNull();
    });

    it('should create SearchFilterDto with correct properties', () => {
      const result = dataSource.testGetSearchFilterDefinitions('search term');

      expect(result).toEqual({
        type: SearchFilterTypesDto.AttributeFilterDto,
        attributePaths: ['name', 'description', 'code'],
        searchTerm: 'search term'
      });
    });

    it('should use configured attribute paths', () => {
      dataSource.setSearchFilterAttributePaths(['field1', 'field2']);
      const result = dataSource.testGetSearchFilterDefinitions('test');

      expect(result?.attributePaths).toEqual(['field1', 'field2']);
    });

    it('should use empty attribute paths when none configured', () => {
      dataSource.setSearchFilterAttributePaths([]);
      const result = dataSource.testGetSearchFilterDefinitions('test');

      expect(result?.attributePaths).toEqual([]);
    });

    it('should preserve whitespace in search term', () => {
      const result = dataSource.testGetSearchFilterDefinitions('  spaced  search  ');

      expect(result?.searchTerm).toBe('  spaced  search  ');
    });

    it('should handle special characters in search term', () => {
      const result = dataSource.testGetSearchFilterDefinitions('test@example.com');

      expect(result?.searchTerm).toBe('test@example.com');
    });
  });

  // =========================================================================
  // getSortDefinitions Tests
  // =========================================================================

  describe('getSortDefinitions', () => {
    it('should return null when state has no sort', () => {
      const state: State = {};
      const result = dataSource.testGetSortDefinitions(state);
      expect(result).toBeNull();
    });

    it('should return empty array when sort array is empty', () => {
      const state: State = { sort: [] };
      const result = dataSource.testGetSortDefinitions(state);
      expect(result).toEqual([]);
    });

    it('should map "asc" direction to AscendingDto', () => {
      const state: State = {
        sort: [{ field: 'name', dir: 'asc' }]
      };
      const result = dataSource.testGetSortDefinitions(state);

      expect(result).toEqual([{
        attributePath: 'name',
        sortOrder: SortOrdersDto.AscendingDto
      }]);
    });

    it('should map "desc" direction to DescendingDto', () => {
      const state: State = {
        sort: [{ field: 'createdAt', dir: 'desc' }]
      };
      const result = dataSource.testGetSortDefinitions(state);

      expect(result).toEqual([{
        attributePath: 'createdAt',
        sortOrder: SortOrdersDto.DescendingDto
      }]);
    });

    it('should map undefined direction to DefaultDto', () => {
      const state: State = {
        sort: [{ field: 'id', dir: undefined }]
      };
      const result = dataSource.testGetSortDefinitions(state);

      expect(result).toEqual([{
        attributePath: 'id',
        sortOrder: SortOrdersDto.DefaultDto
      }]);
    });

    it('should handle multiple sort definitions', () => {
      const state: State = {
        sort: [
          { field: 'lastName', dir: 'asc' },
          { field: 'firstName', dir: 'asc' },
          { field: 'createdAt', dir: 'desc' }
        ]
      };
      const result = dataSource.testGetSortDefinitions(state);

      expect(result?.length).toBe(3);
      expect(result?.[0]).toEqual({ attributePath: 'lastName', sortOrder: SortOrdersDto.AscendingDto });
      expect(result?.[1]).toEqual({ attributePath: 'firstName', sortOrder: SortOrdersDto.AscendingDto });
      expect(result?.[2]).toEqual({ attributePath: 'createdAt', sortOrder: SortOrdersDto.DescendingDto });
    });

    it('should preserve sort order', () => {
      const state: State = {
        sort: [
          { field: 'first', dir: 'asc' },
          { field: 'second', dir: 'desc' },
          { field: 'third', dir: 'asc' }
        ]
      };
      const result = dataSource.testGetSortDefinitions(state);

      expect(result?.[0].attributePath).toBe('first');
      expect(result?.[1].attributePath).toBe('second');
      expect(result?.[2].attributePath).toBe('third');
    });

    it('should handle field with dot notation (nested path)', () => {
      const state: State = {
        sort: [{ field: 'address.city', dir: 'asc' }]
      };
      const result = dataSource.testGetSortDefinitions(state);

      expect(result?.[0].attributePath).toBe('address.city');
    });
  });

  // =========================================================================
  // isPageOutOfRangeError
  // =========================================================================

  describe('pageOutOfRangeContext (AB#8805)', () => {
    it('opts the query out of the global INCOMPLETE_SLICE toast', () => {
      const context = dataSource.getPageOutOfRangeContext();
      expect(context).toEqual({ [OCTO_HANDLES_PAGE_OUT_OF_RANGE]: true });
      expect(OctoErrorLink.handlesPageOutOfRange({ getContext: () => context } as never)).toBe(true);
    });

    it('returns a fresh object per call, so a subclass cannot change it for others', () => {
      expect(dataSource.getPageOutOfRangeContext()).not.toBe(dataSource.getPageOutOfRangeContext());
    });
  });

  describe('isPageOutOfRangeError', () => {
    const OUT_OF_RANGE_ENTRY = {
      message: 'An error occurred',
      extensions: { code: 'ASSET1002', codes: ['ASSET1002', 'INCOMPLETE_SLICE'] }
    };
    const OTHER_ENTRY = { message: 'Other', extensions: { code: 'ASSET1002', codes: ['ASSET1002'] } };

    function serverError(status: number, body: unknown): ServerError {
      const bodyText = typeof body === 'string' ? body : JSON.stringify(body);
      const response = new Response(bodyText, { status, headers: { 'content-type': 'application/json' } });
      return new ServerError(`Response not successful: Received status code ${status}`, { response, bodyText });
    }

    describe('Apollo 3 shape (graphQLErrors)', () => {
      it('should detect INCOMPLETE_SLICE in the extensions codes list', () => {
        expect(dataSource.isPageOutOfRangeError({ graphQLErrors: [OUT_OF_RANGE_ENTRY] })).toBe(true);
      });

      it('should detect INCOMPLETE_SLICE as the single extensions code', () => {
        const apolloError = {
          graphQLErrors: [{ extensions: { code: 'INCOMPLETE_SLICE' } }]
        };
        expect(dataSource.isPageOutOfRangeError(apolloError)).toBe(true);
      });

      it('should detect INCOMPLETE_SLICE in the parsed body of a network error', () => {
        const apolloError = {
          graphQLErrors: [],
          networkError: { statusCode: 500, result: { errors: [OUT_OF_RANGE_ENTRY] } }
        };
        expect(dataSource.isPageOutOfRangeError(apolloError)).toBe(true);
      });
    });

    describe('Apollo 4 shape (CombinedGraphQLErrors.errors)', () => {
      it('should detect INCOMPLETE_SLICE in a real CombinedGraphQLErrors', () => {
        const error = new CombinedGraphQLErrors({ data: null, errors: [OUT_OF_RANGE_ENTRY] });
        expect(dataSource.isPageOutOfRangeError(error)).toBe(true);
      });

      it('should detect INCOMPLETE_SLICE as the single code among other errors', () => {
        const error = new CombinedGraphQLErrors({
          data: null,
          errors: [OTHER_ENTRY, { message: 'Slice', extensions: { code: 'INCOMPLETE_SLICE' } }]
        });
        expect(dataSource.isPageOutOfRangeError(error)).toBe(true);
      });

      it('should detect a structural copy without the Apollo class', () => {
        expect(dataSource.isPageOutOfRangeError({ errors: [OUT_OF_RANGE_ENTRY] })).toBe(true);
      });

      it('should detect a raw array and a single GraphQL error', () => {
        expect(dataSource.isPageOutOfRangeError([OUT_OF_RANGE_ENTRY])).toBe(true);
        expect(dataSource.isPageOutOfRangeError(OUT_OF_RANGE_ENTRY)).toBe(true);
      });
    });

    describe('Apollo 4 network-wrapped (ServerError)', () => {
      it('should detect INCOMPLETE_SLICE in the JSON body of a non-2xx answer', () => {
        expect(dataSource.isPageOutOfRangeError(serverError(500, { data: null, errors: [OUT_OF_RANGE_ENTRY] }))).toBe(true);
      });

      it('should return false for a ServerError without GraphQL errors in its body', () => {
        expect(dataSource.isPageOutOfRangeError(serverError(502, '<html>Bad Gateway</html>'))).toBe(false);
        expect(dataSource.isPageOutOfRangeError(serverError(500, { errors: [OTHER_ENTRY] }))).toBe(false);
        expect(dataSource.isPageOutOfRangeError(serverError(401, ''))).toBe(false);
      });
    });

    describe('negative cases', () => {
      it('should return false for other GraphQL errors', () => {
        expect(dataSource.isPageOutOfRangeError({ graphQLErrors: [OTHER_ENTRY] })).toBe(false);
        expect(dataSource.isPageOutOfRangeError(new CombinedGraphQLErrors({ data: null, errors: [OTHER_ENTRY] }))).toBe(false);
      });

      it('should not treat the generic ASSET1002 code alone as out of range', () => {
        expect(dataSource.isPageOutOfRangeError({ errors: [{ extensions: { code: 'ASSET1002' } }] })).toBe(false);
      });

      it('should return false for network errors without GraphQL errors', () => {
        expect(dataSource.isPageOutOfRangeError(new Error('network down'))).toBe(false);
        expect(dataSource.isPageOutOfRangeError({ graphQLErrors: [], networkError: new Error('network down') })).toBe(false);
      });

      it('should return false for empty and missing values', () => {
        expect(dataSource.isPageOutOfRangeError(null)).toBe(false);
        expect(dataSource.isPageOutOfRangeError(undefined)).toBe(false);
        expect(dataSource.isPageOutOfRangeError('INCOMPLETE_SLICE')).toBe(false);
        expect(dataSource.isPageOutOfRangeError({ graphQLErrors: [] })).toBe(false);
        expect(dataSource.isPageOutOfRangeError({ graphQLErrors: [{}] })).toBe(false);
        expect(dataSource.isPageOutOfRangeError({ errors: [null, 'x', { extensions: null }] })).toBe(false);
      });

      it('should stop on cyclic error objects', () => {
        const cyclic: Record<string, unknown> = { message: 'cyclic' };
        cyclic['networkError'] = cyclic;
        expect(dataSource.isPageOutOfRangeError(cyclic)).toBe(false);
      });
    });
  });

  // =========================================================================
  // describeFetchFailure (AB#8806)
  // =========================================================================

  describe('describeFetchFailure (AB#8806)', () => {
    it('reads code and message of an Apollo 4 CombinedGraphQLErrors', () => {
      const error = new CombinedGraphQLErrors({
        data: null,
        errors: [{ message: 'The wait queue for acquiring a connection is full.', extensions: { code: 'MONGO_WAIT_QUEUE_FULL' } }]
      });
      expect(dataSource.describeFetchFailure(error)).toEqual({
        code: 'MONGO_WAIT_QUEUE_FULL',
        message: 'The wait queue for acquiring a connection is full.'
      });
    });

    it('joins the distinct codes of code and codes', () => {
      const error = { errors: [{ message: 'Refused', extensions: { code: 'ASSET1002', codes: ['ASSET1002', 'ASSET1007'] } }] };
      expect(dataSource.describeFetchFailure(error)).toEqual({ code: 'ASSET1002 / ASSET1007', message: 'Refused' });
    });

    it('reads the Apollo 3 shape and keeps only the first line of the message (no stack trace)', () => {
      const error = { graphQLErrors: [{ message: 'Boom\n   at Octo.Asset.Query()', extensions: { code: 'ASSET1007' } }] };
      expect(dataSource.describeFetchFailure(error)).toEqual({ code: 'ASSET1007', message: 'Boom' });
    });

    it('reads the GraphQL errors from the JSON body of an Apollo 4 ServerError', () => {
      const bodyText = JSON.stringify({ errors: [{ message: 'Not allowed', extensions: { code: 'ASSET1007' } }] });
      const response = new Response(bodyText, { status: 400, headers: { 'content-type': 'application/json' } });
      const error = new ServerError('Response not successful: Received status code 400', { response, bodyText });
      expect(dataSource.describeFetchFailure(error)).toEqual({ code: 'ASSET1007', message: 'Not allowed' });
    });

    it('falls back to the request message and the HTTP status for a network failure', () => {
      const response = new Response('<html>Bad gateway</html>', { status: 502 });
      const error = new ServerError('Response not successful: Received status code 502', { response, bodyText: '<html>Bad gateway</html>' });
      expect(dataSource.describeFetchFailure(error)).toEqual({
        code: 'HTTP 502',
        message: 'Response not successful: Received status code 502'
      });
    });

    it('returns no code and no message for an unknown value', () => {
      expect(dataSource.describeFetchFailure(undefined)).toEqual({ code: null, message: null });
    });
  });

  // =========================================================================
  // Integration Tests
  // =========================================================================

  describe('Integration', () => {
    it('should handle combined filter, sort, and search', () => {
      dataSource.setSearchFilterAttributePaths(['name']);

      const state: State = {
        filter: {
          logic: 'and',
          filters: [{ field: 'status', operator: 'eq', value: 'active' }]
        },
        sort: [{ field: 'name', dir: 'asc' }]
      };

      const filters = dataSource.testGetFieldFilterDefinitions(state);
      const sort = dataSource.testGetSortDefinitions(state);
      const search = dataSource.testGetSearchFilterDefinitions('test');

      expect(filters?.length).toBe(1);
      expect(sort?.length).toBe(1);
      expect(search).toBeTruthy();
    });
  });
});
