import { FieldFilterOperatorsDto } from '@meshmakers/octo-services';
import { PERSISTENT_QUERY_PICKER_PAGE_SIZE, persistentQueryPickerVariables } from './persistent-query-picker';

describe('persistentQueryPickerVariables', () => {
  it('asks for one bounded page without a filter', () => {
    expect(persistentQueryPickerVariables()).toEqual({ first: 100, fieldFilters: undefined });
    expect(PERSISTENT_QUERY_PICKER_PAGE_SIZE).toBeGreaterThan(0);
    expect(PERSISTENT_QUERY_PICKER_PAGE_SIZE).toBeLessThanOrEqual(1000);
  });

  it('turns a typed text into a server-side name LIKE filter', () => {
    expect(persistentQueryPickerVariables('  Energy  ')).toEqual({
      first: 100,
      fieldFilters: [{ attributePath: 'name', operator: FieldFilterOperatorsDto.LikeDto, comparisonValue: 'Energy' }]
    });
  });

  it('sends no filter for blank text', () => {
    expect(persistentQueryPickerVariables('   ').fieldFilters).toBeUndefined();
    expect(persistentQueryPickerVariables(null).fieldFilters).toBeUndefined();
  });
});
