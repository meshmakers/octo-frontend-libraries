import { Component, EventEmitter, Input, OnInit, Output, inject, ChangeDetectionStrategy, Signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { InputsModule } from '@progress/kendo-angular-inputs';
import { DropDownsModule } from '@progress/kendo-angular-dropdowns';
import { GetSystemPersistentQueriesDtoGQL } from '../../graphQL/getSystemPersistentQueries';
import {
  PersistentQueryPickerItem,
  findPersistentQuery,
  loadPersistentQueryItems,
  persistentQueryPickerVariables
} from '../../utils/persistent-query-picker';
import { SelectedItemOptions } from '../../utils/selected-item-options';
import { EntitySelectorConfig, PersistentQueryCellMode, PersistentQueryCellSource } from '../../models/meshboard.models';
import { QueryFamily, queryFamily } from '../../utils/query-family';
import { SdTimeFilterToggleComponent } from '../sd-time-filter-toggle/sd-time-filter-toggle.component';
import { EntitySelectorScopePickerComponent } from '../entity-selector-scope-picker/entity-selector-scope-picker.component';
import { injectMeshBoardTexts } from '../../texts/meshboard-texts';

/** Translation area of the persistent-query cell editor: keys `MM.OCTO_MESHBOARD.PERSISTENT_QUERY_CELL_EDITOR.<member>`. */
export const PERSISTENT_QUERY_CELL_EDITOR_I18N_AREA = 'PERSISTENT_QUERY_CELL_EDITOR';
/** English defaults of the persistent-query cell editor texts (mirrored in i18n/en.json). */
export const DEFAULT_PERSISTENT_QUERY_CELL_EDITOR_MESSAGES = {
  persistentQuery: 'Persistent Query',
  selectQuery: 'Select a query...',
  queryMode: 'Query Mode',
  modeSimpleCount: 'Simple (total count)',
  modeAggregation: 'Aggregation (single value)',
  modeGroupedAggregation: 'Grouped aggregation',
  valueField: 'Value Field',
  valueFieldPlaceholder: 'e.g. amountvalue_sum',
  categoryField: 'Category Field',
  categoryFieldPlaceholder: 'e.g. operatingstatus',
  categoryValue: 'Category Value',
  categoryValuePlaceholder: 'value to match',
  noQueriesFound: 'No queries found.',
  loadQueriesFailed: 'Could not load the queries. Type to search again or reopen the dialog.',
};

/**
 * Reusable editor for a {@link PersistentQueryCellSource} (a single-value
 * persistent-query data source). Shared by the stats-grid stat editor and the
 * summary-card tile editor so both surface the identical runtime/stream-data
 * configuration UX (query picker, SD time-filter opt-out + asset-scope, query
 * mode and value/category fields). The runtime ↔ stream-data choice is derived
 * from the picked query's family — the SD-only controls hide for runtime queries.
 */
@Component({
  selector: 'mm-persistent-query-cell-editor',
  standalone: true,
  imports: [CommonModule, FormsModule, InputsModule, DropDownsModule, SdTimeFilterToggleComponent, EntitySelectorScopePickerComponent],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="pq-editor">
      <div class="pq-field">
        <label>{{ texts().persistentQuery }} <span class="required">*</span></label>
        <kendo-combobox
          [data]="queryOptions.of(queries, selectedQuery)"
          [textField]="'name'"
          [valueField]="'rtId'"
          [valuePrimitive]="false"
          [(ngModel)]="selectedQuery"
          [filterable]="true"
          (filterChange)="onFilter($event)"
          (closed)="queryOptions.closed()"
          (valueChange)="onQuerySelected($event)"
          [loading]="isLoading"
          [placeholder]="texts().selectQuery">
          <ng-template kendoComboBoxNoDataTemplate>
            {{ loadFailed ? texts().loadQueriesFailed : texts().noQueriesFound }}
          </ng-template>
        </kendo-combobox>
        @if (loadFailed) {
          <p class="pq-error" role="alert">{{ texts().loadQueriesFailed }}</p>
        }
      </div>

      <!-- Time filter: stream data only. Scope binding: both families (AB#7725). -->
      <mm-sd-time-filter-toggle
        [family]="family"
        [(ignoreTimeFilter)]="ignoreTimeFilter"
        (ignoreTimeFilterChange)="emit()">
      </mm-sd-time-filter-toggle>
      <mm-entity-selector-scope-picker
        [family]="family"
        [selectors]="selectors"
        [(entitySelectorId)]="entitySelectorId"
        (entitySelectorIdChange)="emit()">
      </mm-entity-selector-scope-picker>

      <div class="pq-field">
        <label>{{ texts().queryMode }}</label>
        <kendo-dropdownlist
          [data]="queryModeOptions()"
          textField="label"
          valueField="value"
          [valuePrimitive]="true"
          [(ngModel)]="queryMode"
          (valueChange)="emit()">
          <ng-template kendoDropDownListValueTemplate let-dataItem>{{ dataItem?.label }}</ng-template>
        </kendo-dropdownlist>
      </div>

      @if (queryMode === 'aggregation' || queryMode === 'groupedAggregation') {
        <div class="pq-field">
          <label>{{ texts().valueField }}</label>
          <kendo-textbox [(ngModel)]="queryValueField" (valueChange)="emit()" [placeholder]="texts().valueFieldPlaceholder"></kendo-textbox>
        </div>
      }

      @if (queryMode === 'groupedAggregation') {
        <div class="pq-field">
          <label>{{ texts().categoryField }}</label>
          <kendo-textbox [(ngModel)]="queryCategoryField" (valueChange)="emit()" [placeholder]="texts().categoryFieldPlaceholder"></kendo-textbox>
        </div>
        <div class="pq-field">
          <label>{{ texts().categoryValue }}</label>
          <kendo-textbox [(ngModel)]="queryCategoryValue" (valueChange)="emit()" [placeholder]="texts().categoryValuePlaceholder"></kendo-textbox>
        </div>
      }
    </div>
  `,
  styles: [`
    .pq-editor { display: flex; flex-direction: column; gap: 8px; }
    .pq-field { display: flex; flex-direction: column; gap: 4px; }
    .pq-field label { font-weight: 600; font-size: 0.85rem; }
    .required { color: var(--kendo-color-error, #dc3545); }
    .pq-error { margin: 0; font-size: 0.8rem; color: var(--kendo-color-error, #dc3545); }
  `]
})
export class PersistentQueryCellEditorComponent implements OnInit {
  private readonly getQueriesGQL = inject(GetSystemPersistentQueriesDtoGQL);

  @Input() initialSource?: PersistentQueryCellSource;
  @Input() selectors: EntitySelectorConfig[] = [];
  @Output() sourceChange = new EventEmitter<PersistentQueryCellSource>();

  queries: PersistentQueryPickerItem[] = [];
  selectedQuery: PersistentQueryPickerItem | null = null;
  protected readonly queryOptions = new SelectedItemOptions<PersistentQueryPickerItem>();
  isLoading = false;
  /** The last query load failed: the picker shows an error text instead of an endless spinner. */
  loadFailed = false;
  private loadSeq = 0;

  ignoreTimeFilter = false;
  entitySelectorId?: string;
  queryMode: PersistentQueryCellMode = 'simpleCount';
  queryValueField?: string;
  queryCategoryField?: string;
  queryCategoryValue?: string;

  protected readonly texts: Signal<typeof DEFAULT_PERSISTENT_QUERY_CELL_EDITOR_MESSAGES>;
  /** Query mode options in the host's language (labels follow a language switch). */
  readonly queryModeOptions: Signal<{ value: PersistentQueryCellMode; label: string }[]>;

  constructor() {
    this.texts = injectMeshBoardTexts(PERSISTENT_QUERY_CELL_EDITOR_I18N_AREA, DEFAULT_PERSISTENT_QUERY_CELL_EDITOR_MESSAGES);
    this.queryModeOptions = computed<{ value: PersistentQueryCellMode; label: string }[]>(() => {
      const texts = this.texts();
      return [
        { value: 'simpleCount', label: texts.modeSimpleCount },
        { value: 'aggregation', label: texts.modeAggregation },
        { value: 'groupedAggregation', label: texts.modeGroupedAggregation }
      ];
    });
  }

  /**
   * Family of the picked query, derived from its own CK type; the stored one while the configured query is
   * not loaded (yet, or because its lookup failed).
   */
  get family(): QueryFamily | undefined {
    return queryFamily(this.selectedQuery?.ckTypeId)
      ?? (this.isConfiguredQueryUnresolved ? this.initialSource?.queryFamily : undefined);
  }

  /** The configured query is still selected, but only its stored rtId and name are known. */
  private get isConfiguredQueryUnresolved(): boolean {
    return !!this.selectedQuery && !this.selectedQuery.ckTypeId && this.selectedQuery.rtId === this.initialSource?.queryRtId;
  }

  /** Time filter and selector apply; also while the family is unknown (older config, failed lookup), to keep what is stored. */
  private get keepsStreamDataSettings(): boolean {
    const family = this.family;
    return family === 'streamData' || (!family && this.isConfiguredQueryUnresolved);
  }

  async ngOnInit(): Promise<void> {
    const src = this.initialSource;
    if (src) {
      this.ignoreTimeFilter = src.ignoreTimeFilter ?? false;
      this.entitySelectorId = src.entitySelectorId;
      this.queryMode = src.queryMode ?? 'simpleCount';
      this.queryValueField = src.queryValueField;
      this.queryCategoryField = src.queryCategoryField;
      this.queryCategoryValue = src.queryCategoryValue;
      if (src.queryRtId) {
        this.selectedQuery = { rtId: src.queryRtId, name: src.queryName ?? src.queryRtId };
      }
    }
    await this.loadQueries();
    if (src?.queryRtId) {
      // The first page does not hold every query of the tenant.
      const configured = await findPersistentQuery(this.getQueriesGQL, src.queryRtId, this.queries);
      // Keep a query the author picked meanwhile.
      if (configured && this.isConfiguredQueryUnresolved) {
        this.selectedQuery = configured;
      }
    }
  }

  async onFilter(text: string): Promise<void> {
    this.queryOptions.filterChanged(text);
    await this.loadQueries(text);
  }

  onQuerySelected(query: PersistentQueryPickerItem | null): void {
    this.selectedQuery = query;
    // Reset SD-only state when the picked query is not a stream-data query.
    if (!this.keepsStreamDataSettings) {
      this.ignoreTimeFilter = false;
      this.entitySelectorId = undefined;
    }
    this.emit();
  }

  emit(): void {
    if (!this.selectedQuery) {
      // Emit an empty-rtId source so the parent can flag the cell invalid.
      this.sourceChange.emit({ queryRtId: '', queryMode: this.queryMode });
      return;
    }
    const source: PersistentQueryCellSource = {
      queryRtId: this.selectedQuery.rtId,
      queryName: this.selectedQuery.name,
      queryFamily: this.family,
      queryMode: this.queryMode,
      queryValueField: this.queryValueField || undefined,
      queryCategoryField: this.queryCategoryField || undefined,
      queryCategoryValue: this.queryCategoryValue || undefined,
      filters: this.initialSource?.filters
    };
    if (this.keepsStreamDataSettings) {
      if (this.ignoreTimeFilter) source.ignoreTimeFilter = true;
      if (this.entitySelectorId) source.entitySelectorId = this.entitySelectorId;
    }
    this.sourceChange.emit(source);
  }

  private async loadQueries(searchText?: string): Promise<void> {
    const seq = ++this.loadSeq;
    this.isLoading = true;
    try {
      const queries = await loadPersistentQueryItems(this.getQueriesGQL, persistentQueryPickerVariables(searchText));
      if (seq !== this.loadSeq) {
        return; // a newer search started meanwhile; its result wins
      }
      this.loadFailed = false;
      this.queries = queries;
    } catch (error) {
      if (seq === this.loadSeq) {
        console.error('Could not load persistent queries:', error);
        this.queries = [];
        this.loadFailed = true;
      }
    } finally {
      if (seq === this.loadSeq) {
        this.isLoading = false;
      }
    }
  }
}
