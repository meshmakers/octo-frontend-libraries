import { Component, Input, OnInit, inject, ViewChild, computed, Signal, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { WindowRef } from '@progress/kendo-angular-dialog';
import { ButtonsModule } from '@progress/kendo-angular-buttons';
import { InputsModule } from '@progress/kendo-angular-inputs';
import { DropDownsModule } from '@progress/kendo-angular-dropdowns';
import { SVGIconModule } from '@progress/kendo-angular-icons';
import { LoadingOverlayComponent } from '../../components/loading-overlay/loading-overlay.component';
import { firstValueFrom } from 'rxjs';
import {
  BarChartType,
  BarChartSeries,
  BarChartColorThreshold,
  BarChartSeriesDefinition,
  BarChartWidgetConfig,
  WidgetFilterConfig,
  EntitySelectorConfig,
  LineChartSeriesDisplayOptions,
  ChartValueLabels,
  LocalizedChartValueLabels,
  MeshBoardTimeShift
} from '../../models/meshboard.models';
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
import { columnProbeWindow } from '../../utils/column-probe-window';
import { ExpressionEvaluatorService } from '@meshmakers/octo-process-diagrams';
import { LineChartSeriesEditorComponent } from '../line-chart-widget/line-chart-series-editor.component';
import { querySeriesErrors } from '../line-chart-widget/line-chart-multi-source';
import { ValueLabelsEditorComponent } from '../../components/value-labels-editor/value-labels-editor.component';
import { fromValueLabelRows, toValueLabelRows, ValueLabelRow } from '../../utils/chart-value-labels';
import { injectMeshBoardTexts } from '../../texts/meshboard-texts';

/**
 * Series configuration mode
 */
export type SeriesMode = 'static' | 'dynamic';

/** Translation area of the bar chart configuration dialog: keys `MM.OCTO_MESHBOARD.BAR_CHART_CONFIG.<member>`. */
export const BAR_CHART_CONFIG_I18N_AREA = 'BAR_CHART_CONFIG';
/** English defaults of the bar chart configuration dialog texts (mirrored in i18n/en.json). */
export const DEFAULT_BAR_CHART_CONFIG_MESSAGES = {
  dataSource: 'Data Source',
  queryLabel: 'Query',
  selectQueryPlaceholder: 'Select a Query...',
  fieldMapping: 'Field Mapping',
  seriesGroupField: 'Series Group Field',
  seriesNames: 'Series Names',
  series: 'Series',
  filters: 'Filters',
  filtersHint: 'Define filters to narrow down the data.',
  chartOptions: 'Chart Options',
  chartType: 'Chart Type',
  showLegend: 'Show Legend',
  legendPosition: 'Legend Position',
  legendTop: 'Top',
  legendBottom: 'Bottom',
  legendLeft: 'Left',
  legendRight: 'Right',
  remove: 'Remove',
  cancel: 'Cancel',
  save: 'Save',
  selectValueFieldPlaceholder: 'Select value field...',
  categoryField: 'Category Field',
  selectCategoryFieldPlaceholder: 'Select category field...',
  valueField: 'Value Field',
  queryHint: 'Select a grouped aggregation query for the chart data.',
  categoryFieldHint: 'Field used for category labels (X-axis for column charts, Y-axis for bar charts).',
  seriesMode: 'Series Mode',
  staticSeriesHint: 'Select multiple numeric fields, each becomes a separate series.',
  dynamicSeriesHint: 'Group rows by a field value to create dynamic series from your data.',
  valueFieldsSeries: 'Value Fields (Series)',
  selectValueFieldsPlaceholder: 'Select value fields...',
  valueFieldsHint: 'Select one or more numeric fields. Each becomes a series in the chart.',
  selectSeriesGroupFieldPlaceholder: 'Select series group field...',
  seriesGroupFieldHint: 'Each unique value in this field becomes a separate series (e.g., \'Credit\', \'Debit\').',
  valueFieldHint: 'The numeric field to display for each category/series combination.',
  categoryNames: 'Category Names',
  seriesHint: 'The primary query\'s series come first, then the series below in this order. Bars of all series are matched by category value (e.g. the same day); each query has its own category field and can follow its own entity selector.',
  chartTypeColumn: 'Column',
  chartTypeBar: 'Bar',
  chartTypeStackedColumn: 'Stacked Column',
  chartTypeStackedBar: 'Stacked Bar',
  chartTypeColumn100: '100% Column',
  chartTypeBar100: '100% Bar',
  showDataLabels: 'Show Data Labels',
  conditionalColors: 'Conditional Colors',
  conditionalColorsHint: 'Color bars based on value thresholds (sorted ascending).',
  valuesAtMost: 'Values ≤',
  thresholdColorPlaceholder: 'Color (#10b981)',
  defaultColor: 'Default color',
  addThreshold: '+ Add Threshold',
  seriesModeStatic: 'Static Series (multiple value fields)',
  seriesModeDynamic: 'Dynamic Series (group by field)',
};

/**
 * Configuration result from the Bar Chart dialog
 */
export interface BarChartConfigResult extends WidgetConfigResult {
  queryRtId: string;
  queryName?: string;
  queryFamily?: QueryFamily;
  ignoreTimeFilter?: boolean;
  timeShift?: MeshBoardTimeShift;
  /** Asset-scope binding: id of the entity selector whose selection scopes the stream-data query. */
  entitySelectorId?: string;
  chartType: BarChartType;
  categoryField: string;
  series: BarChartSeries[];
  /** Series Group Field for dynamic series mode */
  seriesGroupField?: string;
  /** Value Field for dynamic series mode */
  valueField?: string;
  showLegend: boolean;
  legendPosition: 'top' | 'bottom' | 'left' | 'right';
  showDataLabels: boolean;
  filters?: FieldFilterDto[];
  colorThresholds?: BarChartColorThreshold[];
  defaultBarColor?: string;
  /** Query and formula series matched per category (AB#7953); only for a stream-data primary query. */
  additionalSeries?: BarChartSeriesDefinition[];
  /** Display options of the primary query's series (AB#7953): only `visible`. */
  primarySeries?: BarChartWidgetConfig['primarySeries'];
  /** Name per raw category value (AB#7235); absent = none. */
  categoryLabels?: ChartValueLabels;
  /** Name per raw series group value (AB#7235, dynamic series); absent = none. */
  seriesLabels?: ChartValueLabels;
}

/**
 * Configuration dialog for Bar Chart widgets.
 * Supports column, bar, stacked, and 100% stacked chart types.
 */
@Component({
  selector: 'mm-bar-chart-config-dialog',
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
    LineChartSeriesEditorComponent,
    ValueLabelsEditorComponent
  ],
  template: `
    <div class="config-container">

      <div class="config-form" [class.loading]="isLoadingInitial">
        <mm-loading-overlay [loading]="isLoadingInitial" />

        <!-- Data Source Section -->
        <div class="config-section">
          <h3 class="section-title">{{ texts().dataSource }}</h3>

          <div class="form-field">
            <label>{{ texts().queryLabel }} <span class="required">*</span></label>
            <mm-query-selector
              #querySelector
              [(ngModel)]="selectedPersistentQuery"
              (querySelected)="onQuerySelected($event)"
              [placeholder]="texts().selectQueryPlaceholder"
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
        </div>

        <!-- Field Mapping Section -->
        @if (selectedPersistentQuery && queryColumns.length > 0) {
          <div class="config-section">
            <h3 class="section-title">{{ texts().fieldMapping }}</h3>

            <div class="form-field">
              <label>{{ texts().categoryField }} <span class="required">*</span></label>
              <kendo-combobox
                [data]="queryColumns"
                [textField]="'attributePath'"
                [valueField]="'attributePath'"
                [valuePrimitive]="true"
                [(ngModel)]="form.categoryField"
                [placeholder]="texts().selectCategoryFieldPlaceholder">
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
              <label>{{ texts().seriesMode }}</label>
              <kendo-dropdownlist
                [data]="seriesModeOptions()"
                [textField]="'label'"
                [valueField]="'value'"
                [valuePrimitive]="true"
                [(ngModel)]="seriesMode">
                <ng-template kendoDropDownListValueTemplate let-dataItem>{{ dataItem?.label }}</ng-template>
              </kendo-dropdownlist>
              <p class="field-hint">
                @if (seriesMode === 'static') {
                  {{ texts().staticSeriesHint }}
                } @else {
                  {{ texts().dynamicSeriesHint }}
                }
              </p>
            </div>

            @if (seriesMode === 'static') {
              <!-- Static Series Mode: Multi-select for value fields -->
              <div class="form-field">
                <label>{{ texts().valueFieldsSeries }} <span class="required">*</span></label>
                <kendo-multiselect
                  [data]="numericColumns"
                  [textField]="'attributePath'"
                  [valueField]="'attributePath'"
                  [valuePrimitive]="true"
                  [(ngModel)]="selectedSeriesFields"
                  (valueChange)="onSeriesFieldsChange($event)"
                  [placeholder]="texts().selectValueFieldsPlaceholder">
                  <ng-template kendoMultiSelectItemTemplate let-dataItem>
                    <div class="column-item">
                      <span class="column-path">{{ dataItem.attributePath }}</span>
                      <span class="column-type">{{ dataItem.attributeValueType }}</span>
                    </div>
                  </ng-template>
                </kendo-multiselect>
                <p class="field-hint">{{ texts().valueFieldsHint }}</p>
              </div>
            } @else {
              <!-- Dynamic Series Mode: Series Group Field + Value Field -->
              <div class="form-field">
                <label>{{ texts().seriesGroupField }} <span class="required">*</span></label>
                <kendo-combobox
                  [data]="nonNumericColumns"
                  [textField]="'attributePath'"
                  [valueField]="'attributePath'"
                  [valuePrimitive]="true"
                  [(ngModel)]="seriesGroupField"
                  [placeholder]="texts().selectSeriesGroupFieldPlaceholder">
                  <ng-template kendoComboBoxItemTemplate let-dataItem>
                    <div class="column-item">
                      <span class="column-path">{{ dataItem.attributePath }}</span>
                      <span class="column-type">{{ dataItem.attributeValueType }}</span>
                    </div>
                  </ng-template>
                </kendo-combobox>
                <p class="field-hint">{{ texts().seriesGroupFieldHint }}</p>
              </div>

              <div class="form-field">
                <label>{{ texts().valueField }} <span class="required">*</span></label>
                <kendo-combobox
                  [data]="numericColumns"
                  [textField]="'attributePath'"
                  [valueField]="'attributePath'"
                  [valuePrimitive]="true"
                  [(ngModel)]="valueField"
                  [placeholder]="texts().selectValueFieldPlaceholder">
                  <ng-template kendoComboBoxItemTemplate let-dataItem>
                    <div class="column-item">
                      <span class="column-path">{{ dataItem.attributePath }}</span>
                      <span class="column-type">{{ dataItem.attributeValueType }}</span>
                    </div>
                  </ng-template>
                </kendo-combobox>
                <p class="field-hint">{{ texts().valueFieldHint }}</p>
              </div>
            }
          </div>
        }

        <!-- Category and series names (AB#7235) -->
        <div class="config-section" data-bar-category-labels>
          <h3 class="section-title">{{ texts().categoryNames }}</h3>
          <mm-value-labels-editor [(rows)]="categoryLabelRows" subject="category"></mm-value-labels-editor>
        </div>

        @if (seriesMode === 'dynamic') {
          <div class="config-section" data-bar-series-labels>
            <h3 class="section-title">{{ texts().seriesNames }}</h3>
            <mm-value-labels-editor [(rows)]="seriesLabelRows" subject="series"></mm-value-labels-editor>
          </div>
        }

        <!-- Series Section (AB#7953): query and formula series matched per category -->
        @if (selectedQueryFamily === 'streamData') {
          <div class="config-section">
            <h3 class="section-title">{{ texts().series }}</h3>
            <p class="section-hint">{{ texts().seriesHint }}</p>
            <mm-line-chart-series-editor
              alignment="category"
              [series]="additionalSeries"
              [selectors]="availableEntitySelectors"
              [primary]="primarySeries"
              [defaultCategoryField]="form.categoryField"
              [linesAllowed]="!form.chartType.toLowerCase().includes('bar')"
              (seriesChange)="additionalSeries = $event"
              (primaryChange)="primarySeries = $event">
            </mm-line-chart-series-editor>
          </div>
        }

        <!-- Filters Section -->
        @if (selectedPersistentQuery?.queryCkTypeId) {
          <div class="config-section">
            <h3 class="section-title">{{ texts().filters }}</h3>
            <p class="section-hint">{{ texts().filtersHint }}</p>
            <mm-field-filter-editor
              [ckTypeId]="selectedPersistentQuery?.queryCkTypeId ?? undefined"
              [filters]="filters"
              [enableVariables]="filterVariables.length > 0"
              [availableVariables]="filterVariables"
              (filtersChange)="onFiltersChange($event)">
            </mm-field-filter-editor>
          </div>
        }

        <!-- Chart Options Section -->
        <div class="config-section">
          <h3 class="section-title">{{ texts().chartOptions }}</h3>

          <div class="form-field">
            <label>{{ texts().chartType }}</label>
            <div class="chart-type-grid">
              <label class="radio-label">
                <input type="radio"
                       name="chartType"
                       value="column"
                       [(ngModel)]="form.chartType"
                       kendoRadioButton />
                <span>{{ texts().chartTypeColumn }}</span>
              </label>
              <label class="radio-label">
                <input type="radio"
                       name="chartType"
                       value="bar"
                       [(ngModel)]="form.chartType"
                       kendoRadioButton />
                <span>{{ texts().chartTypeBar }}</span>
              </label>
              <label class="radio-label">
                <input type="radio"
                       name="chartType"
                       value="stackedColumn"
                       [(ngModel)]="form.chartType"
                       kendoRadioButton />
                <span>{{ texts().chartTypeStackedColumn }}</span>
              </label>
              <label class="radio-label">
                <input type="radio"
                       name="chartType"
                       value="stackedBar"
                       [(ngModel)]="form.chartType"
                       kendoRadioButton />
                <span>{{ texts().chartTypeStackedBar }}</span>
              </label>
              <label class="radio-label">
                <input type="radio"
                       name="chartType"
                       value="stackedColumn100"
                       [(ngModel)]="form.chartType"
                       kendoRadioButton />
                <span>{{ texts().chartTypeColumn100 }}</span>
              </label>
              <label class="radio-label">
                <input type="radio"
                       name="chartType"
                       value="stackedBar100"
                       [(ngModel)]="form.chartType"
                       kendoRadioButton />
                <span>{{ texts().chartTypeBar100 }}</span>
              </label>
            </div>
          </div>

          <div class="form-row">
            <div class="form-field checkbox-field">
              <label>
                <input type="checkbox" [(ngModel)]="form.showLegend" kendoCheckBox />
                {{ texts().showLegend }}
              </label>
            </div>

            <div class="form-field checkbox-field">
              <label>
                <input type="checkbox" [(ngModel)]="form.showDataLabels" kendoCheckBox />
                {{ texts().showDataLabels }}
              </label>
            </div>
          </div>

          @if (form.showLegend) {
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
        </div>

        <div class="form-section">
          <h4>{{ texts().conditionalColors }}</h4>
          <p class="section-hint">{{ texts().conditionalColorsHint }}</p>
          @for (threshold of form.colorThresholds; track $index) {
            <div class="threshold-row">
              <label>{{ texts().valuesAtMost }}</label>
              <kendo-numerictextbox [(ngModel)]="threshold.value" [format]="'n0'" [spinners]="false" style="width: 100px;"></kendo-numerictextbox>
              <kendo-textbox [(ngModel)]="threshold.color" [placeholder]="texts().thresholdColorPlaceholder" style="width: 120px;"></kendo-textbox>
              <button kendoButton fillMode="flat" (click)="removeColorThreshold($index)">{{ texts().remove }}</button>
            </div>
          }
          <div class="threshold-row">
            <label>{{ texts().defaultColor }}</label>
            <kendo-textbox [(ngModel)]="form.defaultBarColor" [placeholder]="'#ef4444'" style="width: 120px;"></kendo-textbox>
          </div>
          <button kendoButton fillMode="flat" (click)="addColorThreshold()">{{ texts().addThreshold }}</button>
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
      gap: 20px;
      flex: 1;
      overflow-y: auto;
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

    .chart-type-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }

    .radio-label {
      display: flex;
      align-items: center;
      gap: 8px;
      cursor: pointer;
      font-weight: normal;
    }

    .form-row {
      display: flex;
      gap: 24px;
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

    .form-section { margin-top: 8px; }
    .form-section h4 { margin: 0 0 4px 0; font-size: 0.95rem; font-weight: 600; }
    .threshold-row { display: flex; gap: 8px; align-items: center; margin-bottom: 8px; }
    .threshold-row label { font-size: 0.85rem; min-width: 70px; }
  `]
})
export class BarChartConfigDialogComponent implements OnInit {
  private readonly getRuntimeQueryColumnsGQL = inject(GetRuntimeQueryColumnsDtoGQL);
  private readonly queryExecutor = inject(QueryExecutorService);
  private readonly stateService = inject(MeshBoardStateService);
  private readonly windowRef = inject(WindowRef);
  private readonly expressionEvaluator = inject(ExpressionEvaluatorService);

  /** Texts in the host's language (English without a host translation). */
  protected readonly texts: Signal<typeof DEFAULT_BAR_CHART_CONFIG_MESSAGES>;

  constructor() {
    // Assigned here, not as a field initialiser (Vitest class-field snapshot of relative imports).
    this.texts = injectMeshBoardTexts(BAR_CHART_CONFIG_I18N_AREA, DEFAULT_BAR_CHART_CONFIG_MESSAGES);
  }

  @ViewChild('querySelector') querySelector?: QuerySelectorComponent;

  // Initial values for editing
  @Input() initialQueryRtId?: string;
  @Input() initialQueryName?: string;
  @Input() initialQueryFamily?: QueryFamily;
  @Input() initialIgnoreTimeFilter?: boolean;
  @Input() initialTimeShift?: MeshBoardTimeShift;
  @Input() initialEntitySelectorId?: string;
  @Input() initialChartType?: BarChartType;
  @Input() initialCategoryField?: string;
  @Input() initialSeries?: BarChartSeries[];
  @Input() initialSeriesGroupField?: string;
  @Input() initialValueField?: string;
  @Input() initialShowLegend?: boolean;
  @Input() initialLegendPosition?: 'top' | 'bottom' | 'left' | 'right';
  @Input() initialShowDataLabels?: boolean;
  @Input() initialColorThresholds?: BarChartColorThreshold[];
  @Input() initialDefaultBarColor?: string;
  @Input() initialFilters?: WidgetFilterConfig[];
  @Input() initialAdditionalSeries?: BarChartSeriesDefinition[];
  @Input() initialPrimarySeries?: BarChartWidgetConfig['primarySeries'];
  @Input() initialCategoryLabels?: LocalizedChartValueLabels;
  @Input() initialSeriesLabels?: LocalizedChartValueLabels;

  /** Rows of the category and series name editors (AB#7235). */
  categoryLabelRows: ValueLabelRow[] = [];
  seriesLabelRows: ValueLabelRow[] = [];

  /** Query and formula series of the Series section (AB#7953). */
  additionalSeries: BarChartSeriesDefinition[] = [];
  /** Display options of the primary query's series (AB#7953). */
  primarySeries: LineChartSeriesDisplayOptions | undefined;

  /** The series that are saved: none unless the primary query is a stream-data query. */
  get effectiveAdditionalSeries(): BarChartSeriesDefinition[] {
    return this.selectedQueryFamily === 'streamData' ? this.additionalSeries : [];
  }

  // State
  isLoadingInitial = false;
  isLoadingColumns = false;

  // Persistent Query
  selectedPersistentQuery: PersistentQueryItem | null = null;
  queryColumns: QueryColumnItem[] = [];
  numericColumns: QueryColumnItem[] = [];

  /** Per-widget opt-out of the MeshBoard time-filter → stream-data binding. */
  ignoreTimeFilter = false;
  timeShift?: MeshBoardTimeShift;

  /** Asset-scope binding: id of the entity selector whose selection scopes the stream-data query. */
  entitySelectorId?: string;

  /** Entity selectors available on the current MeshBoard (for the scope picker). */
  get availableEntitySelectors(): EntitySelectorConfig[] {
    return this.stateService.getEntitySelectors();
  }

  /** Family of the currently selected query — gates the time-filter opt-out toggle. */
  get selectedQueryFamily(): QueryFamily | null {
    return queryFamily(this.selectedPersistentQuery?.ckTypeId) ?? this.initialQueryFamily ?? null;
  }

  // Filter state
  filters: FieldFilterItem[] = [];
  filterVariables: FilterVariable[] = [];

  // Series mode and fields selection
  seriesMode: SeriesMode = 'static';
  selectedSeriesFields: string[] = [];  // For static mode
  seriesGroupField = '';                 // For dynamic mode
  valueField = '';                       // For dynamic mode

  // Non-numeric columns for series grouping
  nonNumericColumns: QueryColumnItem[] = [];

  // Series mode options
  readonly seriesModeOptions = computed(() => [
    { value: 'static', label: this.texts().seriesModeStatic },
    { value: 'dynamic', label: this.texts().seriesModeDynamic }
  ]);

  // Legend position options
  readonly legendPositions = computed(() => {
    const t = this.texts();
    return [
      { value: 'top', label: t.legendTop },
      { value: 'bottom', label: t.legendBottom },
      { value: 'left', label: t.legendLeft },
      { value: 'right', label: t.legendRight }
    ];
  });

  // Form
  form = {
    chartType: 'column' as BarChartType,
    categoryField: '',
    showLegend: true,
    legendPosition: 'right' as 'top' | 'bottom' | 'left' | 'right',
    showDataLabels: false,
    colorThresholds: [] as BarChartColorThreshold[],
    defaultBarColor: ''
  };

  get isValid(): boolean {
    if (this.selectedPersistentQuery === null || this.form.categoryField === '') {
      return false;
    }

    const seriesValid = querySeriesErrors(this.effectiveAdditionalSeries, this.expressionEvaluator, { requireCategoryField: true })
      .every(e => e === null);
    if (!seriesValid) return false;

    if (this.seriesMode === 'dynamic') {
      return this.seriesGroupField !== '' && this.valueField !== '';
    } else {
      return this.selectedSeriesFields.length > 0;
    }
  }

  async ngOnInit(): Promise<void> {
    // Initialize filter variables from MeshBoard state
    this.filterVariables = this.stateService.getVariables().map(v => ({
      name: v.name,
      label: v.label || v.name,
      type: v.type
    }));

    // Initialize form with initial values
    this.ignoreTimeFilter = this.initialIgnoreTimeFilter ?? false;
    this.timeShift = normalizeTimeShift(this.initialTimeShift);
    this.entitySelectorId = this.initialEntitySelectorId;
    this.form.chartType = this.initialChartType ?? 'column';
    this.form.categoryField = this.initialCategoryField ?? '';
    this.form.showLegend = this.initialShowLegend ?? true;
    this.form.legendPosition = this.initialLegendPosition ?? 'right';
    this.form.showDataLabels = this.initialShowDataLabels ?? false;
    this.form.colorThresholds = this.initialColorThresholds ? [...this.initialColorThresholds] : [];
    this.form.defaultBarColor = this.initialDefaultBarColor ?? '';
    this.additionalSeries = this.initialAdditionalSeries ? [...this.initialAdditionalSeries] : [];
    this.primarySeries = this.initialPrimarySeries ? { ...this.initialPrimarySeries } : undefined;
    this.categoryLabelRows = toValueLabelRows(this.initialCategoryLabels);
    this.seriesLabelRows = toValueLabelRows(this.initialSeriesLabels);

    // Determine series mode from initial values
    if (this.initialSeriesGroupField && this.initialValueField) {
      this.seriesMode = 'dynamic';
      this.seriesGroupField = this.initialSeriesGroupField;
      this.valueField = this.initialValueField;
    } else {
      this.seriesMode = 'static';
      // Initialize series fields from initial series
      if (this.initialSeries && this.initialSeries.length > 0) {
        this.selectedSeriesFields = this.initialSeries.map(s => s.field);
      }
    }

    // Initialize filters
    if (this.initialFilters && this.initialFilters.length > 0) {
      this.filters = this.initialFilters.map((f, index) => ({
        id: index + 1,
        attributePath: f.attributePath,
        operator: f.operator as FieldFilterOperatorsDto,
        comparisonValue: f.comparisonValue
      }));
    }

    // If editing with initial query, load it after view init
    if (this.initialQueryRtId) {
      this.isLoadingInitial = true;
      // Defer to allow QuerySelectorComponent to initialize
      setTimeout(async () => {
        if (this.querySelector) {
          const query = await this.querySelector.selectByRtId(this.initialQueryRtId!);
          if (query) {
            this.selectedPersistentQuery = query;
            await this.loadQueryColumns(query.rtId);
          }
        }
        this.isLoadingInitial = false;
      }, 100);
    }
  }

  async onQuerySelected(query: PersistentQueryItem | null): Promise<void> {
    this.selectedPersistentQuery = query;
    this.queryColumns = [];
    this.numericColumns = [];
    this.nonNumericColumns = [];
    this.filters = [];
    this.form.categoryField = '';
    this.selectedSeriesFields = [];
    this.seriesGroupField = '';
    this.valueField = '';

    if (query) {
      // Load query columns for field mapping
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

      // Filter numeric and non-numeric columns
      const numericTypes = ['INTEGER', 'FLOAT', 'DOUBLE', 'DECIMAL', 'LONG'];
      this.numericColumns = this.queryColumns.filter(c =>
        numericTypes.includes(c.attributeValueType)
      );
      this.nonNumericColumns = this.queryColumns.filter(c =>
        !numericTypes.includes(c.attributeValueType)
      );

      // Auto-select fields if possible and not editing
      if (!this.initialQueryRtId && this.queryColumns.length >= 2) {
        const categoryColumn = this.queryColumns.find(c =>
          !numericTypes.includes(c.attributeValueType)
        );
        if (categoryColumn) {
          this.form.categoryField = categoryColumn.attributePath;
        }
        if (this.numericColumns.length > 0) {
          this.selectedSeriesFields = this.numericColumns.map(c => c.attributePath);
        }
      }
    } catch (error) {
      console.error('Error loading query columns:', error);
      this.queryColumns = [];
      this.numericColumns = [];
      this.nonNumericColumns = [];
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

  onSeriesFieldsChange(fields: string[]): void {
    this.selectedSeriesFields = fields;
  }

  onFiltersChange(updatedFilters: FieldFilterItem[]): void {
    this.filters = updatedFilters;
  }

  onSave(): void {
    if (!this.selectedPersistentQuery) return;

    // Build series array from selected fields (only for static mode)
    const series: BarChartSeries[] = this.seriesMode === 'static'
      ? this.selectedSeriesFields.map(field => {
        // Check if we have initial series with custom names/colors
        const existingSeries = this.initialSeries?.find(s => s.field === field);
        return {
          field,
          name: existingSeries?.name,
          ...(existingSeries?.names !== undefined ? { names: existingSeries.names } : {}),
          color: existingSeries?.color
        };
      })
      : [];

    // Convert filters to DTO format
    const filtersDto: FieldFilterDto[] | undefined = this.filters.length > 0
      ? this.filters.map(f => ({
        attributePath: f.attributePath,
        operator: f.operator,
        comparisonValue: f.comparisonValue
      }))
      : undefined;

    const family = queryFamily(this.selectedPersistentQuery.ckTypeId) ?? this.initialQueryFamily ?? undefined;

    const result: BarChartConfigResult = {
      ckTypeId: '',
      rtId: '',
      queryRtId: this.selectedPersistentQuery.rtId,
      queryName: this.selectedPersistentQuery.name,
      queryFamily: family,
      ignoreTimeFilter: this.ignoreTimeFilter,
      timeShift: family === 'streamData' ? normalizeTimeShift(this.timeShift) : undefined,
      entitySelectorId: this.entitySelectorId,
      chartType: this.form.chartType,
      categoryField: this.form.categoryField,
      series,
      showLegend: this.form.showLegend,
      legendPosition: this.form.legendPosition,
      showDataLabels: this.form.showDataLabels,
      colorThresholds: this.form.colorThresholds.length > 0 ? this.form.colorThresholds : undefined,
      defaultBarColor: this.form.defaultBarColor || undefined,
      filters: filtersDto,
      additionalSeries: this.effectiveAdditionalSeries.length > 0 ? this.effectiveAdditionalSeries : undefined,
      primarySeries: this.selectedQueryFamily === 'streamData' ? barPrimaryOptions(this.primarySeries) : undefined,
      categoryLabels: fromValueLabelRows(this.categoryLabelRows),
      seriesLabels: fromValueLabelRows(this.seriesLabelRows)
    };

    // Add dynamic series fields if in dynamic mode
    if (this.seriesMode === 'dynamic') {
      result.seriesGroupField = this.seriesGroupField;
      result.valueField = this.valueField;
    }

    this.windowRef.close(result);
  }

  addColorThreshold(): void {
    this.form.colorThresholds.push({ value: 0, color: '#10b981' });
  }

  removeColorThreshold(index: number): void {
    this.form.colorThresholds.splice(index, 1);
  }

  onCancel(): void {
    this.windowRef.close();
  }
}

/** Primary options a bar chart keeps (AB#7953, AB#8046): `visible: false` and `missingValues`; `undefined` when default. */
function barPrimaryOptions(options: LineChartSeriesDisplayOptions | undefined): BarChartWidgetConfig['primarySeries'] {
  const out: BarChartWidgetConfig['primarySeries'] = {
    ...(options?.visible === false && { visible: false }),
    ...((options?.missingValues === 'zero' || options?.missingValues === 'carryForward') && { missingValues: options.missingValues })
  };
  return Object.keys(out).length > 0 ? out : undefined;
}
