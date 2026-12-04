import {State} from '@progress/kendo-data-query/dist/npm/state';
import {BehaviorSubject, Observable} from 'rxjs';
import {ListViewComponent} from '../list-view/list-view.component';
import {EventEmitter, signal} from '@angular/core';
import {FetchResult} from '../models/fetchResult';

export interface FetchDataOptions {
  state: State;
  textSearch: string | null;
  /** When true, bypass cache and fetch fresh data from the server */
  forceRefresh?: boolean;
}

export interface FetchAgainOptions {
  /**
   * Reset paging to page 1 before refetching. Pass `true` whenever the data
   * source's own filters (quick-view/bar filters outside the Kendo grid state)
   * changed: the result set changes, so the current page offset would point
   * into stale data or past the end — mirroring `notifyFilterChange()` and the
   * text-search path, which already reset the page.
   */
  resetSkip?: boolean;
}

/**
 * Why the last fetch of a list failed, in a form a user can read (AB#8806): the server's error
 * code(s) and message, never a stack trace or raw JSON. Shown by `mm-list-view` in its error state.
 */
export interface ListLoadError {
  /** Error code(s) of the server, e.g. `MONGO_WAIT_QUEUE_FULL` or `ASSET1007`; `null` when none is known. */
  code: string | null;
  /** Message of the server or of the failed request; `null` when none is known. */
  message: string | null;
}

/** Longest message a {@link ListLoadError} keeps; longer server messages are cut with an ellipsis. */
const MAX_LOAD_ERROR_MESSAGE_LENGTH = 300;

/** First line of a message, trimmed and cut to {@link MAX_LOAD_ERROR_MESSAGE_LENGTH} (no stack trace lines). */
export function readableErrorMessage(message: unknown): string | null {
  if (typeof message !== 'string') {
    return null;
  }
  const firstLine = message.split(/\r?\n/)[0].trim();
  if (!firstLine) {
    return null;
  }
  return firstLine.length > MAX_LOAD_ERROR_MESSAGE_LENGTH
    ? `${firstLine.slice(0, MAX_LOAD_ERROR_MESSAGE_LENGTH - 1)}…`
    : firstLine;
}

export abstract class DataSourceBase {

  public readonly fetchAgainEvent = new EventEmitter<FetchAgainOptions | undefined>()

  private readonly _isLoading$ = new BehaviorSubject<boolean>(false);

  /** Observable indicating if the data source is currently loading data */
  public readonly isLoading$ = this._isLoading$.asObservable();

  /** Current loading state */
  public get isLoading(): boolean {
    return this._isLoading$.value;
  }

  private readonly _totalCount = signal<number | null>(null);

  /**
   * Total row count reported by the last fetch (`null` before the first result).
   * Kept current by MmListViewDataBindingDirective; lets host pages show the
   * overall count (e.g. in a header badge) without a second query.
   */
  public readonly totalCount = this._totalCount.asReadonly();

  /** Set the total row count (called by MmListViewDataBindingDirective) */
  public setTotalCount(count: number | null): void {
    this._totalCount.set(count);
  }

  private readonly _fetchFailure = signal<ListLoadError | null>(null);

  /**
   * Why the last fetch of the list failed (AB#8806), `null` after a successful fetch. Kept current by
   * MmListViewDataBindingDirective; `mm-list-view` shows its error state with retry while it is set.
   */
  public readonly fetchFailure = this._fetchFailure.asReadonly();

  /** Set or clear the load error (called by MmListViewDataBindingDirective) */
  public setFetchFailure(error: ListLoadError | null): void {
    this._fetchFailure.set(error);
  }

  protected constructor(public readonly listViewComponent: ListViewComponent) {
  }

  /** Set the loading state (called by MmListViewDataBindingDirective) */
  public setLoading(loading: boolean): void {
    this._isLoading$.next(loading);
  }

  public fetchAgain(options?: FetchAgainOptions): void {
    this.fetchAgainEvent.emit(options);
  }

  /**
   * Whether a failed fetch means the requested page offset lies beyond the
   * (shrunken) result set. MmListViewDataBindingDirective then recovers by
   * resetting to page 1 and refetching once instead of silently keeping the
   * previous rows on screen. Protocol-specific subclasses (e.g. the OctoMesh
   * GraphQL data source) override this; the default cannot tell and says no.
   */
  public isPageOutOfRangeError(_error: unknown): boolean {
    return false;
  }

  /**
   * Turns a failed fetch into the readable reason `mm-list-view` shows (AB#8806). The default reads
   * `message` of an `Error` or error-like object (first line only) and knows no code; protocol-specific
   * subclasses (e.g. the OctoMesh GraphQL data source) override it to read the server's error codes.
   */
  public describeFetchFailure(error: unknown): ListLoadError {
    const message = typeof error === 'object' && error !== null
      ? (error as Record<string, unknown>)['message']
      : error;
    return { code: null, message: readableErrorMessage(message) };
  }

  public abstract fetchData(queryOptions: FetchDataOptions): Observable<FetchResult | null>;
}
