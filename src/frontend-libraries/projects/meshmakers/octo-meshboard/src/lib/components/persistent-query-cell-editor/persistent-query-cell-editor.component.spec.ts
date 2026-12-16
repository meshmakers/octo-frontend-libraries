import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Observable, defer, of, throwError } from 'rxjs';
import { FieldFilterOperatorsDto } from '@meshmakers/octo-services';
import { PersistentQueryCellEditorComponent } from './persistent-query-cell-editor.component';
import {
  GetSystemPersistentQueriesDtoGQL,
  GetSystemPersistentQueriesQueryVariablesDto
} from '../../graphQL/getSystemPersistentQueries';
import type { PersistentQueryCellSource } from '../../models/meshboard.models';
import { persistentQueryName, persistentQueryRtId, persistentQueryServerResult } from '../../testing/persistent-query-server.fixtures';

describe('PersistentQueryCellEditorComponent - query picker', () => {
  let fixture: ComponentFixture<PersistentQueryCellEditorComponent>;
  let cmp: PersistentQueryCellEditorComponent;
  let fetch: ReturnType<typeof vi.fn>;

  /** A tenant with 150 persistent queries behind the guarded asset repository. */
  function serveTenant(total = 150): void {
    fetch.mockImplementation((options: { variables?: GetSystemPersistentQueriesQueryVariablesDto }) =>
      defer(() => of(persistentQueryServerResult(total, options?.variables))));
  }

  function lastVariables(): GetSystemPersistentQueriesQueryVariablesDto | undefined {
    const options = fetch.mock.lastCall?.[0] as { variables?: GetSystemPersistentQueriesQueryVariablesDto } | undefined;
    return options?.variables;
  }

  /** First render: runs ngOnInit once and waits for its load. */
  async function render(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(() => {
    fetch = vi.fn();
    TestBed.configureTestingModule({
      imports: [PersistentQueryCellEditorComponent],
      providers: [
        provideNoopAnimations(),
        { provide: GetSystemPersistentQueriesDtoGQL, useValue: { fetch } }
      ]
    });
    fixture = TestBed.createComponent(PersistentQueryCellEditorComponent);
    cmp = fixture.componentInstance;
  });

  it('opens with a bounded first page inside variables', async () => {
    serveTenant();
    await cmp.ngOnInit();

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.lastCall?.[0]).toEqual({ variables: { first: 100, fieldFilters: undefined } });
    expect(cmp.queries).toHaveLength(100);
    expect(cmp.isLoading).toBe(false);
  });

  it('finds a query beyond the first page by server-side search', async () => {
    serveTenant();
    await cmp.ngOnInit();
    const wanted = persistentQueryName(142);
    expect(cmp.queries.some(q => q.name === wanted)).toBe(false);

    await cmp.onFilter('query 142');

    expect(lastVariables()).toEqual({
      first: 100,
      fieldFilters: [{ attributePath: 'name', operator: FieldFilterOperatorsDto.LikeDto, comparisonValue: 'query 142' }]
    });
    expect(cmp.queries.map(q => q.name)).toEqual([wanted]);
  });

  it('keeps the newest search result when an older one answers later', async () => {
    let releaseOld!: () => void;
    fetch.mockImplementationOnce((options: { variables?: GetSystemPersistentQueriesQueryVariablesDto }) =>
      new Observable(subscriber => {
        releaseOld = () => {
          subscriber.next(persistentQueryServerResult(150, options.variables));
          subscriber.complete();
        };
      }));
    fetch.mockImplementation((options: { variables?: GetSystemPersistentQueriesQueryVariablesDto }) =>
      of(persistentQueryServerResult(150, options.variables)));

    const old = cmp.onFilter('Query 1');
    await cmp.onFilter('Query 142');
    releaseOld();
    await old;

    expect(cmp.queries.map(q => q.name)).toEqual([persistentQueryName(142)]);
    expect(cmp.isLoading).toBe(false);
  });

  it('shows an error state instead of an endless spinner when the load fails', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    fetch.mockReturnValue(throwError(() => new Error('ASSET1007')));

    await render();

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(cmp.isLoading).toBe(false);
    expect(cmp.loadFailed).toBe(true);
    expect(cmp.queries).toEqual([]);
    expect(error).toHaveBeenCalled();
    const alert = (fixture.nativeElement as HTMLElement).querySelector('[role="alert"]');
    expect(alert?.textContent).toContain('Could not load the queries.');
  });

  it('clears the error state after a successful search', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    fetch.mockReturnValueOnce(throwError(() => new Error('down')));
    await render();
    expect(cmp.loadFailed).toBe(true);

    serveTenant();
    await cmp.onFilter('Query 00');
    fixture.detectChanges();

    expect(fetch).toHaveBeenCalledTimes(2);

    expect(cmp.loadFailed).toBe(false);
    expect(cmp.queries).toHaveLength(9);
    expect((fixture.nativeElement as HTMLElement).querySelector('[role="alert"]')).toBeNull();
  });

  describe('configured query beyond the first page', () => {
    const stored: PersistentQueryCellSource = {
      queryRtId: persistentQueryRtId(142),
      queryName: 'Stored name',
      queryFamily: 'streamData',
      queryMode: 'simpleCount',
      ignoreTimeFilter: true,
      entitySelectorId: 'site'
    };

    function variablesOf(call: unknown[]): GetSystemPersistentQueriesQueryVariablesDto | undefined {
      return (call[0] as { variables?: GetSystemPersistentQueriesQueryVariablesDto }).variables;
    }

    /** Opens the editor for `source`, changes the query mode and returns what it emits. */
    async function changeMode(source: PersistentQueryCellSource): Promise<PersistentQueryCellSource> {
      const emitted: PersistentQueryCellSource[] = [];
      cmp.sourceChange.subscribe(s => emitted.push(s));
      cmp.initialSource = source;
      cmp.selectors = [{ id: 'site', label: 'Site' } as (typeof cmp.selectors)[number]];
      await render();
      await fixture.whenStable(); // ngModel writes the combobox value asynchronously
      fixture.detectChanges();
      cmp.queryMode = 'aggregation';
      cmp.emit();
      expect(emitted).toHaveLength(1);
      return emitted[0];
    }

    function shownQuery(): string | undefined {
      return (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('kendo-combobox input')?.value;
    }

    function serveStreamDataTenant(lookup?: () => Observable<never>): void {
      fetch.mockImplementation((options: { variables?: GetSystemPersistentQueriesQueryVariablesDto }) =>
        lookup && options.variables?.first === 1
          ? lookup()
          : defer(() => of(persistentQueryServerResult(150, options.variables, 'System/SimpleSdQuery'))));
    }

    it('is loaded by its rtId with a bounded read and keeps family, time filter and selector', async () => {
      serveStreamDataTenant();

      // No stored family (older config): it comes from the loaded query.
      const source = await changeMode({ ...stored, queryFamily: undefined });

      expect(cmp.queries).toHaveLength(100);
      expect(cmp.selectedQuery?.name).toBe(persistentQueryName(142));
      expect(shownQuery()).toBe(persistentQueryName(142));
      expect(cmp.family).toBe('streamData');
      expect(source).toEqual(expect.objectContaining({
        queryRtId: stored.queryRtId, queryFamily: 'streamData', queryMode: 'aggregation',
        ignoreTimeFilter: true, entitySelectorId: 'site'
      }));
      expect(fetch.mock.calls.map(variablesOf)).toEqual([
        { first: 100, fieldFilters: undefined },
        { first: 1, fieldFilters: [{ attributePath: 'rtId', operator: FieldFilterOperatorsDto.EqualsDto, comparisonValue: stored.queryRtId }] }
      ]);
    });

    it('keeps the stored settings when the lookup fails', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      serveStreamDataTenant(() => throwError(() => new Error('down')));

      const source = await changeMode(stored);

      expect(shownQuery()).toBe('Stored name');
      expect(cmp.family).toBe('streamData');
      expect(source).toEqual(expect.objectContaining({ ...stored, queryMode: 'aggregation' }));
    });

    it('keeps time filter and selector of an older config without a family when the lookup fails', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      serveStreamDataTenant(() => throwError(() => new Error('down')));

      const source = await changeMode({ ...stored, queryFamily: undefined });

      expect(source).toEqual(expect.objectContaining({ queryRtId: stored.queryRtId, ignoreTimeFilter: true, entitySelectorId: 'site' }));
    });

    it.each<[string, PersistentQueryCellSource]>([
      ['with a stored family', stored],
      ['of an older config without a family', { ...stored, queryFamily: undefined }]
    ])('keeps time filter and selector when it is picked again after a failed lookup (%s)', async (_, source) => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      serveStreamDataTenant(() => throwError(() => new Error('down')));
      await changeMode(source);
      const emitted: PersistentQueryCellSource[] = [];
      cmp.sourceChange.subscribe(s => emitted.push(s));

      cmp.onQuerySelected({ rtId: source.queryRtId, name: 'Stored name' });

      expect(emitted).toEqual([expect.objectContaining({ queryRtId: source.queryRtId, ignoreTimeFilter: true, entitySelectorId: 'site' })]);
    });

    it('is not looked up again when the first page holds it', async () => {
      serveStreamDataTenant();

      await changeMode({ ...stored, queryRtId: persistentQueryRtId(7) });

      expect(cmp.selectedQuery?.name).toBe(persistentQueryName(7));
      expect(fetch).toHaveBeenCalledTimes(1);
    });
  });
});
