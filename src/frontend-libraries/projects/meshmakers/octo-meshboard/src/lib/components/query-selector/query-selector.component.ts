import { Component, Input, Output, EventEmitter, ViewChild, AfterViewInit, OnChanges, SimpleChanges, inject, forwardRef, ChangeDetectionStrategy, Signal } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { EntitySelectInputComponent } from '@meshmakers/shared-ui';
import { FieldFilterOperatorsDto } from '@meshmakers/octo-services';
import { GetSystemPersistentQueriesDtoGQL } from '../../graphQL/getSystemPersistentQueries';
import { PersistentQueryItem } from '../../utils/runtime-entity-data-sources';
import { QueryFamily } from '../../utils/query-family';
import {
  DEFAULT_PERSISTENT_QUERY_DATA_SOURCES_MESSAGES,
  PERSISTENT_QUERY_DATA_SOURCES_I18N_AREA,
  PersistentQueryAutocompleteDataSource,
  PersistentQueryDialogDataSource
} from './persistent-query-data-sources';
import { injectMeshBoardTexts } from '../../texts/meshboard-texts';
import { injectEntitySelectTexts } from '../../texts/entity-select-texts';

/** Translation area of the query selector: keys `MM.OCTO_MESHBOARD.QUERY_SELECTOR.<member>`. */
export const QUERY_SELECTOR_I18N_AREA = 'QUERY_SELECTOR';
/** English defaults of the query selector texts (mirrored in i18n/en.json). */
export const DEFAULT_QUERY_SELECTOR_MESSAGES = {
  placeholder: 'Select a Query...',
  dialogTitle: 'Select Query',
  browse: 'Browse Queries...',
};

/**
 * Reusable component for selecting a persistent query.
 * Uses entity-select-input with autocomplete filtering and a dialog for detailed selection.
 *
 * Usage:
 * ```html
 * <mm-query-selector
 *   [(ngModel)]="selectedQuery"
 *   (querySelected)="onQuerySelected($event)"
 *   placeholder="Select a Query..."
 *   hint="Select a query to provide data for this widget.">
 * </mm-query-selector>
 * ```
 */
@Component({
  selector: 'mm-query-selector',
  standalone: true,
  imports: [
    EntitySelectInputComponent
  ],
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => QuerySelectorComponent),
      multi: true
    }
  ],
  template: `
    <div class="query-selector">
      <mm-entity-select-input
        #entitySelect
        [dataSource]="queryDataSource"
        [dialogDataSource]="queryDialogDataSource"
        [placeholder]="placeholder ?? texts().placeholder"
        [disabled]="disabled"
        [minSearchLength]="1"
        [dialogTitle]="texts().dialogTitle"
        [messages]="entitySelectTexts.input()"
        [dialogMessages]="entitySelectTexts.dialog()"
        [advancedSearchLabel]="texts().browse"
        (entitySelected)="onEntitySelected($event)"
        (entityCleared)="onEntityCleared()">
      </mm-entity-select-input>
      @if (hint) {
        <p class="field-hint">{{ hint }}</p>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .query-selector {
      width: 100%;
    }

    .field-hint {
      font-size: 0.85em;
      margin-top: 4px;
      opacity: 0.7;
    }
  `]
})
export class QuerySelectorComponent implements ControlValueAccessor, AfterViewInit, OnChanges {
  /** Texts of the entity search input and its dialog in the host language (follow a language switch). */
  readonly entitySelectTexts = injectEntitySelectTexts(1);
  private readonly getSystemPersistentQueriesGQL = inject(GetSystemPersistentQueriesDtoGQL);

  @ViewChild('entitySelect') entitySelect!: EntitySelectInputComponent;

  /** Placeholder text for the input; unset = "Select a Query..." in the host's language. */
  @Input() placeholder?: string;

  /** Hint text shown below the input */
  @Input() hint?: string;

  /** Whether the component is disabled */
  @Input() disabled = false;

  /**
   * Which query families to show in the picker.
   * Default: both runtime and stream-data.
   * Set to `['runtime']` for legacy widgets that cannot consume stream-data,
   * or `['streamData']` for stream-data-only pickers.
   *
   * Filtering happens client-side after a server-side fetch — small per-tenant
   * query counts make this acceptable; a server-side filter would require a
   * backend change.
   */
  @Input() acceptFamilies: readonly QueryFamily[] = ['runtime', 'streamData'];

  /** Emitted when a query is selected */
  @Output() querySelected = new EventEmitter<PersistentQueryItem | null>();

  /** Emitted when queries are loaded (emits the selected query in a single-item array for compatibility) */
  @Output() queriesLoaded = new EventEmitter<PersistentQueryItem[]>();

  queryDataSource!: PersistentQueryAutocompleteDataSource;
  queryDialogDataSource!: PersistentQueryDialogDataSource;

  private selectedQuery: PersistentQueryItem | null = null;

  // ControlValueAccessor callbacks
  private onChange: (value: PersistentQueryItem | null) => void = () => { /* noop */ };
  private onTouched: () => void = () => { /* noop */ };

  protected readonly texts: Signal<typeof DEFAULT_QUERY_SELECTOR_MESSAGES>;
  private readonly dataSourceTexts: Signal<typeof DEFAULT_PERSISTENT_QUERY_DATA_SOURCES_MESSAGES>;

  constructor() {
    this.texts = injectMeshBoardTexts(QUERY_SELECTOR_I18N_AREA, DEFAULT_QUERY_SELECTOR_MESSAGES);
    this.dataSourceTexts = injectMeshBoardTexts(PERSISTENT_QUERY_DATA_SOURCES_I18N_AREA, DEFAULT_PERSISTENT_QUERY_DATA_SOURCES_MESSAGES);
    this.rebuildDataSources();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['acceptFamilies']) {
      this.rebuildDataSources();
    }
  }

  private rebuildDataSources(): void {
    this.queryDataSource = new PersistentQueryAutocompleteDataSource(this.getSystemPersistentQueriesGQL, this.acceptFamilies);
    this.queryDialogDataSource = new PersistentQueryDialogDataSource(this.getSystemPersistentQueriesGQL, this.acceptFamilies, () => this.dataSourceTexts());
  }

  ngAfterViewInit(): void {
    // Forward any value that was set via writeValue() before the ViewChild was available
    if (this.selectedQuery && this.entitySelect) {
      this.entitySelect.writeValue(this.selectedQuery);
    }
  }

  /**
   * Called when an entity is selected from the autocomplete or dialog
   */
  onEntitySelected(entity: PersistentQueryItem): void {
    this.selectedQuery = entity;
    this.onChange(entity);
    this.onTouched();
    this.querySelected.emit(entity);
    this.queriesLoaded.emit([entity]);
  }

  /**
   * Called when the entity selection is cleared
   */
  onEntityCleared(): void {
    this.selectedQuery = null;
    this.onChange(null);
    this.onTouched();
    this.querySelected.emit(null);
  }

  /**
   * Sets the selected query by rtId (useful for loading existing config).
   * Fetches the query via GraphQL and populates the input.
   */
  async selectByRtId(rtId: string): Promise<PersistentQueryItem | null> {
    const result = await firstValueFrom(this.getSystemPersistentQueriesGQL.fetch({
      variables: {
        first: 1,
        fieldFilters: [{ attributePath: 'rtId', operator: FieldFilterOperatorsDto.EqualsDto, comparisonValue: rtId }]
      }
    }));

    const items = (result.data?.runtime?.systemPersistentQuery?.items ?? [])
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .map(item => ({
        rtId: item.rtId,
        name: item.name ?? '',
        description: item.description,
        ckTypeId: item.ckTypeId,
        queryCkTypeId: item.queryCkTypeId
      }));

    const query = items[0] ?? null;

    if (query) {
      this.selectedQuery = query;
      this.onChange(query);
      this.entitySelect.writeValue(query);
    }

    return query;
  }

  // ControlValueAccessor implementation
  writeValue(value: PersistentQueryItem | null): void {
    this.selectedQuery = value;
    if (this.entitySelect) {
      this.entitySelect.writeValue(value);
    }
  }

  registerOnChange(fn: (value: PersistentQueryItem | null) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.disabled = isDisabled;
  }
}
