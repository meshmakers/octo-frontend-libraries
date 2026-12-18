import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { defer, of } from 'rxjs';
import { PersistentQueryCellEditorComponent } from './persistent-query-cell-editor.component';
import {
  GetSystemPersistentQueriesDtoGQL,
  GetSystemPersistentQueriesQueryVariablesDto
} from '../../graphQL/getSystemPersistentQueries';
import type { PersistentQueryCellSource } from '../../models/meshboard.models';
import { persistentQueryRtId, persistentQueryServerResult } from '../../testing/persistent-query-server.fixtures';
import type { PersistentQueryPickerItem } from '../../utils/persistent-query-picker';

/**
 * The entity selector of a stats-grid stat or a summary-card tile binds runtime and stream-data queries alike;
 * only the time filter setting is limited to stream data.
 */
describe('PersistentQueryCellEditorComponent - entity selector of both query families', () => {
  let fixture: ComponentFixture<PersistentQueryCellEditorComponent>;
  let cmp: PersistentQueryCellEditorComponent;
  let emitted: PersistentQueryCellSource[];

  const RUNTIME_TYPE = 'System/SimpleRtQuery';
  const STREAM_TYPE = 'System/SimpleSdQuery';

  /** Serves query 1-150; queries 1-100 are runtime queries, 101-150 stream-data queries. */
  function serveTenant(fetch: ReturnType<typeof vi.fn>): void {
    fetch.mockImplementation((options: { variables?: GetSystemPersistentQueriesQueryVariablesDto }) => defer(() => {
      const result = persistentQueryServerResult(150, options?.variables, RUNTIME_TYPE);
      const items = (result as { data: { runtime: { systemPersistentQuery: { items: { rtId: string; ckTypeId: string }[] } } } })
        .data.runtime.systemPersistentQuery.items;
      for (const item of items) {
        const n = Number(item.rtId.replace(/\D/g, ''));
        if (n > 100) item.ckTypeId = STREAM_TYPE;
      }
      return of(result);
    }));
  }

  function query(n: number, ckTypeId: string): PersistentQueryPickerItem {
    return { rtId: persistentQueryRtId(n), name: `Query ${n}`, ckTypeId } as PersistentQueryPickerItem;
  }

  async function open(source: PersistentQueryCellSource): Promise<void> {
    cmp.initialSource = source;
    cmp.selectors = [{ id: 'site', label: 'Site' } as (typeof cmp.selectors)[number]];
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    emitted = [];
  }

  const last = (): PersistentQueryCellSource | undefined => emitted.at(-1);

  beforeEach(() => {
    const fetch = vi.fn();
    serveTenant(fetch);
    TestBed.configureTestingModule({
      imports: [PersistentQueryCellEditorComponent],
      providers: [provideNoopAnimations(), { provide: GetSystemPersistentQueriesDtoGQL, useValue: { fetch } }]
    });
    fixture = TestBed.createComponent(PersistentQueryCellEditorComponent);
    cmp = fixture.componentInstance;
    cmp.sourceChange.subscribe(s => emitted.push(s));
  });

  const runtimeCell: PersistentQueryCellSource = {
    queryRtId: persistentQueryRtId(3),
    queryName: 'Query 3',
    queryFamily: 'runtime',
    queryMode: 'simpleCount',
    entitySelectorId: 'site'
  };

  it('keeps the selector of a runtime query when the query mode changes', async () => {
    await open(runtimeCell);
    expect(cmp.family).toBe('runtime');

    cmp.queryMode = 'aggregation';
    cmp.emit();

    expect(last()).toEqual(expect.objectContaining({ queryFamily: 'runtime', queryMode: 'aggregation', entitySelectorId: 'site' }));
  });

  it('stores a selector that is the only change on a runtime query', async () => {
    await open({ ...runtimeCell, entitySelectorId: undefined });

    cmp.entitySelectorId = 'site';
    cmp.emit();

    expect(last()).toEqual(expect.objectContaining({ queryFamily: 'runtime', entitySelectorId: 'site' }));
  });

  it('keeps the selector when another runtime query is picked', async () => {
    await open(runtimeCell);

    cmp.onQuerySelected(query(7, RUNTIME_TYPE));

    expect(last()).toEqual(expect.objectContaining({ queryRtId: persistentQueryRtId(7), queryFamily: 'runtime', entitySelectorId: 'site' }));
  });

  it('keeps the selector when a stream-data query replaces a runtime query', async () => {
    await open(runtimeCell);

    cmp.onQuerySelected(query(120, STREAM_TYPE));

    expect(last()).toEqual(expect.objectContaining({ queryFamily: 'streamData', entitySelectorId: 'site' }));
  });

  it('keeps the selector but drops the time filter setting when a runtime query replaces a stream-data query', async () => {
    await open({ ...runtimeCell, queryRtId: persistentQueryRtId(120), queryName: 'Query 120', queryFamily: 'streamData', ignoreTimeFilter: true });
    expect(cmp.family).toBe('streamData');

    cmp.onQuerySelected(query(7, RUNTIME_TYPE));

    expect(last()?.entitySelectorId).toBe('site');
    expect(last()?.ignoreTimeFilter).toBeUndefined();
    expect(cmp.ignoreTimeFilter).toBe(false);
  });

  it('never stores the time filter setting for a runtime query', async () => {
    await open(runtimeCell);

    cmp.ignoreTimeFilter = true;
    cmp.emit();

    expect(last()?.ignoreTimeFilter).toBeUndefined();
    expect(last()?.entitySelectorId).toBe('site');
  });

  it('keeps selector and time filter setting of a stream-data query', async () => {
    await open({ ...runtimeCell, queryRtId: persistentQueryRtId(120), queryName: 'Query 120', queryFamily: 'streamData', ignoreTimeFilter: true });

    cmp.queryMode = 'aggregation';
    cmp.emit();

    expect(last()).toEqual(expect.objectContaining({ queryFamily: 'streamData', ignoreTimeFilter: true, entitySelectorId: 'site' }));
  });

  it('offers the scope picker for a runtime query', async () => {
    await open(runtimeCell);

    const picker = (fixture.nativeElement as HTMLElement).querySelector('mm-entity-selector-scope-picker');
    expect(picker?.textContent ?? '').not.toBe('');
  });
});
