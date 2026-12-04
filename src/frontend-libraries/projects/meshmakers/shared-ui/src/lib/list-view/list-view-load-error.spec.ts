import { Component, Directive, forwardRef, inject, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { CommandSettingsService } from '@meshmakers/shared-services';
import { GridComponent } from '@progress/kendo-angular-grid';
import { State } from '@progress/kendo-data-query/dist/npm/state';
import { Observable, of, Subject } from 'rxjs';
import { catchError } from 'rxjs/operators';

import { ListViewComponent } from './list-view.component';
import { MM_LIST_VIEW_MESSAGES, TableColumn } from './list-view.model';
import { MM_LANGUAGE } from '../i18n/mm-translate';
import { DataSourceBase, FetchDataOptions, ListLoadError, readableErrorMessage } from '../data-sources/data-source-base';
import { FetchResult, FetchResultBase } from '../models/fetchResult';

/** A server error as the OctoMesh API sends it: a code and a message, followed by a stack trace. */
class CodedError {
  constructor(readonly code: string, readonly message: string) {}
}

/** Every fetch waits until the test answers it with rows, an empty result or an error. */
@Directive({
  selector: '[mmTestManualDs]',
  standalone: true,
  providers: [{ provide: DataSourceBase, useExisting: forwardRef(() => ManualDataSourceDirective) }],
})
class ManualDataSourceDirective extends DataSourceBase {
  readonly calls: { state: State; textSearch: string | null }[] = [];
  private pending: Subject<FetchResult | null> | null = null;
  /** Like the AB#9826 sources: a failed later page is caught and answered with the rows already shown. */
  handleFollowUpErrors = false;
  /** The next fetchData() throws before it returns an observable (e.g. a filter it cannot translate). */
  throwOnNextFetch: unknown = null;
  private lastRows: FetchResult | null = null;

  constructor() {
    super(inject(ListViewComponent));
  }

  public override isPageOutOfRangeError(error: unknown): boolean {
    return (error as { pageOutOfRange?: boolean })?.pageOutOfRange === true;
  }

  public override describeFetchFailure(error: unknown): ListLoadError {
    if (error instanceof CodedError) {
      return { code: error.code, message: readableErrorMessage(error.message) };
    }
    return super.describeFetchFailure(error);
  }

  public fetchData(options: FetchDataOptions): Observable<FetchResult | null> {
    this.calls.push({ state: JSON.parse(JSON.stringify(options.state)), textSearch: options.textSearch });
    if (this.throwOnNextFetch) {
      const error = this.throwOnNextFetch;
      this.throwOnNextFetch = null;
      throw error;
    }
    this.pending = new Subject<FetchResult | null>();
    if (this.handleFollowUpErrors && (options.state.skip ?? 0) > 0) {
      const kept = this.lastRows;
      return this.pending.pipe(catchError(() => of(kept)));
    }
    return this.pending;
  }

  answerRows(count: number, total = 100): void {
    const skip = this.calls[this.calls.length - 1].state.skip ?? 0;
    const rows = Array.from({ length: count }, (_, i) => ({ name: `row-${skip + i}` }));
    this.lastRows = new FetchResultBase(rows, total);
    this.pending!.next(this.lastRows);
    this.pending!.complete();
  }

  answerEmpty(): void {
    this.pending!.next(new FetchResultBase([], 0));
    this.pending!.complete();
  }

  fail(error: unknown): void {
    this.pending!.error(error);
  }
}

@Component({
  standalone: true,
  imports: [ListViewComponent, ManualDataSourceDirective],
  template: `<mm-list-view mmTestManualDs [columns]="columns" [pageSize]="20"
                           [emptyState]="{ title: 'No data flows yet' }"></mm-list-view>`,
})
class HostComponent {
  columns: TableColumn[] = [{ field: 'name', displayName: 'Name', dataType: 'text' }];
}

/**
 * A failed read is an error state with the server reason and retry, never the empty state (AB#8806).
 */
describe('ListViewComponent error state of a failed read (AB#8806)', () => {
  let fixture: ComponentFixture<HostComponent>;
  let root: HTMLElement;
  let ds: ManualDataSourceDirective;
  let grid: GridComponent;

  /** The list follows the loading flag one macrotask late (asyncScheduler), so settle twice. */
  async function settle(): Promise<void> {
    for (let i = 0; i < 2; i++) {
      await new Promise(resolve => setTimeout(resolve));
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    }
  }

  const errorState = () => root.querySelector('[data-list-state="load-error"]');
  const pagerText = () => root.querySelector('.k-pager')?.textContent ?? '';
  const rowNames = () => ((grid.data as { data: { name: string }[] }).data ?? []).map(r => r.name);

  beforeEach(async () => {
    // The list persists search, sort and page per route; start every test without a remembered view.
    localStorage.clear();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [
        provideNoopAnimations(),
        provideRouter([]),
        { provide: CommandSettingsService, useValue: { navigateRelativeToRoute: {}, commandItems: [] } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(HostComponent);
    root = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    ds = fixture.debugElement.children[0].injector.get(ManualDataSourceDirective);
    grid = fixture.debugElement.query(By.directive(GridComponent)).componentInstance as GridComponent;
  });

  afterEach(() => vi.restoreAllMocks());

  it('shows the error state with code and message on a failed first page, never the empty state or "0 of 0"', async () => {
    ds.fail(new CodedError('MONGO_WAIT_QUEUE_FULL', 'The wait queue is full.\n   at Mongo.Driver.Pool.Wait()'));
    await settle();

    const state = errorState();
    expect(state).not.toBeNull();
    expect(state!.querySelector('[role="alert"]')?.textContent).toBe('Data could not be loaded');
    expect(state!.querySelector('.mm-empty-state__text')?.textContent)
      .toBe('The request failed. Try again; if it keeps failing, contact your administrator.');
    expect(state!.querySelector('.mm-empty-state__detail')?.textContent)
      .toBe('MONGO_WAIT_QUEUE_FULL: The wait queue is full.');
    expect(state!.querySelector('.mm-empty-state__icon')).not.toBeNull();
    expect(root.textContent).not.toContain('No data flows yet');
    expect(root.textContent).not.toContain('at Mongo.Driver');
    expect(pagerText()).not.toMatch(/0\s*-\s*0\s*of\s*0/);
    expect(root.querySelector('.k-pager'), 'the pager is hidden while the read failed').toBeNull();
    expect(ds.totalCount()).toBeNull();
  });

  it('drops the rows of the previous query when the next query fails', async () => {
    ds.answerRows(20);
    await settle();
    expect(rowNames().length).toBe(20);

    ds.listViewComponent.onExecuteFilter.emit('acme');
    ds.fail(new Error('Http failure response: 503 Service Unavailable'));
    await settle();

    expect(rowNames(), 'no rows of the previous query under the new one').toEqual([]);
    expect(errorState()?.querySelector('.mm-empty-state__detail')?.textContent)
      .toBe('Http failure response: 503 Service Unavailable');
  });

  it('runs exactly one fetch with the current state on retry and shows the rows on success', async () => {
    ds.listViewComponent.onExecuteFilter.emit('acme');
    ds.fail(new CodedError('ASSET1007', 'The query was refused.'));
    await settle();
    const callsBefore = ds.calls.length;

    const retry = errorState()!.querySelector<HTMLButtonElement>('.mm-empty-state__retry')!;
    expect(retry.textContent?.trim()).toBe('Try again');
    retry.click();
    retry.click(); // a second click while the fetch runs starts nothing
    fixture.detectChanges();

    expect(ds.calls.length, 'exactly one new fetch').toBe(callsBefore + 1);
    expect(ds.calls[ds.calls.length - 1].textSearch, 'with the current search').toBe('acme');
    expect(ds.calls[ds.calls.length - 1].state.skip).toBe(0);

    ds.answerRows(20);
    await settle();
    expect(errorState()).toBeNull();
    expect(rowNames()[0]).toBe('row-0');
    expect(root.querySelector('.k-pager')).not.toBeNull();
  });

  it('brings the error state back when the retry fails again', async () => {
    ds.fail(new CodedError('ASSET1007', 'The query was refused.'));
    await settle();

    errorState()!.querySelector<HTMLButtonElement>('.mm-empty-state__retry')!.click();
    fixture.detectChanges();
    await settle();
    expect(errorState(), 'hidden while the retry runs').toBeNull();

    ds.fail(new CodedError('ASSET1007', 'The query was refused again.'));
    await settle();
    expect(errorState()?.querySelector('.mm-empty-state__detail')?.textContent)
      .toBe('ASSET1007: The query was refused again.');
  });

  it('shows the empty state, not the error state, for a successful empty result', async () => {
    ds.answerEmpty();
    await settle();
    expect(errorState()).toBeNull();
    expect(root.querySelector('mm-empty-state')?.textContent).toContain('No data flows yet');
  });

  it('returns to page 1 on a page-out-of-range error without showing the error state', async () => {
    ds.answerRows(20);
    await settle();
    grid.pageChange.emit({ skip: 40, take: 20 });
    fixture.detectChanges();
    ds.fail({ pageOutOfRange: true });
    await settle();

    expect(ds.calls[ds.calls.length - 1].state.skip).toBe(0);
    expect(errorState()).toBeNull();
    ds.answerRows(20);
    await settle();
    expect(rowNames()[0]).toBe('row-0');
    expect(errorState()).toBeNull();
  });

  it('leaves a failed later page that the data source handles itself (follow-up banner, AB#9826) alone', async () => {
    // A data source that catches a failed follow-up read answers with the rows it has; the list keeps them.
    ds.handleFollowUpErrors = true;
    ds.answerRows(20);
    await settle();
    grid.pageChange.emit({ skip: 20, take: 20 });
    fixture.detectChanges();
    ds.fail(new Error('Http failure response: 503 Service Unavailable'));
    await settle();

    expect(errorState()).toBeNull();
    expect(ds.fetchFailure()).toBeNull();
    expect(rowNames()[0]).toBe('row-0');
    expect(rowNames().length).toBe(20);
    expect(root.querySelector('.k-pager')).not.toBeNull();
  });

  it('shows the error state when fetchData throws before it returns, never the previous rows', async () => {
    ds.answerRows(20);
    await settle();
    ds.throwOnNextFetch = new Error('Unsupported filter operator');
    ds.listViewComponent.onExecuteFilter.emit('acme');
    await settle();

    expect(rowNames(), 'no rows of the previous query under the new one').toEqual([]);
    expect(errorState()?.querySelector('.mm-empty-state__detail')?.textContent).toBe('Unsupported filter operator');
  });

  it('offers no export while the read failed (the file would be empty)', async () => {
    ds.fail(new Error('boom'));
    await settle();
    for (const id of ['excel', 'pdf', 'csv']) {
      const button = root.querySelector<HTMLButtonElement>(`button[data-command="${id}"]`);
      if (button) {
        expect(button.disabled, `${id} is disabled`).toBe(true);
      }
    }
    const listView = fixture.debugElement.children[0].componentInstance as ListViewComponent;
    const commands = (listView as unknown as { toolbarCommands: { id: string; disabled?: boolean }[] }).toolbarCommands;
    expect(commands.filter(c => ['excel', 'pdf', 'csv'].includes(c.id)).every(c => c.disabled)).toBe(true);
    expect(commands.find(c => c.id === 'refresh')?.disabled).toBeFalsy();

    ds.listViewComponent.onExecuteFilter.emit(null);
    ds.answerRows(20);
    await settle();
    expect((listView as unknown as { toolbarCommands: { id: string; disabled?: boolean }[] }).toolbarCommands
      .filter(c => ['excel', 'pdf', 'csv'].includes(c.id)).every(c => !c.disabled)).toBe(true);
  });

  it('takes the error texts from the list-view messages', async () => {
    const listView = fixture.debugElement.children[0].componentInstance as ListViewComponent;
    listView.messages = {
      loadErrorTitle: 'Daten konnten nicht geladen werden',
      loadErrorText: 'Die Anfrage ist fehlgeschlagen.',
      loadErrorRetry: 'Erneut versuchen',
    };
    ds.fail(new Error('boom'));
    await settle();

    const state = errorState()!;
    expect(state.querySelector('[role="alert"]')?.textContent).toBe('Daten konnten nicht geladen werden');
    expect(state.querySelector('.mm-empty-state__text')?.textContent).toBe('Die Anfrage ist fehlgeschlagen.');
    expect(state.querySelector('.mm-empty-state__retry')?.textContent?.trim()).toBe('Erneut versuchen');
    expect(state.querySelector('.mm-empty-state__retry-icon')?.getAttribute('aria-label')).toBe('Erneut versuchen');
  });
});

describe('MM_LIST_VIEW_MESSAGES app-wide translations (AB#8806)', () => {
  it('uses the app-wide texts under the list\'s own [messages] input', async () => {
    let language = 'de';
    await TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [
        provideNoopAnimations(),
        provideRouter([]),
        { provide: CommandSettingsService, useValue: { navigateRelativeToRoute: {}, commandItems: [] } },
        {
          provide: MM_LIST_VIEW_MESSAGES,
          useValue: () => language === 'de'
            ? { loadErrorTitle: 'Daten konnten nicht geladen werden', loadErrorRetry: 'Erneut versuchen' }
            : {},
        },
      ],
    }).compileComponents();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const listView = fixture.debugElement.children[0].componentInstance as ListViewComponent;
    expect(listView.messages.loadErrorTitle).toBe('Daten konnten nicht geladen werden');
    expect(listView.messages.loadErrorText, 'a member the app leaves out keeps the English default')
      .toBe('The request failed. Try again; if it keeps failing, contact your administrator.');

    // The list's own input wins over the app-wide text; the function is read again.
    language = 'en';
    listView.messages = { loadErrorRetry: 'Retry now', loadErrorTitle: undefined };
    expect(listView.messages.loadErrorRetry).toBe('Retry now');
    expect(listView.messages.loadErrorTitle).toBe('Data could not be loaded');
    vi.restoreAllMocks();
  });

  it('follows a language switch of the host (MM_LANGUAGE) for a list created before it', async () => {
    const language = signal('en');
    await TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [
        provideNoopAnimations(),
        provideRouter([]),
        { provide: CommandSettingsService, useValue: { navigateRelativeToRoute: {}, commandItems: [] } },
        { provide: MM_LANGUAGE, useValue: language },
        {
          provide: MM_LIST_VIEW_MESSAGES,
          useValue: () => language() === 'de' ? { loadErrorTitle: 'Daten konnten nicht geladen werden' } : {},
        },
      ],
    }).compileComponents();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const listView = fixture.debugElement.children[0].componentInstance as ListViewComponent;
    listView.messages = { loadErrorRetry: 'Nochmal' };
    expect(listView.messages.loadErrorTitle).toBe('Data could not be loaded');

    language.set('de');
    fixture.detectChanges();
    expect(listView.messages.loadErrorTitle).toBe('Daten konnten nicht geladen werden');
    expect(listView.messages.loadErrorRetry, 'the list\'s own input still wins').toBe('Nochmal');
    vi.restoreAllMocks();
  });
});

describe('readableErrorMessage (AB#8806)', () => {
  it('keeps the first line only and cuts very long messages', () => {
    expect(readableErrorMessage('first\nsecond')).toBe('first');
    expect(readableErrorMessage('  ')).toBeNull();
    expect(readableErrorMessage(42)).toBeNull();
    const long = readableErrorMessage('x'.repeat(400))!;
    expect(long.length).toBe(300);
    expect(long.endsWith('…')).toBe(true);
  });
});
