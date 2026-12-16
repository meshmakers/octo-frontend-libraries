import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Observable, defer, of, throwError } from 'rxjs';
import { FieldFilterOperatorsDto } from '@meshmakers/octo-services';
import { PersistentQueryCellEditorComponent } from './persistent-query-cell-editor.component';
import {
  GetSystemPersistentQueriesDtoGQL,
  GetSystemPersistentQueriesQueryVariablesDto
} from '../../graphQL/getSystemPersistentQueries';
import { persistentQueryName, persistentQueryServerResult } from '../../testing/persistent-query-server.fixtures';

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
});
