import { GetEntitiesByCkTypeDtoGQL } from '../graphQL/getEntitiesByCkType';
import type { ColumnDefinition } from '@meshmakers/shared-ui';
import { RuntimeEntityDialogColumnTexts, RuntimeEntityDialogDataSource } from './runtime-entity-data-sources';

const header = (c: ColumnDefinition): string | null | undefined => (typeof c === 'string' ? c : c.displayName);
const field = (c: ColumnDefinition): string => (typeof c === 'string' ? c : c.field);

describe('RuntimeEntityDialogDataSource column headers', () => {
  const gql = {} as GetEntitiesByCkTypeDtoGQL;

  it('keeps the English headers without column texts', () => {
    const columns = new RuntimeEntityDialogDataSource(gql, 'Test/Type').getColumns();
    expect(columns.map(header)).toEqual(['Name', 'Description', 'RT-ID', 'CK Type']);
    expect(columns.map(field)).toEqual(['rtDisplayName', 'rtDisplayDescription', 'rtId', 'ckTypeId']);
  });

  it('uses the given headers, a missing or empty member keeps its default', () => {
    const columns = new RuntimeEntityDialogDataSource(gql, 'Test/Type', { name: 'Name (de)', description: '' }).getColumns();
    expect(columns.map(header)).toEqual(['Name (de)', 'Description', 'RT-ID', 'CK Type']);
  });

  it('reads a function on every call, so a language switch is picked up', () => {
    let texts: RuntimeEntityDialogColumnTexts = { ckType: 'Type A' };
    const source = new RuntimeEntityDialogDataSource(gql, 'Test/Type', () => texts);
    expect(source.getColumns().map(header)[3]).toBe('Type A');
    texts = { ckType: 'Type B' };
    expect(source.getColumns().map(header)[3]).toBe('Type B');
  });
});
