import { Component, Input, OnInit, inject, ViewChild, ChangeDetectionStrategy, Signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { WindowRef } from '@progress/kendo-angular-dialog';
import { ButtonsModule } from '@progress/kendo-angular-buttons';
import { InputsModule, NumericTextBoxModule } from '@progress/kendo-angular-inputs';
import { DropDownsModule } from '@progress/kendo-angular-dropdowns';
import { SVGIconModule } from '@progress/kendo-angular-icons';
import { columnsIcon, sortAscIcon, filterIcon, searchIcon, plusIcon, trashIcon } from '@progress/kendo-svg-icons';
import { NotificationService } from '@progress/kendo-angular-notification';
import {
  CkTypeSelectorInputComponent,
  AttributeSelectorDialogService,
  AttributeSortSelectorDialogService,
  FieldFilterEditorComponent,
  FieldFilterItem,
  AttributeSortItem,
  FilterVariable
} from '@meshmakers/octo-ui';
import {
  CkTypeSelectorItem,
  CkTypeSelectorService,
  AttributeItem,
  FieldFilterDto,
  SortDto,
  SortOrdersDto,
  GetCkTypeAvailableQueryColumnsDtoGQL
} from '@meshmakers/octo-services';
import { firstValueFrom } from 'rxjs';
import { TableColumn, EntitySelectorConfig, TableRowActionConfig, TableValueMarkerConfig, MeshBoardTimeShift } from '../../models/meshboard.models';
import { PersistentQueryItem } from '../../utils/runtime-entity-data-sources';
import { QueryFamily, queryFamily } from '../../utils/query-family';
import { QuerySelectorComponent } from '../../components/query-selector/query-selector.component';
import { SdTimeFilterToggleComponent } from '../../components/sd-time-filter-toggle/sd-time-filter-toggle.component';
import { SdTimeShiftEditorComponent } from '../../components/sd-time-shift-editor/sd-time-shift-editor.component';
import { normalizeTimeShift } from '../../utils/time-shift';
import { EntitySelectorScopePickerComponent } from '../../components/entity-selector-scope-picker/entity-selector-scope-picker.component';
import { MeshBoardStateService } from '../../services/meshboard-state.service';
import { QueryExecutorService } from '../../services/query-executor.service';
import { GetRuntimeQueryColumnsDtoGQL } from '../../graphQL/getRuntimeQueryColumns';
import { injectMeshBoardTexts } from '../../texts/meshboard-texts';
import { formatMeshBoardMessage } from '../../utils/meshboard-messages';
import { MESHBOARD_LABEL_RESOLVER, resolveMeshBoardLabel } from '../../utils/meshboard-labels';

/** Translation area of the table configuration dialog: keys `MM.OCTO_MESHBOARD.TABLE_CONFIG.<member>`. */
export const TABLE_CONFIG_I18N_AREA = 'TABLE_CONFIG';
/** English defaults of the table configuration dialog texts (mirrored in i18n/en.json). */
export const DEFAULT_TABLE_CONFIG_MESSAGES = {
  dataSource: 'Data Source',
  sourceRuntimeEntity: 'Runtime Entity',
  sourceQuery: 'Query',
  runtimeEntities: 'Runtime Entities',
  ckTypePlaceholder: 'Select a CK Type...',
  ckTypeDialogTitle: 'Select CK Type',
  ckTypeHint: 'Select the type of runtime entities for the table data.',
  columns: 'Columns',
  configureColumns: 'Configure Columns...',
  sorting: 'Sorting',
  configureSorting: 'Configure Sorting...',
  filters: 'Filters',
  query: 'Query',
  queryPlaceholder: 'Select a Query...',
  queryHint: 'Select a query to provide data for this table.',
  queryInfo: 'Query Info',
  infoName: 'Name:',
  infoDescription: 'Description:',
  infoTargetCkType: 'Target CK Type:',
  options: 'Options',
  pageSize: 'Page Size',
  sortable: 'Sortable',
  rowAction: 'Row Action',
  rowActionEnabled: 'Offer an action per row',
  actionLabel: 'Action Label',
  actionLabelPlaceholder: 'e.g. Details',
  rowActionHint: 'The app that shows the board handles the action and receives the row\'s values. Apps without a handler do not offer it.',
  valueMarkers: 'Value Markers',
  markerFieldAria: 'Marker column field',
  markerFieldPlaceholder: 'Column field',
  markerTooltipAria: 'Marker tooltip',
  markerTooltipPlaceholder: 'Tooltip',
  markerIcon: 'Marker icon',
  markerShowValue: 'Show value',
  removeMarker: 'Remove marker',
  addMarker: 'Add Marker',
  markersHint: 'A marker shows the icon with its tooltip when the column\'s value is above zero; otherwise the cell stays empty.',
  cancel: 'Cancel',
  save: 'Save',
  selectCkTypeFirst: 'Please select a CK Type first',
  selectColumnsTitle: 'Select Columns',
  configureSortingTitle: 'Configure Sorting',
  noColumnsSelected: 'No columns selected',
  columnsMore: '{columns} +{count} more',
  noSortingConfigured: 'No sorting configured',
};
import { LoadingOverlayComponent } from '../../components/loading-overlay/loading-overlay.component';
import { generatedColumnTitle, mergePersistentQueryColumns, mergeRuntimeEntityColumns } from './table-column-labels';
import { columnProbeWindow } from '../../utils/column-probe-window';
import { STREAM_DATA_RTID_FIELD, STREAM_DATA_TIMESTAMP_FIELD } from '../../utils/stream-data-row-fields';

/**
 * Data source type for table widget
 */
export type TableDataSourceType = 'runtimeEntity' | 'persistentQuery';

/**
 * Configuration result from the Table dialog
 */
export interface TableConfigResult {
  dataSourceType: TableDataSourceType;
  // For runtimeEntity:
  ckTypeId: string;
  columns: TableColumn[];
  sorting: SortDto[];
  filters: FieldFilterDto[];
  // For persistentQuery:
  queryRtId?: string;
  queryName?: string;
  /** Family of the selected persistent query — 'runtime' or 'streamData'. */
  queryFamily?: QueryFamily;
  /** Stream-data opt-out: keep the query's own time bounds, ignore the MeshBoard time filter. */
  ignoreTimeFilter?: boolean;
  timeShift?: MeshBoardTimeShift;
  /** Asset-scope binding: id of the entity selector whose selection scopes the stream-data query. */
  entitySelectorId?: string;
  // Common:
  pageSize: number;
  sortable: boolean;
  /** Row action handled by the host (AB#7728); undefined = none. */
  rowAction?: TableRowActionConfig;
  /** Marker columns (AB#7728); undefined = none. */
  valueMarkers?: TableValueMarkerConfig[];
}

/** Icons offered for a value marker (names of the table widget's status icon set). */
export const TABLE_VALUE_MARKER_ICONS: readonly string[] = [
  'exclamation-circle', 'warning-triangle', 'check-circle', 'x-circle', 'minus-circle', 'question-circle', 'circle'
];

/**
 * Configuration dialog for Table widgets.
 * Uses the standard dialogs from octo-ui for column, sorting, and filter configuration.
 */
@Component({
  selector: 'mm-table-config-dialog',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ButtonsModule,
    InputsModule,
    NumericTextBoxModule,
    DropDownsModule,
    SVGIconModule,
    CkTypeSelectorInputComponent,
    FieldFilterEditorComponent,
    QuerySelectorComponent,
    SdTimeFilterToggleComponent,
    SdTimeShiftEditorComponent,
    EntitySelectorScopePickerComponent,
    LoadingOverlayComponent
  ],
  providers: [
    AttributeSelectorDialogService,
    AttributeSortSelectorDialogService
  ],
  template: `
    <div class="config-container">

      <div class="config-form" [class.loading]="isLoadingInitial">
        <mm-loading-overlay [loading]="isLoadingInitial" />

        <!-- Data Source Type Selection -->
        <div class="form-field data-source-type">
          <label>{{ texts().dataSource }} <span class="required">*</span></label>
          <div class="radio-group">
            <label class="radio-label">
              <input type="radio"
                     name="dataSourceType"
                     value="runtimeEntity"
                     [(ngModel)]="dataSourceType"
                     (change)="onDataSourceTypeChange()"
                     kendoRadioButton />
              <span>{{ texts().sourceRuntimeEntity }}</span>
            </label>
            <label class="radio-label">
              <input type="radio"
                     name="dataSourceType"
                     value="persistentQuery"
                     [(ngModel)]="dataSourceType"
                     (change)="onDataSourceTypeChange()"
                     kendoRadioButton />
              <span>{{ texts().sourceQuery }}</span>
            </label>
          </div>
        </div>

        <!-- Runtime Entity Configuration -->
        @if (dataSourceType === 'runtimeEntity') {
          <!-- CK Type Selection -->
          <div class="form-field">
            <label>{{ texts().runtimeEntities }} <span class="required">*</span></label>
            <mm-ck-type-selector-input
              #ckTypeSelector
              [placeholder]="texts().ckTypePlaceholder"
              [minSearchLength]="2"
              [dialogTitle]="texts().ckTypeDialogTitle"
              [ngModel]="selectedCkType"
              (ckTypeSelected)="onCkTypeSelected($event)"
              (ckTypeCleared)="onCkTypeCleared()">
            </mm-ck-type-selector-input>
            <p class="field-hint">{{ texts().ckTypeHint }}</p>
          </div>

          <!-- Columns Configuration -->
          <div class="config-card">
            <div class="card-header">
              <kendo-svgicon [icon]="columnsIcon"></kendo-svgicon>
              <span class="card-title">{{ texts().columns }}</span>
              <span class="card-count">({{ selectedColumns.length }})</span>
            </div>
            <div class="card-content">
              <p class="config-summary">{{ getColumnsSummary() }}</p>
              <button kendoButton
                      fillMode="flat"
                      (click)="openColumnSelector()"
                      [disabled]="!selectedCkType">
                {{ texts().configureColumns }}
              </button>
            </div>
          </div>

          <!-- Sorting Configuration -->
          <div class="config-card">
            <div class="card-header">
              <kendo-svgicon [icon]="sortIcon"></kendo-svgicon>
              <span class="card-title">{{ texts().sorting }}</span>
              <span class="card-count">({{ sorting.length }})</span>
            </div>
            <div class="card-content">
              <p class="config-summary">{{ getSortingSummary() }}</p>
              <button kendoButton
                      fillMode="flat"
                      (click)="openSortSelector()"
                      [disabled]="!selectedCkType">
                {{ texts().configureSorting }}
              </button>
            </div>
          </div>

          <!-- Filters Section -->
          <div class="config-card filters-card">
            <div class="card-header">
              <kendo-svgicon [icon]="filterIcon"></kendo-svgicon>
              <span class="card-title">{{ texts().filters }}</span>
              <span class="card-count">({{ filters.length }})</span>
            </div>
            <div class="card-content filter-content">
              <mm-field-filter-editor
                #filterEditor
                [ckTypeId]="$safeNavigationMigration(selectedCkType?.rtCkTypeId)"
                [filters]="filters"
                [enableVariables]="filterVariables.length > 0"
                [availableVariables]="filterVariables"
                (filtersChange)="onFiltersChange($event)">
              </mm-field-filter-editor>
            </div>
          </div>
        }

        <!-- Query Configuration -->
        @if (dataSourceType === 'persistentQuery') {
          <div class="form-field">
            <label>{{ texts().query }} <span class="required">*</span></label>
            <mm-query-selector
              #querySelector
              [(ngModel)]="selectedPersistentQuery"
              (querySelected)="onQuerySelected($event)"
              [placeholder]="texts().queryPlaceholder"
              [hint]="texts().queryHint">
            </mm-query-selector>
          </div>

          <mm-sd-time-filter-toggle
            [family]="selectedQueryFamily"
            [(ignoreTimeFilter)]="ignoreTimeFilter">
          </mm-sd-time-filter-toggle>

          <mm-sd-time-shift-editor
            [family]="selectedQueryFamily"
            [ignoreTimeFilter]="ignoreTimeFilter"
            [(timeShift)]="timeShift">
          </mm-sd-time-shift-editor>

          <mm-entity-selector-scope-picker
            [family]="selectedQueryFamily"
            [selectors]="availableEntitySelectors"
            [(entitySelectorId)]="entitySelectorId">
          </mm-entity-selector-scope-picker>

          @if (selectedPersistentQuery) {
            <div class="config-card">
              <div class="card-header">
                <kendo-svgicon [icon]="searchIcon"></kendo-svgicon>
                <span class="card-title">{{ texts().queryInfo }}</span>
              </div>
              <div class="card-content query-info">
                <div class="info-row">
                  <span class="info-label">{{ texts().infoName }}</span>
                  <span class="info-value">{{ selectedPersistentQuery.name }}</span>
                </div>
                @if (selectedPersistentQuery.description) {
                  <div class="info-row">
                    <span class="info-label">{{ texts().infoDescription }}</span>
                    <span class="info-value">{{ selectedPersistentQuery.description }}</span>
                  </div>
                }
                @if (selectedPersistentQuery.queryCkTypeId) {
                  <div class="info-row">
                    <span class="info-label">{{ texts().infoTargetCkType }}</span>
                    <span class="info-value">{{ selectedPersistentQuery.queryCkTypeId }}</span>
                  </div>
                }
              </div>
            </div>

            <!-- Filters Section for Persistent Query -->
            <div class="config-card filters-card">
                <div class="card-header">
                  <kendo-svgicon [icon]="filterIcon"></kendo-svgicon>
                  <span class="card-title">{{ texts().filters }}</span>
                  <span class="card-count">({{ filters.length }})</span>
                </div>
                <div class="card-content filter-content">
                  <mm-field-filter-editor
                    [ckTypeId]="selectedPersistentQuery?.queryCkTypeId ?? undefined"
                    [filters]="filters"
                    [enableVariables]="filterVariables.length > 0"
                    [availableVariables]="filterVariables"
                    (filtersChange)="onFiltersChange($event)">
                  </mm-field-filter-editor>
                </div>
              </div>
          }
        }

        <!-- Table Options (common for both types) -->
        <div class="config-card options-card">
          <div class="card-header">
            <span class="card-title">{{ texts().options }}</span>
          </div>
          <div class="card-content options-content">
            <div class="form-field">
              <label>{{ texts().pageSize }}</label>
              <kendo-numerictextbox
                [(ngModel)]="form.pageSize"
                [min]="5"
                [max]="100"
                [step]="5"
                format="n0">
              </kendo-numerictextbox>
            </div>
            <div class="form-field checkbox-field">
              <label>
                <input type="checkbox" [(ngModel)]="form.sortable" kendoCheckBox />
                {{ texts().sortable }}
              </label>
            </div>
          </div>
        </div>

        <!-- Row Action (AB#7728) -->
        <div class="config-card row-action-card">
          <div class="card-header">
            <span class="card-title">{{ texts().rowAction }}</span>
          </div>
          <div class="card-content stacked-content">
            <div class="form-field checkbox-field">
              <label>
                <input type="checkbox" name="rowActionEnabled" [(ngModel)]="rowActionEnabled" kendoCheckBox />
                {{ texts().rowActionEnabled }}
              </label>
            </div>
            @if (rowActionEnabled) {
              <div class="form-field">
                <label>{{ texts().actionLabel }} <span class="required">*</span></label>
                <kendo-textbox name="rowActionLabel" [(ngModel)]="rowActionLabel" [placeholder]="texts().actionLabelPlaceholder"></kendo-textbox>
              </div>
            }
            <p class="field-hint">{{ texts().rowActionHint }}</p>
          </div>
        </div>

        <!-- Value Markers (AB#7728) -->
        <div class="config-card markers-card">
          <div class="card-header">
            <span class="card-title">{{ texts().valueMarkers }}</span>
            <span class="card-count">({{ valueMarkers.length }})</span>
          </div>
          <div class="card-content stacked-content">
            @for (marker of valueMarkers; track $index; let i = $index) {
              <div class="marker-row">
                <kendo-combobox
                  class="marker-field"
                  [data]="markerFieldOptions"
                  [allowCustom]="true"
                  [(ngModel)]="marker.field"
                  [ngModelOptions]="{ standalone: true }"
                  [inputAttributes]="{ 'aria-label': texts().markerFieldAria }"
                  [placeholder]="texts().markerFieldPlaceholder">
                </kendo-combobox>
                <kendo-textbox
                  class="marker-tooltip"
                  [(ngModel)]="marker.tooltip"
                  [ngModelOptions]="{ standalone: true }"
                  [inputAttributes]="{ 'aria-label': texts().markerTooltipAria }"
                  [placeholder]="texts().markerTooltipPlaceholder">
                </kendo-textbox>
                <kendo-dropdownlist
                  class="marker-icon"
                  [attr.aria-label]="texts().markerIcon"
                  [title]="texts().markerIcon"
                  [data]="markerIcons"
                  [(ngModel)]="marker.icon"
                  [ngModelOptions]="{ standalone: true }">
                </kendo-dropdownlist>
                <label class="marker-show-value">
                  <input type="checkbox" [(ngModel)]="marker.showValue" [ngModelOptions]="{ standalone: true }" kendoCheckBox />
                  {{ texts().markerShowValue }}
                </label>
                <button kendoButton fillMode="flat" [svgIcon]="removeIcon" [title]="texts().removeMarker" [attr.aria-label]="texts().removeMarker" (click)="removeValueMarker(i)"></button>
              </div>
            }
            <div>
              <button kendoButton fillMode="flat" [svgIcon]="addIcon" (click)="addValueMarker()">{{ texts().addMarker }}</button>
            </div>
            <p class="field-hint">{{ texts().markersHint }}</p>
          </div>
        </div>
      </div>

      <div class="action-bar mm-dialog-actions">
        <button kendoButton fillMode="flat" (click)="onCancel()">{{ texts().cancel }}</button>
        <button
          kendoButton
          themeColor="primary"
          [disabled]="!isValid"
          (click)="onSave()">
          {{ texts().save }}
        </button>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host { display: block; height: 100%; }
    .config-container { display: flex; flex-direction: column; height: 100%; }

    .config-form {
      display: flex;
      flex-direction: column;
      gap: 16px;
      flex: 1;
      overflow-y: auto;
      padding: 16px;
      position: relative;
    }

    .config-form.loading {
      pointer-events: none;
    }

    .form-field {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .form-field label {
      font-weight: 600;
      font-size: 0.9rem;
      color: var(--kendo-color-on-app-surface, #212529);
    }

    .required {
      color: var(--kendo-color-error, #dc3545);
    }

    .field-hint {
      margin: 0;
      font-size: 0.8rem;
      color: var(--kendo-color-subtle, #6c757d);
    }

    .config-card {
      padding: 12px 16px;
      background: var(--kendo-color-surface-alt, #f8f9fa);
      border: 1px solid var(--kendo-color-border, #dee2e6);
      border-radius: 4px;
    }

    .card-header {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 8px;
    }

    .card-header kendo-svgicon {
      color: var(--kendo-color-primary, #0d6efd);
    }

    .card-title {
      font-weight: 600;
      font-size: 0.95rem;
      color: var(--kendo-color-primary, #0d6efd);
    }

    .card-count {
      color: var(--kendo-color-subtle, #6c757d);
      font-size: 0.85rem;
    }

    .card-content {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
    }

    .config-summary {
      margin: 0;
      font-size: 0.85rem;
      color: var(--kendo-color-on-app-surface, #212529);
      flex: 1;
    }

    .filters-card .card-content {
      flex-direction: column;
      align-items: stretch;
    }

    .filter-content {
      width: 100%;
    }

    .options-card .options-content {
      display: flex;
      gap: 24px;
      align-items: flex-end;
    }

    .checkbox-field {
      flex-direction: row;
      align-items: center;
    }

    .checkbox-field label {
      display: flex;
      align-items: center;
      gap: 8px;
      cursor: pointer;
      color: var(--kendo-color-on-app-surface, #212529);
    }

    .stacked-content {
      flex-direction: column;
      align-items: stretch;
      gap: 8px;
    }

    .marker-row {
      display: flex;
      gap: 8px;
      align-items: center;
    }

    .marker-field, .marker-tooltip {
      flex: 1;
    }

    .marker-icon {
      width: 180px;
    }

    .marker-show-value {
      display: flex;
      align-items: center;
      gap: 4px;
      white-space: nowrap;
      cursor: pointer;
      color: var(--kendo-color-on-app-surface, #212529);
    }

    .data-source-type .radio-group {
      display: flex;
      gap: 24px;
    }

    .radio-label {
      display: flex;
      align-items: center;
      gap: 8px;
      cursor: pointer;
      font-weight: normal;
      color: var(--kendo-color-on-app-surface, #212529);
    }

    .radio-label span {
      color: var(--kendo-color-on-app-surface, #212529);
    }

    .query-info {
      flex-direction: column;
      align-items: stretch;
      gap: 8px;
    }

    .info-row {
      display: flex;
      gap: 8px;
    }

    .info-label {
      font-weight: 600;
      min-width: 100px;
      color: var(--kendo-color-subtle, #6c757d);
    }

    .info-value {
      flex: 1;
      color: var(--kendo-color-on-app-surface, #212529);
    }
  `]
})
export class TableConfigDialogComponent implements OnInit {
  private readonly ckTypeSelectorService = inject(CkTypeSelectorService);
  private readonly attributeSelectorDialog = inject(AttributeSelectorDialogService);
  private readonly attributeSortSelectorDialog = inject(AttributeSortSelectorDialogService);
  private readonly notificationService = inject(NotificationService);
  private readonly getCkTypeAvailableQueryColumnsGQL = inject(GetCkTypeAvailableQueryColumnsDtoGQL);
  private readonly stateService = inject(MeshBoardStateService);
  private readonly windowRef = inject(WindowRef);
  private readonly getRuntimeQueryColumnsGQL = inject(GetRuntimeQueryColumnsDtoGQL);
  private readonly queryExecutor = inject(QueryExecutorService);

  /** Dialog texts in the host language; they follow a language switch. */
  protected readonly texts: Signal<typeof DEFAULT_TABLE_CONFIG_MESSAGES>;

  constructor() {
    this.texts = injectMeshBoardTexts(TABLE_CONFIG_I18N_AREA, DEFAULT_TABLE_CONFIG_MESSAGES);
  }
  /** Fields the saved query returns now, loaded once per query rtId (AB#7655, kept explicit columns). */
  private queryFieldsLoad?: { rtId: string; fields: Promise<string[] | null> };

  @ViewChild('ckTypeSelector') ckTypeSelectorInput?: CkTypeSelectorInputComponent;
  @ViewChild('filterEditor') filterEditor?: FieldFilterEditorComponent;
  @ViewChild('querySelector') querySelector?: QuerySelectorComponent;

  // Initial values for editing
  @Input() initialDataSourceType?: TableDataSourceType;
  @Input() initialCkTypeId?: string;
  @Input() initialColumns?: TableColumn[];
  @Input() initialSorting?: { attributePath: string; sortOrder: string }[];
  @Input() initialFilters?: { attributePath: string; operator: string; comparisonValue: string }[];
  @Input() initialPageSize?: number;
  @Input() initialSortable?: boolean;
  @Input() initialQueryRtId?: string;
  @Input() initialQueryName?: string;
  @Input() initialQueryFamily?: QueryFamily;
  @Input() initialIgnoreTimeFilter?: boolean;
  @Input() initialTimeShift?: MeshBoardTimeShift;
  @Input() initialEntitySelectorId?: string;
  @Input() initialRowAction?: TableRowActionConfig;
  @Input() initialValueMarkers?: TableValueMarkerConfig[];

  protected readonly columnsIcon = columnsIcon;
  protected readonly sortIcon = sortAscIcon;
  protected readonly filterIcon = filterIcon;
  protected readonly searchIcon = searchIcon;
  protected readonly addIcon = plusIcon;
  protected readonly removeIcon = trashIcon;
  protected get markerIcons(): readonly string[] { return TABLE_VALUE_MARKER_ICONS; }

  // Row action and value markers (AB#7728)
  rowActionEnabled = false;
  rowActionLabel = '';
  valueMarkers: { field: string; tooltip: string; tooltips?: Record<string, string>; icon: string; color?: string; showValue?: boolean }[] = [];

  /** Field suggestions for markers: the configured columns (query columns are only known at run time). */
  get markerFieldOptions(): string[] {
    return this.dataSourceType === 'runtimeEntity' ? this.selectedColumns : [];
  }

  // Data source type selection
  dataSourceType: TableDataSourceType = 'runtimeEntity';

  // Runtime Entity configuration
  selectedCkType: CkTypeSelectorItem | null = null;
  isLoadingInitial = false;

  // Selected columns (attribute paths)
  selectedColumns: string[] = [];
  // Sorting configuration
  sorting: SortDto[] = [];
  // Filter configuration
  filters: FieldFilterItem[] = [];
  // Available attributes for the selected CK Type
  availableAttributes: AttributeItem[] = [];

  // Query configuration
  selectedPersistentQuery: PersistentQueryItem | null = null;
  ignoreTimeFilter = false;
  timeShift?: MeshBoardTimeShift;
  entitySelectorId?: string;

  // Variables for filter editor
  filterVariables: FilterVariable[] = [];

  /** Entity selectors available on the current MeshBoard (for the scope picker). */
  get availableEntitySelectors(): EntitySelectorConfig[] {
    return this.stateService.getEntitySelectors();
  }

  form = {
    pageSize: 10,
    sortable: true
  };

  get isValid(): boolean {
    if (this.rowActionEnabled && !this.rowActionLabel.trim()) {
      return false;
    }
    if (this.valueMarkers.some(m => !m.field?.trim() || !m.tooltip?.trim())) {
      return false;
    }
    if (this.dataSourceType === 'runtimeEntity') {
      return this.selectedCkType !== null && this.selectedColumns.length > 0;
    } else {
      return this.selectedPersistentQuery !== null;
    }
  }

  get selectedQueryFamily(): QueryFamily | null {
    return queryFamily(this.selectedPersistentQuery?.ckTypeId) ?? this.initialQueryFamily ?? null;
  }

  async ngOnInit(): Promise<void> {
    // Initialize filter variables from state service
    this.filterVariables = this.stateService.getVariables().map(v => ({
      name: v.name,
      label: v.label || v.name,
      type: v.type
    }));

    // Initialize data source type
    this.dataSourceType = this.initialDataSourceType ?? 'runtimeEntity';

    // Initialize form with initial values
    this.selectedColumns = this.initialColumns?.map(c => c.field) || [];
    this.form.pageSize = this.initialPageSize ?? 10;
    this.form.sortable = this.initialSortable ?? true;
    this.ignoreTimeFilter = this.initialIgnoreTimeFilter ?? false;
    this.timeShift = normalizeTimeShift(this.initialTimeShift);
    this.entitySelectorId = this.initialEntitySelectorId;
    this.rowActionEnabled = !!this.initialRowAction?.label;
    this.rowActionLabel = this.initialRowAction?.label ?? '';
    this.valueMarkers = (this.initialValueMarkers ?? []).map(m => ({
      field: m.field,
      tooltip: m.tooltip,
      ...(m.tooltips !== undefined ? { tooltips: m.tooltips } : {}),
      icon: m.icon ?? TABLE_VALUE_MARKER_ICONS[0],
      ...(m.color ? { color: m.color } : {}),
      ...(m.showValue ? { showValue: true } : {})
    }));

    // Convert initial sorting from string-based format to SortDto
    if (this.initialSorting) {
      this.sorting = this.initialSorting.map(s => ({
        attributePath: s.attributePath,
        sortOrder: s.sortOrder === 'AscendingDto' ? SortOrdersDto.AscendingDto : SortOrdersDto.DescendingDto
      }));
    }

    // Convert initial filters to FieldFilterItem (add IDs and convert operator)
    if (this.initialFilters) {
      let nextId = 1;
      this.filters = this.initialFilters.map(f => ({
        attributePath: f.attributePath,
        operator: f.operator as unknown as import('@meshmakers/octo-services').FieldFilterOperatorsDto,
        comparisonValue: f.comparisonValue,
        id: nextId++
      }));
    }

    if (this.dataSourceType === 'runtimeEntity' && this.initialCkTypeId) {
      await this.loadInitialValues();
    } else if (this.dataSourceType === 'persistentQuery' && this.initialQueryRtId) {
      // Use setTimeout to wait for ViewChild to be available after view init
      setTimeout(async () => {
        if (this.querySelector && this.initialQueryRtId) {
          const query = await this.querySelector.selectByRtId(this.initialQueryRtId);
          if (query) {
            this.selectedPersistentQuery = query;
          }
        }
      });
    }
  }

  private async loadInitialValues(): Promise<void> {
    if (!this.initialCkTypeId) return;

    this.isLoadingInitial = true;

    try {
      const ckType = await firstValueFrom(
        this.ckTypeSelectorService.getCkTypeByRtCkTypeId(this.initialCkTypeId)
      );

      if (ckType) {
        this.selectedCkType = ckType;
        await this.loadAvailableAttributes(ckType.rtCkTypeId);
      }
    } catch (error) {
      console.error('Error loading initial values:', error);
    } finally {
      this.isLoadingInitial = false;
    }
  }

  private async loadAvailableAttributes(ckTypeId: string): Promise<void> {
    try {
      const result = await firstValueFrom(this.getCkTypeAvailableQueryColumnsGQL.fetch({
        variables: { rtCkId: ckTypeId, first: 1000, includeNavigationProperties: true }
      }));

      const columns = result.data?.constructionKit?.types?.items?.[0]?.availableQueryColumns?.items || [];
      this.availableAttributes = columns
        .filter((c): c is NonNullable<typeof c> => c !== null)
        .map(c => ({
          attributePath: c.attributePath || '',
          attributeValueType: c.attributeValueType
        }));
    } catch (err) {
      console.error('Error loading available attributes:', err);
      this.availableAttributes = [];
    }
  }

  async onCkTypeSelected(ckType: CkTypeSelectorItem): Promise<void> {
    this.selectedCkType = ckType;
    await this.loadAvailableAttributes(ckType.rtCkTypeId);
  }

  onCkTypeCleared(): void {
    this.selectedCkType = null;
    this.availableAttributes = [];
    this.selectedColumns = [];
    this.sorting = [];
    this.filters = [];
  }

  // Query methods
  onDataSourceTypeChange(): void {
    // QuerySelectorComponent handles loading queries automatically
  }

  async onQuerySelected(query: PersistentQueryItem | null): Promise<void> {
    this.selectedPersistentQuery = query;
    this.filters = [];
  }

  async openColumnSelector(): Promise<void> {
    if (!this.selectedCkType?.fullName) {
      this.notificationService.show({
        content: this.texts().selectCkTypeFirst,
        hideAfter: 3000,
        position: { horizontal: 'right', vertical: 'top' },
        animation: { type: 'fade', duration: 400 },
        type: { style: 'warning', icon: true }
      });
      return;
    }

    const result = await this.attributeSelectorDialog.openAttributeSelector(
      this.selectedCkType.fullName,
      this.selectedColumns,
      this.texts().selectColumnsTitle
    );

    if (result?.confirmed && result.selectedAttributes) {
      this.selectedColumns = result.selectedAttributes.map(a => a.attributePath);
    }
  }

  async openSortSelector(): Promise<void> {
    if (!this.selectedCkType?.fullName) {
      this.notificationService.show({
        content: this.texts().selectCkTypeFirst,
        hideAfter: 3000,
        position: { horizontal: 'right', vertical: 'top' },
        animation: { type: 'fade', duration: 400 },
        type: { style: 'warning', icon: true }
      });
      return;
    }

    const preSelected: AttributeSortItem[] = this.sorting.map(s => ({
      attributePath: s.attributePath,
      attributeValueType: this.availableAttributes.find(a => a.attributePath === s.attributePath)?.attributeValueType || '',
      sortOrder: s.sortOrder === SortOrdersDto.AscendingDto ? 'ascending' : 'descending'
    }));

    const result = await this.attributeSortSelectorDialog.openAttributeSortSelector(
      this.selectedCkType.fullName,
      preSelected,
      this.texts().configureSortingTitle
    );

    if (result?.confirmed && result.selectedAttributes) {
      this.sorting = result.selectedAttributes
        .filter(a => a.sortOrder !== 'standard')
        .map(a => ({
          attributePath: a.attributePath,
          sortOrder: a.sortOrder === 'ascending' ? SortOrdersDto.AscendingDto : SortOrdersDto.DescendingDto
        }));
    }
  }

  addValueMarker(): void {
    this.valueMarkers = [...this.valueMarkers, { field: '', tooltip: '', icon: TABLE_VALUE_MARKER_ICONS[0] }];
  }

  removeValueMarker(index: number): void {
    this.valueMarkers = this.valueMarkers.filter((_, i) => i !== index);
  }

  /** Row action and markers of the result (AB#7728); keys are omitted when nothing is configured. */
  private rowExtrasResult(): Pick<TableConfigResult, 'rowAction' | 'valueMarkers'> {
    const label = this.rowActionLabel.trim();
    const markers: TableValueMarkerConfig[] = this.valueMarkers.map(m => ({
      field: m.field.trim(),
      tooltip: m.tooltip.trim(),
      ...(m.tooltips !== undefined ? { tooltips: m.tooltips } : {}),
      icon: m.icon,
      ...(m.color ? { color: m.color } : {}),
      ...(m.showValue ? { showValue: true } : {})
    }));
    return {
      ...(this.rowActionEnabled && label ? {
        rowAction: { label, ...(this.initialRowAction?.labels !== undefined ? { labels: this.initialRowAction.labels } : {}) }
      } : {}),
      ...(markers.length > 0 ? { valueMarkers: markers } : {})
    };
  }

  onFiltersChange(filters: FieldFilterItem[]): void {
    this.filters = filters;
  }

  /** Host translation of column titles (`MESHBOARD_LABEL_RESOLVER`); absent = the field path. */
  private readonly labelResolver = inject(MESHBOARD_LABEL_RESOLVER, { optional: true });

  /**
   * Label of a field in the summaries (AB#6082 M8, Ariadne O3): the attribute label the widget header shows
   * (`kind: 'columnTitle'`, the selected CK type or the query's type), the path itself when the host knows none.
   */
  private summaryLabel(field: string): string {
    const ckTypeId = this.dataSourceType === 'persistentQuery'
      ? this.selectedPersistentQuery?.queryCkTypeId ?? undefined
      : this.selectedCkType?.rtCkTypeId ?? undefined;
    const label = resolveMeshBoardLabel(this.labelResolver, {
      kind: 'columnTitle',
      ...(ckTypeId ? { ckTypeId } : {}),
      attribute: field,
      value: field,
      defaultText: field
    }).trim();
    return label || field;
  }

  getColumnsSummary(): string {
    if (this.selectedColumns.length === 0) return this.texts().noColumnsSelected;
    const labels = this.selectedColumns.map(field => this.summaryLabel(field));
    if (labels.length <= 3) return labels.join(', ');
    return formatMeshBoardMessage(this.texts().columnsMore, {
      columns: labels.slice(0, 3).join(', '),
      count: labels.length - 3
    });
  }

  getSortingSummary(): string {
    if (this.sorting.length === 0) return this.texts().noSortingConfigured;
    return this.sorting.map(s =>
      `${this.summaryLabel(s.attributePath)} ${s.sortOrder === SortOrdersDto.AscendingDto ? '↑' : '↓'}`
    ).join(', ');
  }

  /**
   * The fields a persistent query returns now (`null` when unknown or the lookup failed). Runtime
   * queries use the metadata-only column resolver; stream-data queries execute with `first: 1`
   * (no column-introspection endpoint) through `fetchStreamDataColumns`, which retries with a
   * time window for queries that need one (Integral, AB#7975), like the chart dialogs.
   */
  private loadQueryFields(rtId: string): Promise<string[] | null> {
    if (this.queryFieldsLoad?.rtId === rtId) {
      return this.queryFieldsLoad.fields;
    }
    const fields = (async (): Promise<string[] | null> => {
      try {
        const family = queryFamily(this.selectedPersistentQuery?.ckTypeId) ?? this.initialQueryFamily
          ?? await this.queryExecutor.resolveFamily(rtId);
        if (family === 'runtime') {
          // network-only: the query may have changed since its columns were cached.
          const result = await firstValueFrom(this.getRuntimeQueryColumnsGQL.fetch({
            variables: { rtId },
            fetchPolicy: 'network-only'
          }));
          const columns = result.data?.runtime?.runtimeQuery?.items?.[0]?.columns ?? [];
          return columns
            .map(c => c?.attributePath ?? '')
            .filter(path => path !== '');
        }
        // An Integral column needs from/to (AB#7921): the executor retries with the board's
        // window, or the last 24 hours when the board has no time filter (AB#7975).
        const columns = await this.queryExecutor.fetchStreamDataColumns(
          rtId, columnProbeWindow(this.stateService.resolveStreamDataTimeArgs()), { forceRefresh: true });
        return columns.map(c => c.attributePath).filter(path => !!path);
      } catch (error) {
        console.error('Error loading query columns:', error);
        return null;
      }
    })();
    this.queryFieldsLoad = { rtId, fields };
    return fields;
  }

  async onSave(): Promise<void> {
    if (this.dataSourceType === 'runtimeEntity' && this.selectedCkType) {
      // Convert selected columns to TableColumn format. Columns that stay selected on the same
      // CK type keep their authored properties (titles, valueLabels, width, format, ... — AB#7655).
      const sameDataSource = this.initialDataSourceType !== 'persistentQuery'
        && !!this.initialCkTypeId && this.selectedCkType.rtCkTypeId === this.initialCkTypeId;
      const columns: TableColumn[] = mergeRuntimeEntityColumns(
        this.selectedColumns, this.initialColumns, sameDataSource, field => this.formatColumnTitle(field));

      // Convert filters (remove IDs)
      const filterDtos: FieldFilterDto[] = this.filters.map(f => ({
        attributePath: f.attributePath,
        operator: f.operator,
        comparisonValue: f.comparisonValue
      }));

      this.windowRef.close({
        dataSourceType: 'runtimeEntity',
        ckTypeId: this.selectedCkType.rtCkTypeId,
        columns,
        sorting: this.sorting,
        filters: filterDtos,
        pageSize: this.form.pageSize,
        sortable: this.form.sortable,
        ...this.rowExtrasResult()
      });
    } else if (this.dataSourceType === 'persistentQuery' && this.selectedPersistentQuery) {
      // Convert filters (remove IDs)
      const queryFilterDtos: FieldFilterDto[] = this.filters.map(f => ({
        attributePath: f.attributePath,
        operator: f.operator,
        comparisonValue: f.comparisonValue
      }));

      // Derive family from the selected query's CK type so the runtime executor
      // can route correctly without an extra lookup.
      const query = this.selectedPersistentQuery;
      const family = queryFamily(query.ckTypeId) ?? this.initialQueryFamily ?? undefined;

      // Explicit (hand-authored) columns survive a save on the same query (AB#7655), minus the ones
      // the query no longer returns, plus the query's other columns as derived columns; a new query
      // starts without explicit columns (derived from the query at run time).
      const sameQuery = this.initialDataSourceType === 'persistentQuery' && query.rtId === this.initialQueryRtId;
      const queryFields = sameQuery && (this.initialColumns?.length ?? 0) > 0
        ? await this.loadQueryFields(query.rtId)
        : null;
      // A hand-authored `timestamp` / `rtId` column of a stream-data table reads the row fields
      // (AB#11807); the query does not list them as columns, so they are kept explicitly.
      const rowFields = family === 'streamData' ? [STREAM_DATA_TIMESTAMP_FIELD, STREAM_DATA_RTID_FIELD] : [];
      const columns = mergePersistentQueryColumns(
        this.initialColumns, sameQuery, queryFields, field => this.formatColumnTitle(field), rowFields);

      this.windowRef.close({
        dataSourceType: 'persistentQuery',
        ckTypeId: '', // Not used for persistent query
        columns,
        sorting: [],
        filters: queryFilterDtos,
        queryRtId: query.rtId,
        queryName: query.name,
        queryFamily: family,
        ignoreTimeFilter: this.ignoreTimeFilter,
        timeShift: family === 'streamData' ? normalizeTimeShift(this.timeShift) : undefined,
        entitySelectorId: this.entitySelectorId,
        pageSize: this.form.pageSize,
        sortable: this.form.sortable,
        ...this.rowExtrasResult()
      });
    }
  }

  private formatColumnTitle(field: string): string {
    // Convert camelCase/PascalCase to Title Case; the widget recognises this default (AB#6168).
    return generatedColumnTitle(field);
  }

  onCancel(): void {
    this.windowRef.close();
  }
}
