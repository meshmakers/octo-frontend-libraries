import { Component, Input, OnInit, AfterViewInit, inject, ViewChild, ChangeDetectionStrategy, Signal, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { WindowRef } from '@progress/kendo-angular-dialog';
import { ButtonsModule } from '@progress/kendo-angular-buttons';
import { InputsModule } from '@progress/kendo-angular-inputs';
import { DropDownsModule } from '@progress/kendo-angular-dropdowns';
import { SVGIconModule } from '@progress/kendo-angular-icons';
import { searchIcon, chartPieIcon, plusIcon, trashIcon } from '@progress/kendo-svg-icons';
import { firstValueFrom } from 'rxjs';
import { PieChartType, PieChartLabelPosition, CkQueryTarget, DataSourceType, WidgetFilterConfig, EntitySelectorConfig, ChartValueLabels, LocalizedChartValueLabels, MeshBoardTimeShift } from '../../models/meshboard.models';
import { GetRuntimeQueryColumnsDtoGQL } from '../../graphQL/getRuntimeQueryColumns';
import { QueryExecutorService } from '../../services/query-executor.service';
import { WidgetConfigResult } from '../../services/widget-registry.service';
import { MeshBoardStateService } from '../../services/meshboard-state.service';
import { FieldFilterEditorComponent, FieldFilterItem, FilterVariable } from '@meshmakers/octo-ui';
import { FieldFilterDto, FieldFilterOperatorsDto } from '@meshmakers/octo-services';
import { PersistentQueryItem, QueryColumnItem } from '../../utils/runtime-entity-data-sources';
import { QueryFamily, queryFamily } from '../../utils/query-family';
import { QuerySelectorComponent } from '../../components/query-selector/query-selector.component';
import { SdTimeFilterToggleComponent } from '../../components/sd-time-filter-toggle/sd-time-filter-toggle.component';
import { SdTimeShiftEditorComponent } from '../../components/sd-time-shift-editor/sd-time-shift-editor.component';
import { normalizeTimeShift } from '../../utils/time-shift';
import { EntitySelectorScopePickerComponent } from '../../components/entity-selector-scope-picker/entity-selector-scope-picker.component';
import { LoadingOverlayComponent } from '../../components/loading-overlay/loading-overlay.component';
import { columnProbeWindow } from '../../utils/column-probe-window';
import { ValueLabelsEditorComponent } from '../../components/value-labels-editor/value-labels-editor.component';
import { fromValueLabelRows, toValueLabelRows, ValueLabelRow } from '../../utils/chart-value-labels';
import { injectMeshBoardTexts } from '../../texts/meshboard-texts';

/** Translation area of the pie chart configuration dialog: keys `MM.OCTO_MESHBOARD.PIE_CHART_CONFIG.<member>`. */
export const PIE_CHART_CONFIG_I18N_AREA = 'PIE_CHART_CONFIG';
/** English defaults of the pie chart configuration dialog texts (mirrored in i18n/en.json). */
export const DEFAULT_PIE_CHART_CONFIG_MESSAGES = {
  dataSourceSection: 'Data Source',
  dataSourceType: 'Data Source Type',
  dataSourceQuery: 'Query',
  dataSourceCkQuery: 'Construction Kit Query',
  query: 'Query',
  queryPlaceholder: 'Select a Query...',
  queryHint: 'Select a grouped aggregation query for the chart data.',
  queryTarget: 'Query Target',
  queryTargetHint: 'What to query from the Construction Kit.',
  targetModels: 'Models',
  targetTypes: 'Types',
  targetAttributes: 'Attributes',
  targetAssociationRoles: 'Association Roles',
  targetEnums: 'Enums',
  targetRecords: 'Records',
  groupBy: 'Group By',
  groupByHint: 'Field to group results by for chart segments.',
  groupByModelState: 'Model State',
  groupByIsAbstract: 'Is Abstract',
  fieldMappingSection: 'Field Mapping',
  categoryField: 'Category Field',
  categoryFieldPlaceholder: 'Select category field...',
  categoryFieldHint: 'Field used for category labels (e.g., legalEntityType).',
  valueField: 'Value Field',
  valueFieldPlaceholder: 'Select value field...',
  valueFieldHint: 'Field used for numeric values (e.g., count, sum).',
  filtersSection: 'Filters',
  categoryNamesSection: 'Category Names',
  chartOptionsSection: 'Chart Options',
  chartType: 'Chart Type',
  chartTypePie: 'Pie',
  chartTypeDonut: 'Donut',
  displayMode: 'Display Mode',
  displayModeLegend: 'Legend',
  displayModeLabels: 'Labels',
  legendPosition: 'Legend Position',
  positionTop: 'Top',
  positionBottom: 'Bottom',
  positionLeft: 'Left',
  positionRight: 'Right',
  labelPosition: 'Label Position',
  labelPositionDefault: 'Default',
  labelPositionOutside: 'Outside (with connector lines)',
  labelPositionInside: 'Inside',
  labelPositionNone: 'None',
  hideLabelsBelow: 'Hide labels of slices below (%)',
  hideLabelsBelowHint: 'Small neighbouring slices no longer overlap; 0 labels every slice.',
  categoryColors: 'Category Colours',
  categoryColorsHint: 'Raw category value or label → hex colour, CSS variable (--brand-paid) or status (success, warning, error, info). Others use the theme palette.',
  categoryPlaceholder: 'Category (e.g. PAID)',
  categoryAria: 'Category',
  colorPlaceholder: '#2fb37a or --token',
  colorAria: 'Colour',
  pickColor: 'Pick colour',
  removeCategoryColor: 'Remove category colour',
  remove: 'Remove',
  addCategoryColor: 'Add category colour',
  cancel: 'Cancel',
  save: 'Save',
};

/**
 * Configuration result from the Pie Chart dialog
 */
export interface PieChartConfigResult extends WidgetConfigResult {
  dataSourceType: DataSourceType;
  // Persistent Query fields
  queryRtId?: string;
  queryName?: string;
  queryFamily?: QueryFamily;
  ignoreTimeFilter?: boolean;
  timeShift?: MeshBoardTimeShift;
  /** Asset-scope binding: id of the entity selector whose selection scopes the stream-data query. */
  entitySelectorId?: string;
  categoryField: string;
  valueField: string;
  // Construction Kit Query fields
  ckQueryTarget?: CkQueryTarget;
  ckGroupBy?: string;
  // Chart options
  chartType: PieChartType;
  showLabels: boolean;
  showLegend: boolean;
  legendPosition: 'top' | 'bottom' | 'left' | 'right';
  /** Colour per category (AB#5622); absent = default colours. */
  categoryColors?: Record<string, string>;
  /** Name per raw category value (AB#7235); absent = none. */
  categoryLabels?: ChartValueLabels;
  /** Slice label position (AB#5622); absent = chart default. */
  labelPosition?: PieChartLabelPosition;
  /** Hide labels of slices below this share in percent (AB#5622); absent = all labelled. */
  hideLabelsBelowPercent?: number;
  // Filters
  filters?: FieldFilterDto[];
}

/**
 * Configuration dialog for Pie Chart widgets.
 */
@Component({
  selector: 'mm-pie-chart-config-dialog',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ButtonsModule,
    InputsModule,
    DropDownsModule,
    SVGIconModule,
    FieldFilterEditorComponent,
    QuerySelectorComponent,
    SdTimeFilterToggleComponent,
    SdTimeShiftEditorComponent,
    EntitySelectorScopePickerComponent,
    LoadingOverlayComponent,
    ValueLabelsEditorComponent
  ],
  template: `
    <div class="config-container">

      <div class="config-form" [class.loading]="isLoadingInitial">
        <mm-loading-overlay [loading]="isLoadingInitial" />

        <!-- Data Source Type Section -->
        <div class="config-section">
          <h3 class="section-title">{{ texts().dataSourceSection }}</h3>

          <div class="form-field">
            <label>{{ texts().dataSourceType }} <span class="required">*</span></label>
            <kendo-dropdownlist
              [data]="dataSourceTypes()"
              [textField]="'label'"
              [valueField]="'value'"
              [valuePrimitive]="true"
              [(ngModel)]="form.dataSourceType"
              (valueChange)="onDataSourceTypeChange($event)">
              <ng-template kendoDropDownListValueTemplate let-dataItem>{{ dataItem?.label }}</ng-template>
            </kendo-dropdownlist>
          </div>

          <!-- Query Options -->
          @if (form.dataSourceType === 'persistentQuery') {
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

            <!-- Stream-data: opt out of the MeshBoard time-filter binding -->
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
          }

          <!-- Construction Kit Query Options -->
          @if (form.dataSourceType === 'constructionKitQuery') {
            <div class="form-field">
              <label>{{ texts().queryTarget }} <span class="required">*</span></label>
              <kendo-dropdownlist
                [data]="ckQueryTargets()"
                [textField]="'label'"
                [valueField]="'value'"
                [valuePrimitive]="true"
                [(ngModel)]="form.ckQueryTarget"
                (valueChange)="onCkQueryTargetChange($event)">
                <ng-template kendoDropDownListValueTemplate let-dataItem>{{ dataItem?.label }}</ng-template>
              </kendo-dropdownlist>
              <p class="field-hint">{{ texts().queryTargetHint }}</p>
            </div>

            <div class="form-field">
              <label>{{ texts().groupBy }} <span class="required">*</span></label>
              <kendo-dropdownlist
                [data]="ckGroupByOptions()"
                [textField]="'label'"
                [valueField]="'value'"
                [valuePrimitive]="true"
                [(ngModel)]="form.ckGroupBy">
                <ng-template kendoDropDownListValueTemplate let-dataItem>{{ dataItem?.label }}</ng-template>
              </kendo-dropdownlist>
              <p class="field-hint">{{ texts().groupByHint }}</p>
            </div>
          }
        </div>

        <!-- Field Mapping Section (only for persistent queries) -->
        @if (form.dataSourceType === 'persistentQuery' && selectedPersistentQuery && queryColumns.length > 0) {
          <div class="config-section">
            <h3 class="section-title">{{ texts().fieldMappingSection }}</h3>

            <div class="form-field">
              <label>{{ texts().categoryField }} <span class="required">*</span></label>
              <kendo-combobox
                [data]="queryColumns"
                [textField]="'attributePath'"
                [valueField]="'attributePath'"
                [valuePrimitive]="true"
                [(ngModel)]="form.categoryField"
                [placeholder]="texts().categoryFieldPlaceholder">
                <ng-template kendoComboBoxItemTemplate let-dataItem>
                  <div class="column-item">
                    <span class="column-path">{{ dataItem.attributePath }}</span>
                    <span class="column-type">{{ dataItem.attributeValueType }}</span>
                  </div>
                </ng-template>
              </kendo-combobox>
              <p class="field-hint">{{ texts().categoryFieldHint }}</p>
            </div>

            <div class="form-field">
              <label>{{ texts().valueField }} <span class="required">*</span></label>
              <kendo-combobox
                [data]="queryColumns"
                [textField]="'attributePath'"
                [valueField]="'attributePath'"
                [valuePrimitive]="true"
                [(ngModel)]="form.valueField"
                [placeholder]="texts().valueFieldPlaceholder">
                <ng-template kendoComboBoxItemTemplate let-dataItem>
                  <div class="column-item">
                    <span class="column-path">{{ dataItem.attributePath }}</span>
                    <span class="column-type">{{ dataItem.attributeValueType }}</span>
                  </div>
                </ng-template>
              </kendo-combobox>
              <p class="field-hint">{{ texts().valueFieldHint }}</p>
            </div>
          </div>
        }

        <!-- Filters Section (only for persistent queries with a CK type) -->
        @if (form.dataSourceType === 'persistentQuery' && selectedPersistentQuery?.queryCkTypeId) {
          <div class="config-section">
            <h3 class="section-title">{{ texts().filtersSection }}</h3>
            <mm-field-filter-editor
              [ckTypeId]="selectedPersistentQuery?.queryCkTypeId ?? undefined"
              [filters]="filters"
              [enableVariables]="filterVariables.length > 0"
              [availableVariables]="filterVariables"
              (filtersChange)="onFiltersChange($event)">
            </mm-field-filter-editor>
          </div>
        }

        <!-- Category Names Section (AB#7235) -->
        <div class="config-section" data-pie-category-labels>
          <h3 class="section-title">{{ texts().categoryNamesSection }}</h3>
          <mm-value-labels-editor [(rows)]="categoryLabelRows" subject="category"></mm-value-labels-editor>
        </div>

        <!-- Chart Options Section -->
        <div class="config-section">
          <h3 class="section-title">{{ texts().chartOptionsSection }}</h3>

          <div class="form-field">
            <label>{{ texts().chartType }}</label>
            <div class="radio-group">
              <label class="radio-label">
                <input type="radio"
                       name="chartType"
                       value="pie"
                       [(ngModel)]="form.chartType"
                       kendoRadioButton />
                <span>{{ texts().chartTypePie }}</span>
              </label>
              <label class="radio-label">
                <input type="radio"
                       name="chartType"
                       value="donut"
                       [(ngModel)]="form.chartType"
                       kendoRadioButton />
                <span>{{ texts().chartTypeDonut }}</span>
              </label>
            </div>
          </div>

          <div class="form-field">
            <label>{{ texts().displayMode }}</label>
            <div class="radio-group">
              <label class="radio-label">
                <input type="radio"
                       name="displayMode"
                       value="legend"
                       [(ngModel)]="form.displayMode"
                       kendoRadioButton />
                <span>{{ texts().displayModeLegend }}</span>
              </label>
              <label class="radio-label">
                <input type="radio"
                       name="displayMode"
                       value="labels"
                       [(ngModel)]="form.displayMode"
                       kendoRadioButton />
                <span>{{ texts().displayModeLabels }}</span>
              </label>
            </div>
          </div>

          @if (form.displayMode === 'legend') {
            <div class="form-field">
              <label>{{ texts().legendPosition }}</label>
              <kendo-dropdownlist
                [data]="legendPositions()"
                [textField]="'label'"
                [valueField]="'value'"
                [valuePrimitive]="true"
                [(ngModel)]="form.legendPosition">
                <ng-template kendoDropDownListValueTemplate let-dataItem>{{ dataItem?.label }}</ng-template>
              </kendo-dropdownlist>
            </div>
          }

          @if (form.displayMode === 'labels') {
            <div class="form-field">
              <label for="pie-label-position">{{ texts().labelPosition }}</label>
              <kendo-dropdownlist
                id="pie-label-position"
                data-pie-label-position
                [data]="labelPositions()"
                [textField]="'label'"
                [valueField]="'value'"
                [valuePrimitive]="true"
                [(ngModel)]="form.labelPosition">
                <ng-template kendoDropDownListValueTemplate let-dataItem>{{ dataItem?.label }}</ng-template>
              </kendo-dropdownlist>
            </div>
            <div class="form-field">
              <label for="pie-hide-labels-below">{{ texts().hideLabelsBelow }}</label>
              <kendo-numerictextbox
                id="pie-hide-labels-below"
                data-pie-hide-labels-below
                [min]="0"
                [max]="50"
                [decimals]="1"
                [format]="'n1'"
                [(ngModel)]="form.hideLabelsBelowPercent">
              </kendo-numerictextbox>
              <span class="section-hint">{{ texts().hideLabelsBelowHint }}</span>
            </div>
          }

          <div class="form-field" data-pie-category-colors>
            <label>{{ texts().categoryColors }}</label>
            <span class="section-hint">{{ texts().categoryColorsHint }}</span>
            @for (entry of categoryColorRows; track entry.id) {
              <div class="category-color-row">
                <kendo-textbox [(ngModel)]="entry.category" [placeholder]="texts().categoryPlaceholder" [attr.aria-label]="texts().categoryAria"></kendo-textbox>
                <kendo-textbox [(ngModel)]="entry.color" [placeholder]="texts().colorPlaceholder" [attr.aria-label]="texts().colorAria"></kendo-textbox>
                <input type="color" class="category-color-swatch" [value]="swatchValue(entry.color)" (input)="entry.color = $any($event.target).value" [attr.aria-label]="texts().pickColor" />
                <button kendoButton fillMode="flat" type="button" [svgIcon]="removeIcon" (click)="removeCategoryColor(entry.id)" [attr.aria-label]="texts().removeCategoryColor" [title]="texts().remove"></button>
              </div>
            }
            <button kendoButton fillMode="flat" type="button" [svgIcon]="addIcon" (click)="addCategoryColor()" data-pie-add-category-color>{{ texts().addCategoryColor }}</button>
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
      flex: 1;
      overflow-y: auto;
      gap: 20px;
      padding: 16px;
      position: relative;
    }

    .config-form.loading {
      pointer-events: none;
    }

    .config-section {
      padding: 16px;
      background: var(--kendo-color-surface-alt, #f8f9fa);
      border: 1px solid var(--kendo-color-border, #dee2e6);
      border-radius: 4px;
    }

    .section-title {
      margin: 0 0 16px 0;
      font-size: 1rem;
      font-weight: 600;
      color: var(--kendo-color-primary, #0d6efd);
    }

    .section-hint {
      margin: 0 0 12px 0;
      font-size: 0.85rem;
      color: var(--kendo-color-subtle, #6c757d);
    }

    .form-field {
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin-bottom: 12px;
    }

    .form-field:last-child {
      margin-bottom: 0;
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

    .category-color-row { display: flex; gap: 8px; align-items: center; margin-bottom: 6px; }
    .category-color-row kendo-textbox { flex: 1; min-width: 0; }
    .category-color-swatch { width: 32px; height: 28px; padding: 0; border: none; background: none; cursor: pointer; }

    .radio-group {
      display: flex;
      gap: 24px;
    }

    .radio-label {
      display: flex;
      align-items: center;
      gap: 8px;
      cursor: pointer;
      font-weight: normal;
    }

    .query-item {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .query-name {
      font-weight: 500;
    }

    .query-description {
      font-size: 0.8rem;
      color: var(--kendo-color-subtle, #6c757d);
    }

    .column-item {
      display: flex;
      justify-content: space-between;
      gap: 16px;
    }

    .column-path {
      font-weight: 500;
    }

    .column-type {
      font-size: 0.8rem;
      color: var(--kendo-color-subtle, #6c757d);
    }
  `]
})
export class PieChartConfigDialogComponent implements OnInit, AfterViewInit {
  private readonly getRuntimeQueryColumnsGQL = inject(GetRuntimeQueryColumnsDtoGQL);
  private readonly queryExecutor = inject(QueryExecutorService);
  private readonly stateService = inject(MeshBoardStateService);
  private readonly windowRef = inject(WindowRef);

  /** Dialog texts in the host language; they follow a language switch. */
  protected readonly texts: Signal<typeof DEFAULT_PIE_CHART_CONFIG_MESSAGES>;

  constructor() {
    this.texts = injectMeshBoardTexts(PIE_CHART_CONFIG_I18N_AREA, DEFAULT_PIE_CHART_CONFIG_MESSAGES);
  }

  @ViewChild('querySelector') querySelector?: QuerySelectorComponent;

  // Initial values for editing
  @Input() initialDataSourceType?: DataSourceType;
  @Input() initialQueryRtId?: string;
  @Input() initialQueryName?: string;
  @Input() initialQueryFamily?: QueryFamily;
  @Input() initialIgnoreTimeFilter?: boolean;
  @Input() initialTimeShift?: MeshBoardTimeShift;
  @Input() initialEntitySelectorId?: string;
  @Input() initialChartType?: PieChartType;
  @Input() initialCategoryField?: string;
  @Input() initialValueField?: string;
  @Input() initialShowLabels?: boolean;
  @Input() initialShowLegend?: boolean;
  @Input() initialLegendPosition?: 'top' | 'bottom' | 'left' | 'right';
  @Input() initialCkQueryTarget?: CkQueryTarget;
  @Input() initialCkGroupBy?: string;
  @Input() initialFilters?: WidgetFilterConfig[];
  @Input() initialCategoryColors?: Record<string, string>;
  @Input() initialCategoryLabels?: LocalizedChartValueLabels;
  @Input() initialLabelPosition?: PieChartLabelPosition;
  @Input() initialHideLabelsBelowPercent?: number;

  protected readonly addIcon = plusIcon;
  protected readonly removeIcon = trashIcon;

  /** Rows of the category colour editor (AB#5622). */
  categoryColorRows: { id: number; category: string; color: string }[] = [];
  private nextCategoryColorId = 1;

  /** Rows of the category name editor (AB#7235). */
  categoryLabelRows: ValueLabelRow[] = [];

  readonly labelPositions = computed<{ value: PieChartLabelPosition | undefined; label: string }[]>(() => {
    const t = this.texts();
    return [
      { value: undefined, label: t.labelPositionDefault },
      { value: 'outside', label: t.labelPositionOutside },
      { value: 'inside', label: t.labelPositionInside },
      { value: 'none', label: t.labelPositionNone }
    ];
  });

  protected readonly searchIcon = searchIcon;
  protected readonly chartPieIcon = chartPieIcon;

  // State
  isLoadingInitial = false;
  isLoadingColumns = false;

  // Data source types
  readonly dataSourceTypes = computed(() => [
    { value: 'persistentQuery', label: this.texts().dataSourceQuery },
    { value: 'constructionKitQuery', label: this.texts().dataSourceCkQuery }
  ]);

  // CK Query targets
  readonly ckQueryTargets = computed(() => {
    const t = this.texts();
    return [
      { value: 'models', label: t.targetModels },
      { value: 'types', label: t.targetTypes },
      { value: 'attributes', label: t.targetAttributes },
      { value: 'associationRoles', label: t.targetAssociationRoles },
      { value: 'enums', label: t.targetEnums },
      { value: 'records', label: t.targetRecords }
    ];
  });

  /** Values of the CK Group By options (depend on the selected query target); labels follow the language. */
  private readonly ckGroupByValues = signal<('modelState' | 'isAbstract')[]>([]);
  readonly ckGroupByOptions = computed(() => {
    const t = this.texts();
    const labels = { modelState: t.groupByModelState, isAbstract: t.groupByIsAbstract };
    return this.ckGroupByValues().map(value => ({ value, label: labels[value] }));
  });

  // Query selection state
  selectedPersistentQuery: PersistentQueryItem | null = null;
  /** Stream-data opt-out: when true the MeshBoard time filter is not bound to the query. */
  ignoreTimeFilter = false;
  timeShift?: MeshBoardTimeShift;
  entitySelectorId?: string;
  queryColumns: QueryColumnItem[] = [];

  // Filter state
  filters: FieldFilterItem[] = [];
  filterVariables: FilterVariable[] = [];

  // Legend position options
  readonly legendPositions = computed(() => {
    const t = this.texts();
    return [
      { value: 'top', label: t.positionTop },
      { value: 'bottom', label: t.positionBottom },
      { value: 'left', label: t.positionLeft },
      { value: 'right', label: t.positionRight }
    ];
  });

  // Form
  form = {
    dataSourceType: 'persistentQuery' as DataSourceType,
    chartType: 'pie' as PieChartType,
    categoryField: '',
    valueField: '',
    displayMode: 'legend' as 'legend' | 'labels',
    legendPosition: 'right' as 'top' | 'bottom' | 'left' | 'right',
    ckQueryTarget: 'models' as CkQueryTarget,
    ckGroupBy: 'modelState',
    labelPosition: undefined as PieChartLabelPosition | undefined,
    hideLabelsBelowPercent: 0 as number | null
  };

  get isValid(): boolean {
    if (this.form.dataSourceType === 'persistentQuery') {
      return this.selectedPersistentQuery !== null &&
             this.form.categoryField !== '' &&
             this.form.valueField !== '';
    }

    if (this.form.dataSourceType === 'constructionKitQuery') {
      return this.form.ckQueryTarget !== undefined &&
             this.form.ckGroupBy !== '';
    }

    return false;
  }

  /** Family of the currently selected query; drives the time-filter toggle's visibility. */
  get selectedQueryFamily(): QueryFamily | null {
    return queryFamily(this.selectedPersistentQuery?.ckTypeId) ?? this.initialQueryFamily ?? null;
  }

  /** Entity selectors available on the current MeshBoard (for the scope picker). */
  get availableEntitySelectors(): EntitySelectorConfig[] {
    return this.stateService.getEntitySelectors();
  }

  async ngOnInit(): Promise<void> {
    // Initialize filter variables from MeshBoard state
    this.filterVariables = this.stateService.getVariables().map(v => ({
      name: v.name,
      label: v.label || v.name,
      type: v.type
    }));

    // Initialize form with initial values
    this.form.dataSourceType = this.initialDataSourceType ?? 'persistentQuery';
    this.form.chartType = this.initialChartType ?? 'pie';
    this.form.categoryField = this.initialCategoryField ?? '';
    this.form.valueField = this.initialValueField ?? '';
    this.form.displayMode = this.initialShowLabels === true ? 'labels' : 'legend';
    this.form.legendPosition = this.initialLegendPosition ?? 'right';
    this.form.ckQueryTarget = this.initialCkQueryTarget ?? 'models';
    this.form.ckGroupBy = this.initialCkGroupBy ?? 'modelState';
    this.form.labelPosition = this.initialLabelPosition;
    this.form.hideLabelsBelowPercent = this.initialHideLabelsBelowPercent ?? 0;
    this.categoryLabelRows = toValueLabelRows(this.initialCategoryLabels);
    this.categoryColorRows = Object.entries(this.initialCategoryColors ?? {}).map(([category, color]) => ({ id: this.nextCategoryColorId++, category, color }));
    this.ignoreTimeFilter = this.initialIgnoreTimeFilter ?? false;
    this.timeShift = normalizeTimeShift(this.initialTimeShift);
    this.entitySelectorId = this.initialEntitySelectorId;

    // Initialize filters
    if (this.initialFilters && this.initialFilters.length > 0) {
      this.filters = this.initialFilters.map((f, index) => ({
        id: index + 1,
        attributePath: f.attributePath,
        operator: f.operator as FieldFilterOperatorsDto,
        comparisonValue: f.comparisonValue
      }));
    }

    // Initialize CK group by options
    this.updateCkGroupByOptions(this.form.ckQueryTarget);

    // Mark as loading if we need to restore initial query (loaded in ngAfterViewInit)
    if (this.form.dataSourceType === 'persistentQuery' && this.initialQueryRtId) {
      this.isLoadingInitial = true;
    }
  }

  async ngAfterViewInit(): Promise<void> {
    if (this.form.dataSourceType === 'persistentQuery' && this.initialQueryRtId && this.querySelector) {
      try {
        const query = await this.querySelector.selectByRtId(this.initialQueryRtId);
        if (query) {
          this.selectedPersistentQuery = query;
          await this.loadQueryColumns(query.rtId);
        }
      } finally {
        this.isLoadingInitial = false;
      }
    }
  }

  onDataSourceTypeChange(dataSourceType: DataSourceType): void {
    this.form.dataSourceType = dataSourceType;

    // Reset related fields when changing data source type
    if (dataSourceType !== 'persistentQuery') {
      this.selectedPersistentQuery = null;
      this.queryColumns = [];
      this.filters = [];
      this.form.categoryField = '';
      this.form.valueField = '';
    }
  }

  onCkQueryTargetChange(target: CkQueryTarget): void {
    this.form.ckQueryTarget = target;
    this.updateCkGroupByOptions(target);
  }

  private updateCkGroupByOptions(target: CkQueryTarget): void {
    // Set group by options based on query target
    switch (target) {
      case 'models':
        this.ckGroupByValues.set(['modelState']);
        this.form.ckGroupBy = 'modelState';
        break;
      case 'types':
        this.ckGroupByValues.set(['isAbstract']);
        this.form.ckGroupBy = 'isAbstract';
        break;
      default:
        this.ckGroupByValues.set([]);
        this.form.ckGroupBy = '';
        break;
    }
  }

  async onQuerySelected(query: PersistentQueryItem | null): Promise<void> {
    this.selectedPersistentQuery = query;
    this.queryColumns = [];
    this.filters = [];
    this.form.categoryField = '';
    this.form.valueField = '';

    if (query) {
      await this.loadQueryColumns(query.rtId);
    }
  }

  private async loadQueryColumns(queryRtId: string): Promise<void> {
    this.isLoadingColumns = true;
    // family may be undefined when the selected query metadata is missing —
    // fetchColumnsForFamily resolves it via the executor's one-time lookup.
    const family = queryFamily(this.selectedPersistentQuery?.ckTypeId) ?? this.initialQueryFamily;

    try {
      this.queryColumns = await this.fetchColumnsForFamily(family, queryRtId);

      // Auto-select fields if only 2 columns (typical for grouped aggregations)
      if (this.queryColumns.length === 2 && !this.form.categoryField && !this.form.valueField) {
        const numericTypes = ['INTEGER', 'FLOAT', 'DOUBLE', 'DECIMAL', 'LONG'];
        const valueColumn = this.queryColumns.find(c => numericTypes.includes(c.attributeValueType));
        const categoryColumn = this.queryColumns.find(c => c !== valueColumn);

        if (valueColumn && categoryColumn) {
          this.form.valueField = valueColumn.attributePath;
          this.form.categoryField = categoryColumn.attributePath;
        }
      }
    } catch (error) {
      console.error('Error loading query columns:', error);
      this.queryColumns = [];
    } finally {
      this.isLoadingColumns = false;
    }
  }

  /**
   * Runtime queries use the metadata-only resolver (no aggregation executed);
   * stream-data queries fall back to executing the query with `first: 1`
   * because the SD path has no dedicated column-introspection endpoint today.
   */
  private async fetchColumnsForFamily(family: QueryFamily | undefined, rtId: string): Promise<QueryColumnItem[]> {
    const resolvedFamily = family ?? await this.queryExecutor.resolveFamily(rtId);
    if (resolvedFamily === 'runtime') {
      const result = await firstValueFrom(this.getRuntimeQueryColumnsGQL.fetch({
        variables: { rtId }
      }));
      const queryItem = result.data?.runtime?.runtimeQuery?.items?.[0];
      if (!queryItem) return [];
      return (queryItem.columns ?? [])
        .filter((c): c is NonNullable<typeof c> => c !== null)
        .map(c => ({
          attributePath: c.attributePath ?? '',
          attributeValueType: c.attributeValueType ?? '',
          aggregationType: c.aggregationType ?? null
        }));
    }

    // An Integral column needs from/to (AB#7921): the executor retries with the board's
    // window, or the last 24 hours when the board has no time filter (AB#7975).
    const columns = await this.queryExecutor.fetchStreamDataColumns(
      rtId, columnProbeWindow(this.stateService.resolveStreamDataTimeArgs()));
    return columns.map(c => ({
      attributePath: c.attributePath,
      attributeValueType: c.attributeValueType ?? '',
      aggregationType: c.aggregationType ?? null
    }));
  }

  addCategoryColor(): void {
    this.categoryColorRows = [...this.categoryColorRows, { id: this.nextCategoryColorId++, category: '', color: '' }];
  }

  removeCategoryColor(id: number): void {
    this.categoryColorRows = this.categoryColorRows.filter(row => row.id !== id);
  }

  /** Value of the native colour picker: the row's hex colour, else black (the picker needs a #rrggbb value). */
  swatchValue(color: string): string {
    return /^#[0-9a-f]{6}$/i.test(color.trim()) ? color.trim() : '#000000';
  }

  /** The edited category colours; rows without category or colour are dropped; none = undefined. */
  private categoryColorsResult(): Record<string, string> | undefined {
    const entries = this.categoryColorRows
      .map(row => [row.category.trim(), row.color.trim()] as const)
      .filter(([category, color]) => category !== '' && color !== '');
    return entries.length ? Object.fromEntries(entries) : undefined;
  }

  onFiltersChange(updatedFilters: FieldFilterItem[]): void {
    this.filters = updatedFilters;
  }

  onSave(): void {
    // Convert filters to DTO format
    const filtersDto: FieldFilterDto[] | undefined = this.filters.length > 0
      ? this.filters.map(f => ({
        attributePath: f.attributePath,
        operator: f.operator,
        comparisonValue: f.comparisonValue
      }))
      : undefined;

    const result: PieChartConfigResult = {
      ckTypeId: '', // Not used for pie chart
      rtId: '', // Not used for pie chart
      dataSourceType: this.form.dataSourceType,
      chartType: this.form.chartType,
      categoryField: this.form.categoryField,
      valueField: this.form.valueField,
      showLabels: this.form.displayMode === 'labels',
      showLegend: this.form.displayMode === 'legend',
      legendPosition: this.form.legendPosition,
      filters: filtersDto
    };
    const categoryColors = this.categoryColorsResult();
    if (categoryColors) {
      result.categoryColors = categoryColors;
    }
    const categoryLabels = fromValueLabelRows(this.categoryLabelRows);
    if (categoryLabels) {
      result.categoryLabels = categoryLabels;
    }
    if (this.form.displayMode === 'labels') {
      if (this.form.labelPosition) {
        result.labelPosition = this.form.labelPosition;
      }
      if (this.form.hideLabelsBelowPercent && this.form.hideLabelsBelowPercent > 0) {
        result.hideLabelsBelowPercent = this.form.hideLabelsBelowPercent;
      }
    }

    if (this.form.dataSourceType === 'persistentQuery') {
      if (!this.selectedPersistentQuery) return;
      result.queryRtId = this.selectedPersistentQuery.rtId;
      result.queryName = this.selectedPersistentQuery.name;
      result.queryFamily = queryFamily(this.selectedPersistentQuery.ckTypeId) ?? this.initialQueryFamily ?? undefined;
      result.ignoreTimeFilter = this.ignoreTimeFilter;
      result.timeShift = result.queryFamily === 'streamData' ? normalizeTimeShift(this.timeShift) : undefined;
      result.entitySelectorId = this.entitySelectorId;
    } else if (this.form.dataSourceType === 'constructionKitQuery') {
      result.ckQueryTarget = this.form.ckQueryTarget;
      result.ckGroupBy = this.form.ckGroupBy;
    }

    this.windowRef.close(result);
  }

  onCancel(): void {
    this.windowRef.close();
  }
}
