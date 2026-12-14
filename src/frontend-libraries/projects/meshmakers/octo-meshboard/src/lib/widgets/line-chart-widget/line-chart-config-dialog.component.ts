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
import { LineChartType, WidgetFilterConfig, ChartReferenceLine, EntitySelectorConfig, SeriesAggregationFunction, LineChartSeriesDefinition, LineChartSeriesDisplayOptions, LINE_CHART_BUCKET_MINUTES, ChartValueLabels, LocalizedChartValueLabels, MeshBoardTimeShift } from '../../models/meshboard.models';
import { ExpressionEvaluatorService } from '@meshmakers/octo-process-diagrams';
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
import { withStreamDataRowFields } from '../../utils/stream-data-row-fields';
import { columnProbeWindow } from '../../utils/column-probe-window';
import { MeshBoardTextPart, injectMeshBoardTexts, meshBoardTextParts } from '../../texts/meshboard-texts';
import { formatMeshBoardMessage } from '../../utils/meshboard-messages';
import { LineChartSeriesEditorComponent } from './line-chart-series-editor.component';
import { distinctSeriesGroupValues, querySeriesErrors } from './line-chart-multi-source';
import { ValueLabelsEditorComponent } from '../../components/value-labels-editor/value-labels-editor.component';
import { fromValueLabelRows, toValueLabelRows, ValueLabelRow } from '../../utils/chart-value-labels';

/** Translation area of the line chart configuration dialog: keys `MM.OCTO_MESHBOARD.LINE_CHART_CONFIG.<member>`. */
export const LINE_CHART_CONFIG_I18N_AREA = 'LINE_CHART_CONFIG';
/** English defaults of the line chart configuration dialog texts (mirrored in i18n/en.json). */
export const DEFAULT_LINE_CHART_CONFIG_MESSAGES = {
  dataSource: 'Data Source',
  selectQueryPlaceholder: 'Select a Query...',
  selectValueFieldPlaceholder: 'Select value field...',
  filters: 'Filters',
  filtersHint: 'Define filters to narrow down the data.',
  cancel: 'Cancel',
  save: 'Save',
  queryLabel: 'Query',
  queryHint: 'Select a stream-data query on the archive you want to chart — a simple one is enough. The widget picks the rollup rung and downsamples itself; the fields below group the rows into series.',
  resolutionAware: 'Resolution-aware archive selection',
  resolutionAwareHint: 'Picks the coarsest rollup that still yields the target point count for the visible time range, then downsamples against it. Each scoped source entity renders as its own line.',
  aggregation: 'Aggregation',
  aggregationHint: 'How the {valueField} is reduced across buckets. Energy registers are additive → Sum. Never guessed.',
  aggregationHintValueField: 'Value Field',
  fieldMapping: 'Field Mapping',
  categoryFieldXAxis: 'Category Field (X-Axis)',
  selectDateTimeFieldPlaceholder: 'Select date/time field...',
  categoryFieldHint: 'Date/time field used for the X-axis (e.g., timeRange_from).',
  seriesGroupField: 'Series Group Field',
  selectGroupingFieldPlaceholder: 'Select grouping field...',
  seriesGroupFieldHint: 'Each unique value becomes a separate line (e.g., OBIS code).',
  excludedSeries: 'Excluded series',
  excludedSeriesPlaceholder: 'No series excluded - pick or type a value',
  seriesGroupValuesFailed: 'Could not load the values of {field} - type a value and press Enter.',
  seriesGroupValuesIncomplete: 'Only {read} of {total} source entities were read, so the list may miss values of {field} - type a missing value and press Enter.',
  excludedSeriesHint: 'Values of {field} whose line is left out. Exact match on the stored value.',
  valueFieldYAxis: 'Value Field (Y-Axis)',
  valueFieldHint: 'Numeric field for Y-axis values (e.g., sum).',
  unitField: 'Unit Field',
  selectUnitFieldPlaceholder: 'Select unit field (optional)...',
  unitFieldHint: 'Optional unit field (e.g., kWh, m3). Creates separate Y-axes per unit.',
  seriesNames: 'Series Names',
  series: 'Series',
  seriesHint: 'The primary query\'s series come first, then the series below in this order (in a stacked area chart: bottom to top). All series share one time axis; each query can follow its own entity selector.',
  chartOptions: 'Chart Options',
  chartType: 'Chart Type',
  chartTypeLine: 'Line',
  chartTypeArea: 'Area',
  stacked: 'Stacked',
  stackedHint: 'Series stack in their order; a bucket without data stays a gap.',
  bucketSize: 'Bucket size',
  bucketSizeHint: 'Automatic follows the chart width. A fixed size gives one point per bucket of the time range, aligned on the board\'s time zone (a day of 15 minutes has 96 points).',
  bucketAutomatic: 'Automatic (chart width)',
  bucketOneHour: '1 hour',
  bucketMinutes: '{minutes} min',
  showLegend: 'Show Legend',
  showMarkers: 'Show Markers',
  showDataBadge: 'Show data badge',
  legendPosition: 'Legend Position',
  legendTop: 'Top',
  legendBottom: 'Bottom',
  legendLeft: 'Left',
  legendRight: 'Right',
  referenceLines: 'Reference Lines',
  referenceLinesHint: 'Add horizontal threshold lines to the chart.',
  referenceValue: 'Value',
  referenceLabel: 'Label (e.g. Limit)',
  referenceColor: 'Color (#ef4444)',
  remove: 'Remove',
  addReferenceLine: '+ Add Reference Line',
  aggregationSum: 'Sum (additive, e.g. energy)',
  aggregationAvg: 'Average (instantaneous)',
  aggregationMax: 'Max (e.g. demand)',
  aggregationMin: 'Min',
  aggregationCount: 'Count',
  aggregationTimeWeightedAvg: 'Time-weighted average (event-based duty cycle)',
};

/**
 * Configuration result from the Line Chart dialog
 */
export interface LineChartConfigResult extends WidgetConfigResult {
  queryRtId: string;
  queryName?: string;
  queryFamily?: QueryFamily;
  ignoreTimeFilter?: boolean;
  timeShift?: MeshBoardTimeShift;
  /** Asset-scope binding: id of the entity selector whose selection scopes the stream-data query. */
  entitySelectorId?: string;
  /** Resolution-aware routing (AB#4290): auto-select the best archive/rollup before querying. */
  resolutionAware?: boolean;
  /** Aggregation the series is reduced with (required when resolutionAware). */
  requiredAggregation?: SeriesAggregationFunction;
  chartType: LineChartType;
  categoryField: string;
  seriesGroupField: string;
  valueField: string;
  unitField?: string;
  showLegend: boolean;
  legendPosition: 'top' | 'bottom' | 'left' | 'right';
  showMarkers: boolean;
  showDataBadge: boolean;
  filters?: FieldFilterDto[];
  referenceLines?: ChartReferenceLine[];
  /** Query and formula series after the primary query's series (AB#7951, AB#7952); absent when none. */
  additionalSeries?: LineChartSeriesDefinition[];
  /** Display options of the primary query's series (AB#7952); absent when default. */
  primarySeries?: LineChartSeriesDisplayOptions;
  /** Stack the series of an area chart (AB#7951). */
  stacked?: boolean;
  /** Fixed bucket size in minutes (AB#8046); absent = follows the chart width. */
  bucketMinutes?: number;
  /** Raw series group values left out of the chart (AB#8128); absent when none. */
  excludedSeriesGroupValues?: string[];
  /** Name per raw series group value (AB#7235); absent = none. */
  seriesLabels?: ChartValueLabels;
}

/**
 * Configuration dialog for Line Chart widgets.
 * Supports line and area chart types with multi-series and multi-axis configuration.
 */
@Component({
  selector: 'mm-line-chart-config-dialog',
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

          @if (selectedQueryFamily === 'streamData') {
            <div class="form-field checkbox-field">
              <label>
                <input type="checkbox" [(ngModel)]="resolutionAware" kendoCheckBox />
                {{ texts().resolutionAware }}
              </label>
            </div>
            <p class="field-hint">{{ texts().resolutionAwareHint }}</p>

            @if (resolutionAware) {
              <div class="form-field">
                <label>{{ texts().aggregation }} <span class="required">*</span></label>
                <kendo-dropdownlist
                  [data]="aggregationOptions()"
                  [textField]="'label'"
                  [valueField]="'value'"
                  [valuePrimitive]="true"
                  [(ngModel)]="requiredAggregation">
                  <ng-template kendoDropDownListValueTemplate let-dataItem>{{ dataItem?.label }}</ng-template>
                </kendo-dropdownlist>
                <p class="field-hint">
                  @for (part of aggregationHintParts(); track $index) {
                    @if (part.slot === 'valueField') {
                      <strong>{{ texts().aggregationHintValueField }}</strong>
                    } @else {
                      <ng-container>{{ part.text }}</ng-container>
                    }
                  }
                </p>
              </div>
            }
          }
        </div>

        <!-- Field Mapping Section -->
        @if (selectedPersistentQuery && queryColumns.length > 0) {
          <div class="config-section">
            <h3 class="section-title">{{ texts().fieldMapping }}</h3>

            <div class="form-field">
              <label>{{ texts().categoryFieldXAxis }} <span class="required">*</span></label>
              <kendo-combobox
                [data]="queryColumns"
                [textField]="'attributePath'"
                [valueField]="'attributePath'"
                [valuePrimitive]="true"
                [(ngModel)]="form.categoryField"
                [placeholder]="texts().selectDateTimeFieldPlaceholder">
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
              <label>{{ texts().seriesGroupField }} <span class="required">*</span></label>
              <kendo-combobox
                [data]="nonNumericColumns"
                [textField]="'attributePath'"
                [valueField]="'attributePath'"
                [valuePrimitive]="true"
                [(ngModel)]="form.seriesGroupField"
                (ngModelChange)="onSeriesGroupFieldChange()"
                [placeholder]="texts().selectGroupingFieldPlaceholder">
                <ng-template kendoComboBoxItemTemplate let-dataItem>
                  <div class="column-item">
                    <span class="column-path">{{ dataItem.attributePath }}</span>
                    <span class="column-type">{{ dataItem.attributeValueType }}</span>
                  </div>
                </ng-template>
              </kendo-combobox>
              <p class="field-hint">{{ texts().seriesGroupFieldHint }}</p>
            </div>

            @if (form.seriesGroupField) {
              <div class="form-field">
                <label for="line-chart-excluded-series">{{ texts().excludedSeries }}</label>
                <kendo-multiselect
                  focusableId="line-chart-excluded-series"
                  data-chart-option="excludedSeriesGroupValues"
                  [data]="filteredSeriesGroupValues"
                  [allowCustom]="true"
                  [filterable]="true"
                  (filterChange)="seriesGroupValueFilter = $event"
                  [loading]="isLoadingSeriesGroupValues"
                  [(ngModel)]="excludedSeriesGroupValues"
                  [placeholder]="texts().excludedSeriesPlaceholder">
                </kendo-multiselect>
                @if (seriesGroupValuesFailed) {
                  <p class="field-hint" data-hint="series-group-values-failed">{{ fmt(texts().seriesGroupValuesFailed, { field: form.seriesGroupField }) }}</p>
                } @else if (seriesGroupValuesIncomplete; as incomplete) {
                  <p class="field-hint" data-hint="series-group-values-incomplete">{{ fmt(texts().seriesGroupValuesIncomplete, { read: incomplete.read, total: incomplete.total, field: form.seriesGroupField }) }}</p>
                } @else {
                  <p class="field-hint">{{ fmt(texts().excludedSeriesHint, { field: form.seriesGroupField }) }}</p>
                }
              </div>
            }

            <div class="form-field">
              <label>{{ texts().valueFieldYAxis }} <span class="required">*</span></label>
              <kendo-combobox
                [data]="numericColumns"
                [textField]="'attributePath'"
                [valueField]="'attributePath'"
                [valuePrimitive]="true"
                [(ngModel)]="form.valueField"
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

            <div class="form-field">
              <label>{{ texts().unitField }}</label>
              <kendo-combobox
                [data]="nonNumericColumns"
                [textField]="'attributePath'"
                [valueField]="'attributePath'"
                [valuePrimitive]="true"
                [(ngModel)]="form.unitField"
                [clearButton]="true"
                [placeholder]="texts().selectUnitFieldPlaceholder">
                <ng-template kendoComboBoxItemTemplate let-dataItem>
                  <div class="column-item">
                    <span class="column-path">{{ dataItem.attributePath }}</span>
                    <span class="column-type">{{ dataItem.attributeValueType }}</span>
                  </div>
                </ng-template>
              </kendo-combobox>
              <p class="field-hint">{{ texts().unitFieldHint }}</p>
            </div>
          </div>
        }

        <!-- Series names (AB#7235) -->
        <div class="config-section" data-line-series-labels>
          <h3 class="section-title">{{ texts().seriesNames }}</h3>
          <mm-value-labels-editor [(rows)]="seriesLabelRows" subject="series"></mm-value-labels-editor>
        </div>

        <!-- Series Section (AB#7951): query series from other stream-data queries on one time grid -->
        @if (selectedQueryFamily === 'streamData') {
          <div class="config-section">
            <h3 class="section-title">{{ texts().series }}</h3>
            <p class="section-hint">{{ texts().seriesHint }}</p>
            <mm-line-chart-series-editor
              [series]="additionalSeries"
              [selectors]="availableEntitySelectors"
              [primary]="primarySeries"
              [stackedChart]="form.chartType === 'area' && form.stacked"
              [areaChart]="form.chartType === 'area'"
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
                       value="line"
                       [(ngModel)]="form.chartType"
                       kendoRadioButton />
                <span>{{ texts().chartTypeLine }}</span>
              </label>
              <label class="radio-label">
                <input type="radio"
                       name="chartType"
                       value="area"
                       [(ngModel)]="form.chartType"
                       kendoRadioButton />
                <span>{{ texts().chartTypeArea }}</span>
              </label>
            </div>
          </div>

          @if (form.chartType === 'area') {
            <div class="form-field checkbox-field">
              <label>
                <input type="checkbox" [(ngModel)]="form.stacked" kendoCheckBox />
                {{ texts().stacked }}
              </label>
            </div>
            <p class="field-hint">{{ texts().stackedHint }}</p>
          }

          @if (selectedQueryFamily === 'streamData') {
            <div class="form-field">
              <label for="line-chart-bucket-size">{{ texts().bucketSize }}</label>
              <kendo-dropdownlist
                id="line-chart-bucket-size"
                data-chart-option="bucketMinutes"
                [data]="bucketSizeOptions"
                [textField]="'label'"
                [valueField]="'value'"
                [valuePrimitive]="true"
                [(ngModel)]="form.bucketMinutes">
              <ng-template kendoDropDownListValueTemplate let-dataItem>{{ dataItem?.label }}</ng-template>
              </kendo-dropdownlist>
            </div>
            <p class="field-hint">{{ texts().bucketSizeHint }}</p>
          }

          <div class="form-row">
            <div class="form-field checkbox-field">
              <label>
                <input type="checkbox" [(ngModel)]="form.showLegend" kendoCheckBox />
                {{ texts().showLegend }}
              </label>
            </div>

            <div class="form-field checkbox-field">
              <label>
                <input type="checkbox" [(ngModel)]="form.showMarkers" kendoCheckBox />
                {{ texts().showMarkers }}
              </label>
            </div>

            <div class="form-field checkbox-field">
              <label>
                <input type="checkbox" [(ngModel)]="form.showDataBadge" kendoCheckBox />
                {{ texts().showDataBadge }}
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
          <h4>{{ texts().referenceLines }}</h4>
          <p class="section-hint">{{ texts().referenceLinesHint }}</p>
          @for (refLine of form.referenceLines; track $index) {
            <div class="reference-line-row">
              <kendo-numerictextbox [(ngModel)]="refLine.value" [format]="'n0'" [placeholder]="texts().referenceValue" [spinners]="false" style="width: 100px;"></kendo-numerictextbox>
              <kendo-textbox [(ngModel)]="refLine.label" [placeholder]="texts().referenceLabel" style="flex: 1;"></kendo-textbox>
              <kendo-textbox [(ngModel)]="refLine.color" [placeholder]="texts().referenceColor" style="width: 110px;"></kendo-textbox>
              <button kendoButton fillMode="flat" (click)="removeReferenceLine($index)">{{ texts().remove }}</button>
            </div>
          }
          <button kendoButton fillMode="flat" (click)="addReferenceLine()">{{ texts().addReferenceLine }}</button>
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
      align-items: center;
    }

    .checkbox-field {
      flex-direction: row;
      align-items: center;
      margin-bottom: 0;
    }

    .checkbox-field label {
      display: flex;
      align-items: center;
      gap: 8px;
      cursor: pointer;
      font-weight: normal;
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

    .form-section {
      margin-top: 8px;
    }

    .form-section h4 {
      margin: 0 0 4px 0;
      font-size: 0.95rem;
      font-weight: 600;
    }

    .reference-line-row {
      display: flex;
      gap: 8px;
      align-items: center;
      margin-bottom: 8px;
    }
  `]
})
export class LineChartConfigDialogComponent implements OnInit {
  private readonly getRuntimeQueryColumnsGQL = inject(GetRuntimeQueryColumnsDtoGQL);
  private readonly queryExecutor = inject(QueryExecutorService);
  private readonly stateService = inject(MeshBoardStateService);
  private readonly windowRef = inject(WindowRef);
  private readonly expressionEvaluator = inject(ExpressionEvaluatorService);

  /** Texts in the host's language (English without a host translation). */
  protected readonly texts: Signal<typeof DEFAULT_LINE_CHART_CONFIG_MESSAGES>;
  /** The aggregation hint, split around `{valueField}` (rendered bold). */
  protected readonly aggregationHintParts: Signal<MeshBoardTextPart[]>;

  constructor() {
    // Assigned here, not as a field initialiser (Vitest class-field snapshot of relative imports).
    this.texts = injectMeshBoardTexts(LINE_CHART_CONFIG_I18N_AREA, DEFAULT_LINE_CHART_CONFIG_MESSAGES);
    this.aggregationHintParts = computed(() => meshBoardTextParts(this.texts().aggregationHint, ['valueField']));
  }

  /** Fills the `{name}` placeholders of a text (template helper). */
  protected fmt(text: string, values: Record<string, string | number>): string {
    return formatMeshBoardMessage(text, values);
  }

  @ViewChild('querySelector') querySelector?: QuerySelectorComponent;

  // Initial values for editing
  @Input() initialQueryRtId?: string;
  @Input() initialQueryName?: string;
  @Input() initialQueryFamily?: QueryFamily;
  @Input() initialIgnoreTimeFilter?: boolean;
  @Input() initialTimeShift?: MeshBoardTimeShift;
  @Input() initialEntitySelectorId?: string;
  @Input() initialResolutionAware?: boolean;
  @Input() initialRequiredAggregation?: SeriesAggregationFunction;
  @Input() initialChartType?: LineChartType;
  @Input() initialCategoryField?: string;
  @Input() initialSeriesGroupField?: string;
  @Input() initialValueField?: string;
  @Input() initialUnitField?: string;
  @Input() initialShowLegend?: boolean;
  @Input() initialLegendPosition?: 'top' | 'bottom' | 'left' | 'right';
  @Input() initialShowMarkers?: boolean;
  @Input() initialShowDataBadge?: boolean;
  @Input() initialReferenceLines?: ChartReferenceLine[];
  @Input() initialFilters?: WidgetFilterConfig[];
  @Input() initialAdditionalSeries?: LineChartSeriesDefinition[];
  @Input() initialStacked?: boolean;
  @Input() initialPrimarySeries?: LineChartSeriesDisplayOptions;
  @Input() initialBucketMinutes?: number;
  @Input() initialExcludedSeriesGroupValues?: string[];
  @Input() initialSeriesLabels?: LocalizedChartValueLabels;

  /** Rows of the series name editor (AB#7235). */
  seriesLabelRows: ValueLabelRow[] = [];

  /** Options of the bucket size dropdown (AB#8046): automatic (`null`) plus the fixed sizes. */
  get bucketSizeOptions(): { value: number | null; label: string }[] {
    const t = this.texts();
    return [
      { value: null, label: t.bucketAutomatic },
      ...LINE_CHART_BUCKET_MINUTES.map(m => ({ value: m, label: m === 60 ? t.bucketOneHour : formatMeshBoardMessage(t.bucketMinutes, { minutes: m }) }))
    ];
  }

  /** Query and formula series of the Series section (AB#7951, AB#7952). */
  additionalSeries: LineChartSeriesDefinition[] = [];
  /** Display options of the primary query's series (AB#7952). */
  primarySeries: LineChartSeriesDisplayOptions | undefined;
  /** Raw series group values left out of the chart (AB#8128). */
  excludedSeriesGroupValues: string[] = [];
  /** Values of the series group field offered for exclusion (AB#8128). */
  seriesGroupValues: string[] = [];
  isLoadingSeriesGroupValues = false;
  /** The offered values could not be loaded; typed values still work. */
  seriesGroupValuesFailed = false;
  /** The source read behind the offered values stopped at its cap (AB#8907): some values may be missing. */
  seriesGroupValuesIncomplete: { read: number; total: number } | null = null;
  private seriesGroupValuesLoadToken = 0;
  /** Text typed into the Excluded series field; narrows the offered values. */
  seriesGroupValueFilter = '';

  /** The offered values that contain the typed text (case-insensitive). */
  get filteredSeriesGroupValues(): string[] {
    const filter = this.seriesGroupValueFilter.trim().toLowerCase();
    return filter ? this.seriesGroupValues.filter(v => v.toLowerCase().includes(filter)) : this.seriesGroupValues;
  }

  // State
  isLoadingInitial = false;
  isLoadingColumns = false;

  // Persistent Query
  selectedPersistentQuery: PersistentQueryItem | null = null;
  queryColumns: QueryColumnItem[] = [];
  numericColumns: QueryColumnItem[] = [];
  nonNumericColumns: QueryColumnItem[] = [];

  /** Per-widget opt-out of the MeshBoard time-filter → stream-data binding. */
  ignoreTimeFilter = false;
  timeShift?: MeshBoardTimeShift;

  /** Asset-scope binding: id of the entity selector whose selection scopes the stream-data query. */
  entitySelectorId?: string;

  /** Resolution-aware routing (AB#4290): auto-select the best archive/rollup before querying. */
  resolutionAware = false;
  /** Aggregation the series is reduced with (required when resolutionAware). */
  requiredAggregation: SeriesAggregationFunction = 'SUM';

  /** Aggregation options for the resolution-aware reducer dropdown. */
  readonly aggregationOptions = computed<{ value: SeriesAggregationFunction; label: string }[]>(() => {
    const t = this.texts();
    return [
      { value: 'SUM', label: t.aggregationSum },
      { value: 'AVG', label: t.aggregationAvg },
      { value: 'MAX', label: t.aggregationMax },
      { value: 'MIN', label: t.aggregationMin },
      { value: 'COUNT', label: t.aggregationCount },
      { value: 'TIME_WEIGHTED_AVG', label: t.aggregationTimeWeightedAvg }
    ];
  });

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
    chartType: 'line' as LineChartType,
    categoryField: '',
    seriesGroupField: '',
    valueField: '',
    unitField: '' as string | undefined,
    showLegend: true,
    legendPosition: 'right' as 'top' | 'bottom' | 'left' | 'right',
    showMarkers: false,
    showDataBadge: true,
    stacked: false,
    bucketMinutes: null as number | null,
    referenceLines: [] as ChartReferenceLine[]
  };

  get isValid(): boolean {
    return this.selectedPersistentQuery !== null
      && this.form.categoryField !== ''
      && this.form.seriesGroupField !== ''
      && this.form.valueField !== ''
      && querySeriesErrors(this.effectiveAdditionalSeries, this.expressionEvaluator).every(e => e === null);
  }

  /** The query series that are saved: none unless the primary query is a stream-data query. */
  get effectiveAdditionalSeries(): LineChartSeriesDefinition[] {
    return this.selectedQueryFamily === 'streamData' ? this.additionalSeries : [];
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
    this.resolutionAware = this.initialResolutionAware ?? false;
    this.requiredAggregation = this.initialRequiredAggregation ?? 'SUM';
    this.form.chartType = this.initialChartType ?? 'line';
    this.form.categoryField = this.initialCategoryField ?? '';
    this.form.seriesGroupField = this.initialSeriesGroupField ?? '';
    this.form.valueField = this.initialValueField ?? '';
    this.form.unitField = this.initialUnitField ?? '';
    this.form.showLegend = this.initialShowLegend ?? true;
    this.form.legendPosition = this.initialLegendPosition ?? 'right';
    this.form.showMarkers = this.initialShowMarkers ?? false;
    this.form.showDataBadge = this.initialShowDataBadge ?? true;
    this.form.referenceLines = this.initialReferenceLines ? [...this.initialReferenceLines] : [];
    this.form.stacked = this.initialStacked ?? false;
    this.form.bucketMinutes = this.initialBucketMinutes && LINE_CHART_BUCKET_MINUTES.includes(this.initialBucketMinutes) ? this.initialBucketMinutes : null;
    this.additionalSeries = this.initialAdditionalSeries ? [...this.initialAdditionalSeries] : [];
    this.primarySeries = this.initialPrimarySeries ? { ...this.initialPrimarySeries } : undefined;
    this.excludedSeriesGroupValues = this.initialExcludedSeriesGroupValues ? [...this.initialExcludedSeriesGroupValues] : [];
    this.seriesLabelRows = toValueLabelRows(this.initialSeriesLabels);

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
      setTimeout(async () => {
        if (this.querySelector) {
          const query = await this.querySelector.selectByRtId(this.initialQueryRtId!);
          if (query) {
            this.selectedPersistentQuery = query;
            await this.loadQueryColumns(query.rtId);
            await this.loadSeriesGroupValues();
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
    this.form.seriesGroupField = '';
    this.form.valueField = '';
    this.form.unitField = '';
    this.excludedSeriesGroupValues = [];
    this.seriesGroupValues = [];
    this.seriesGroupValuesFailed = false;
    this.seriesGroupValuesIncomplete = null;
    this.isLoadingSeriesGroupValues = false;
    this.seriesGroupValuesLoadToken++;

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

      const numericTypes = ['INTEGER', 'FLOAT', 'DOUBLE', 'DECIMAL', 'LONG'];
      this.numericColumns = this.queryColumns.filter(c =>
        numericTypes.includes(c.attributeValueType)
      );
      this.nonNumericColumns = this.queryColumns.filter(c =>
        !numericTypes.includes(c.attributeValueType)
      );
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
    // Time stamp and source entity are row properties of stream-data rows, not columns (AB#8069):
    // offer them so the category and series group fields can be completed in the dialog.
    return withStreamDataRowFields(columns.map(c => ({
      attributePath: c.attributePath,
      attributeValueType: c.attributeValueType ?? '',
      aggregationType: c.aggregationType ?? null
    })));
  }

  /**
   * Loads the values of the series group field offered for exclusion (AB#8128): for a stream-data query the
   * group values of the source entities (the `fetchEntityGroups` read the widget groups by), for a runtime
   * query the distinct values of that column in the query result.
   */
  async loadSeriesGroupValues(): Promise<void> {
    const query = this.selectedPersistentQuery;
    const field = this.form.seriesGroupField;
    const token = ++this.seriesGroupValuesLoadToken;
    this.seriesGroupValues = [];
    this.seriesGroupValuesFailed = false;
    this.seriesGroupValuesIncomplete = null;
    if (!query || !field) {
      this.isLoadingSeriesGroupValues = false;
      return;
    }
    this.isLoadingSeriesGroupValues = true;
    const isCurrent = (): boolean => token === this.seriesGroupValuesLoadToken;
    try {
      const family = queryFamily(query.ckTypeId) ?? this.initialQueryFamily ?? await this.queryExecutor.resolveFamily(query.rtId);
      let values: string[];
      let incomplete: { read: number; total: number } | null = null;
      if (family === 'streamData') {
        const ckTypeId = (await this.queryExecutor.fetchQueryArchive(query.rtId))?.ckTypeId;
        // i18n-raw-ok: internal error, only logged (the hint shows the translated failure text)
        if (!ckTypeId) throw new Error('The query archive has no CK type.');
        const read = await this.queryExecutor.fetchEntityGroupsWithInfo(ckTypeId, field);
        values = [...read.groups.keys()].sort();
        incomplete = read.truncated ? { read: read.read, total: read.total } : null;
      } else {
        const result = await firstValueFrom(this.queryExecutor.execute(family, query.rtId));
        values = distinctSeriesGroupValues(result.rows, field);
      }
      if (isCurrent()) {
        this.seriesGroupValues = values;
        this.seriesGroupValuesIncomplete = incomplete;
      }
    } catch (error) {
      console.error('Error loading series group values:', error);
      if (isCurrent()) this.seriesGroupValuesFailed = true;
    } finally {
      if (isCurrent()) this.isLoadingSeriesGroupValues = false;
    }
  }

  /** The author picked another series group field: the values excluded for the old field no longer apply. */
  async onSeriesGroupFieldChange(): Promise<void> {
    this.excludedSeriesGroupValues = [];
    await this.loadSeriesGroupValues();
  }

  onFiltersChange(updatedFilters: FieldFilterItem[]): void {
    this.filters = updatedFilters;
  }

  onSave(): void {
    if (!this.selectedPersistentQuery) return;

    const filtersDto: FieldFilterDto[] | undefined = this.filters.length > 0
      ? this.filters.map(f => ({
        attributePath: f.attributePath,
        operator: f.operator,
        comparisonValue: f.comparisonValue
      }))
      : undefined;

    const family = queryFamily(this.selectedPersistentQuery.ckTypeId) ?? this.initialQueryFamily ?? undefined;

    const result: LineChartConfigResult = {
      ckTypeId: '',
      rtId: '',
      queryRtId: this.selectedPersistentQuery.rtId,
      queryName: this.selectedPersistentQuery.name,
      queryFamily: family,
      ignoreTimeFilter: this.ignoreTimeFilter,
      timeShift: family === 'streamData' ? normalizeTimeShift(this.timeShift) : undefined,
      entitySelectorId: this.entitySelectorId,
      resolutionAware: this.resolutionAware || undefined,
      requiredAggregation: this.resolutionAware ? this.requiredAggregation : undefined,
      chartType: this.form.chartType,
      categoryField: this.form.categoryField,
      seriesGroupField: this.form.seriesGroupField,
      valueField: this.form.valueField,
      unitField: this.form.unitField || undefined,
      showLegend: this.form.showLegend,
      legendPosition: this.form.legendPosition,
      showMarkers: this.form.showMarkers,
      showDataBadge: this.form.showDataBadge,
      referenceLines: this.form.referenceLines.length > 0 ? this.form.referenceLines : undefined,
      filters: filtersDto,
      additionalSeries: this.effectiveAdditionalSeries.length > 0 ? this.effectiveAdditionalSeries : undefined,
      stacked: this.form.chartType === 'area' && this.form.stacked ? true : undefined,
      primarySeries: this.selectedQueryFamily === 'streamData' ? this.primarySeries : undefined,
      bucketMinutes: this.selectedQueryFamily === 'streamData' && this.form.bucketMinutes ? this.form.bucketMinutes : undefined,
      excludedSeriesGroupValues: this.excludedSeriesGroupValues.length > 0 ? [...this.excludedSeriesGroupValues] : undefined,
      seriesLabels: fromValueLabelRows(this.seriesLabelRows)
    };

    this.windowRef.close(result);
  }

  addReferenceLine(): void {
    this.form.referenceLines.push({ value: 0, label: '', color: '#ef4444' });
  }

  removeReferenceLine(index: number): void {
    this.form.referenceLines.splice(index, 1);
  }

  onCancel(): void {
    this.windowRef.close();
  }
}
