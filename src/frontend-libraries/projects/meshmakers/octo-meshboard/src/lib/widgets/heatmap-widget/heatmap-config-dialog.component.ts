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
import { HeatmapColorScheme, HeatmapColorMode, HeatmapAggregation, HeatmapTimeWindow, RelativeTimeUnit, WidgetFilterConfig, EntitySelectorConfig } from '../../models/meshboard.models';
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
import { EntitySelectorScopePickerComponent } from '../../components/entity-selector-scope-picker/entity-selector-scope-picker.component';
import { columnProbeWindow } from '../../utils/column-probe-window';
import { injectMeshBoardTexts } from '../../texts/meshboard-texts';

/** Translation area of the heatmap configuration dialog: keys `MM.OCTO_MESHBOARD.HEATMAP_CONFIG.<member>`. */
export const HEATMAP_CONFIG_I18N_AREA = 'HEATMAP_CONFIG';
/** English defaults of the heatmap configuration dialog texts (mirrored in i18n/en.json). */
export const DEFAULT_HEATMAP_CONFIG_MESSAGES = {
  dataSource: 'Data Source',
  queryLabel: 'Query',
  selectQueryPlaceholder: 'Select a Query...',
  fieldMapping: 'Field Mapping',
  selectDateTimeFieldPlaceholder: 'Select date/time field...',
  aggregation: 'Aggregation',
  filters: 'Filters',
  filtersHint: 'Define filters to narrow down the data.',
  showLegend: 'Show Legend',
  legendPosition: 'Legend Position',
  legendTop: 'Top',
  legendBottom: 'Bottom',
  legendLeft: 'Left',
  legendRight: 'Right',
  cancel: 'Cancel',
  save: 'Save',
  queryHint: 'Select a query containing datetime data for the heatmap.',
  ownTimeWindow: 'Own time window (instead of the board time filter)',
  last: 'Last',
  unit: 'Unit',
  timeWindowHint: 'The widget always shows this rolling window (e.g. the last 30 days) and ignores the board time filter. The window is shown in the widget.',
  dateTimeField: 'Date/Time Field',
  dateTimeFieldHint: 'The datetime field used to group data into day/hour buckets.',
  dateTimeEndField: 'Date/Time End Field',
  selectEndFieldPlaceholder: 'Select end field (optional)...',
  dateTimeEndFieldHint: 'Optional: end-of-interval field (e.g. timeRange.to). When set, sub-hour intervals are auto-detected.',
  timestampIsBucketEnd: 'Date marks the end of a bucket (rollup archives)',
  bucketWidthMinutes: 'Bucket width (minutes)',
  bucketWidthHint: 'Each row is moved back by this width to its bucket start before it is put into an hour, so the bucket ending at 09:00 counts for 08:00.',
  valueField: 'Value Field',
  selectValueFieldOptionalPlaceholder: 'Select value field (optional)...',
  valueFieldHint: 'Numeric field to aggregate. Leave empty for count aggregation.',
  aggregationHint: 'How to aggregate values within each time slot.',
  weightField: 'Weight Field',
  selectWeightFieldPlaceholder: 'Select weight (count) field...',
  weightFieldHint: 'Cell = sum of the value field / sum of this field, e.g. value_sum / value_count of a rollup. A cell without rows stays empty.',
  displayOptions: 'Display Options',
  colorMode: 'Color Mode',
  colorModeHint: 'Gradient colors relative to the data\'s min/max. Threshold colors each cell against an expected count: equal = green, below (incl. empty) = amber, above = red.',
  colorScheme: 'Color Scheme',
  targetValue: 'Target Value',
  targetValuePlaceholder: 'Auto (number of scoped sources)',
  targetValueHint: 'Expected value per cell. Leave empty to auto-derive it from the number of asset-scoped sources (e.g. the EnergyMeasurements under the picked MeteringPoint), which requires a "Scope to entity selector" binding above.',
  decimalPlaces: 'Decimal Places',
  decimalPlacesHint: 'Number of decimal places for displayed values (0-6).',
  compactNumbers: 'Compact Numbers (SI: 32k, 1.5M, 3G)',
  valueScale: 'Value Scale',
  valueScaleHint: 'If values are already in thousands (k), select ×1000 so 13.000 displays as 13M.',
  aggregationCount: 'Count (number of rows)',
  aggregationSum: 'Sum (total of values)',
  aggregationAvg: 'Average (mean of values)',
  aggregationWeightedAvg: 'Weighted mean (sum of values / sum of weights)',
  unitHours: 'Hours',
  unitDays: 'Days',
  unitWeeks: 'Weeks',
  unitMonths: 'Months',
  colorModeGradient: 'Gradient',
  colorModeThreshold: 'Threshold',
  schemeGreen: 'Green',
  schemeRedGreen: 'Red-Green',
  schemeBlue: 'Blue',
  schemeHeat: 'Heat',
  multiplierAsIs: 'As-is (×1)',
  multiplierThousands: 'Values are in k (×1000)',
  multiplierMillions: 'Values are in M (×1000000)',
  weightedMeanNeedsFields: 'Weighted mean needs a value field and a weight field.',
  enterBucketWidth: 'Enter the bucket width in whole minutes.',
  enterTimeWindow: 'Enter the time window as a whole number greater than 0.',
};

/**
 * Configuration result from the Heatmap dialog
 */
export interface HeatmapConfigResult extends WidgetConfigResult {
  queryRtId: string;
  queryName?: string;
  queryFamily?: QueryFamily;
  ignoreTimeFilter?: boolean;
  /** Asset-scope binding: id of the entity selector whose selection scopes the stream-data query. */
  entitySelectorId?: string;
  dateField: string;
  dateEndField?: string;
  valueField?: string;
  aggregation: HeatmapAggregation;
  /** `weightedAvg` only: the weight (count) column (AB#7956) */
  weightField?: string;
  /** The date field marks the bucket end; shift rows by {@link bucketWidthMinutes} (AB#7956) */
  timestampIsBucketEnd?: boolean;
  bucketWidthMinutes?: number;
  /** Own relative time window that overrides the board time filter (AB#7956) */
  timeWindow?: HeatmapTimeWindow;
  colorScheme: HeatmapColorScheme;
  colorMode?: HeatmapColorMode;
  thresholdTarget?: number;
  showLegend: boolean;
  legendPosition: 'top' | 'bottom' | 'left' | 'right';
  decimalPlaces?: number;
  compactNumbers?: boolean;
  valueMultiplier?: number;
  filters?: FieldFilterDto[];
}

@Component({
  selector: 'mm-heatmap-config-dialog',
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
    EntitySelectorScopePickerComponent,
    LoadingOverlayComponent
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

          @if (selectedQueryFamily !== 'runtime') {
            <div class="form-field checkbox-field">
              <label>
                <input type="checkbox" [(ngModel)]="form.useTimeWindow" kendoCheckBox />
                {{ texts().ownTimeWindow }}
              </label>
            </div>
            @if (form.useTimeWindow) {
              <div class="form-row">
                <div class="form-field">
                  <label>{{ texts().last }} <span class="required">*</span></label>
                  <kendo-numerictextbox
                    [(ngModel)]="form.timeWindowValue"
                    [min]="1"
                    [step]="1"
                    [decimals]="0"
                    format="n0">
                  </kendo-numerictextbox>
                </div>
                <div class="form-field">
                  <label>{{ texts().unit }}</label>
                  <kendo-dropdownlist
                    [data]="timeWindowUnitOptions()"
                    [textField]="'label'"
                    [valueField]="'value'"
                    [valuePrimitive]="true"
                    [(ngModel)]="form.timeWindowUnit">
                    <ng-template kendoDropDownListValueTemplate let-dataItem>{{ dataItem?.label }}</ng-template>
                  </kendo-dropdownlist>
                </div>
              </div>
              <p class="field-hint">{{ texts().timeWindowHint }}</p>
            }
          }

          @if (!form.useTimeWindow || selectedQueryFamily === 'runtime') {
            <mm-sd-time-filter-toggle
              [family]="selectedQueryFamily"
              [(ignoreTimeFilter)]="ignoreTimeFilter">
            </mm-sd-time-filter-toggle>
          }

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
              <label>{{ texts().dateTimeField }} <span class="required">*</span></label>
              <kendo-combobox
                [data]="dateTimeColumns"
                [textField]="'attributePath'"
                [valueField]="'attributePath'"
                [valuePrimitive]="true"
                [(ngModel)]="form.dateField"
                [placeholder]="texts().selectDateTimeFieldPlaceholder">
                <ng-template kendoComboBoxItemTemplate let-dataItem>
                  <div class="column-item">
                    <span class="column-path">{{ dataItem.attributePath }}</span>
                    <span class="column-type">{{ dataItem.attributeValueType }}</span>
                  </div>
                </ng-template>
              </kendo-combobox>
              <p class="field-hint">{{ texts().dateTimeFieldHint }}</p>
            </div>

            <div class="form-field">
              <label>{{ texts().dateTimeEndField }}</label>
              <kendo-combobox
                [data]="dateTimeColumns"
                [textField]="'attributePath'"
                [valueField]="'attributePath'"
                [valuePrimitive]="true"
                [(ngModel)]="form.dateEndField"
                [clearButton]="true"
                [placeholder]="texts().selectEndFieldPlaceholder">
                <ng-template kendoComboBoxItemTemplate let-dataItem>
                  <div class="column-item">
                    <span class="column-path">{{ dataItem.attributePath }}</span>
                    <span class="column-type">{{ dataItem.attributeValueType }}</span>
                  </div>
                </ng-template>
              </kendo-combobox>
              <p class="field-hint">{{ texts().dateTimeEndFieldHint }}</p>
            </div>

            @if (!form.dateEndField) {
              <div class="form-field checkbox-field">
                <label>
                  <input type="checkbox" [(ngModel)]="form.timestampIsBucketEnd" kendoCheckBox />
                  {{ texts().timestampIsBucketEnd }}
                </label>
              </div>
              @if (form.timestampIsBucketEnd) {
                <div class="form-field">
                  <label>{{ texts().bucketWidthMinutes }} <span class="required">*</span></label>
                  <kendo-numerictextbox
                    [(ngModel)]="form.bucketWidthMinutes"
                    [min]="1"
                    [step]="1"
                    [decimals]="0"
                    format="n0">
                  </kendo-numerictextbox>
                  <p class="field-hint">{{ texts().bucketWidthHint }}</p>
                </div>
              }
            }

            <div class="form-field">
              <label>{{ texts().valueField }}</label>
              <kendo-combobox
                [data]="numericColumns"
                [textField]="'attributePath'"
                [valueField]="'attributePath'"
                [valuePrimitive]="true"
                [(ngModel)]="form.valueField"
                [clearButton]="true"
                [placeholder]="texts().selectValueFieldOptionalPlaceholder">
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
              <label>{{ texts().aggregation }}</label>
              <kendo-dropdownlist
                [data]="aggregationOptions()"
                [textField]="'label'"
                [valueField]="'value'"
                [valuePrimitive]="true"
                [(ngModel)]="form.aggregation">
                <ng-template kendoDropDownListValueTemplate let-dataItem>{{ dataItem?.label }}</ng-template>
              </kendo-dropdownlist>
              <p class="field-hint">{{ texts().aggregationHint }}</p>
            </div>

            @if (form.aggregation === 'weightedAvg') {
              <div class="form-field">
                <label>{{ texts().weightField }} <span class="required">*</span></label>
                <kendo-combobox
                  [data]="numericColumns"
                  [textField]="'attributePath'"
                  [valueField]="'attributePath'"
                  [valuePrimitive]="true"
                  [(ngModel)]="form.weightField"
                  [clearButton]="true"
                  [placeholder]="texts().selectWeightFieldPlaceholder">
                  <ng-template kendoComboBoxItemTemplate let-dataItem>
                    <div class="column-item">
                      <span class="column-path">{{ dataItem.attributePath }}</span>
                      <span class="column-type">{{ dataItem.attributeValueType }}</span>
                    </div>
                  </ng-template>
                </kendo-combobox>
                <p class="field-hint">{{ texts().weightFieldHint }}</p>
              </div>
            }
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

        <!-- Display Options Section -->
        <div class="config-section">
          <h3 class="section-title">{{ texts().displayOptions }}</h3>

          <div class="form-field">
            <label>{{ texts().colorMode }}</label>
            <div class="color-scheme-grid">
              @for (mode of colorModeOptions(); track mode.value) {
                <label class="radio-label">
                  <input type="radio"
                         name="colorMode"
                         [value]="mode.value"
                         [(ngModel)]="form.colorMode"
                         kendoRadioButton />
                  <span class="color-scheme-preview">{{ mode.label }}</span>
                </label>
              }
            </div>
            <p class="field-hint">{{ texts().colorModeHint }}</p>
          </div>

          @if (form.colorMode === 'gradient') {
            <div class="form-field">
              <label>{{ texts().colorScheme }}</label>
              <div class="color-scheme-grid">
                @for (scheme of colorSchemeOptions(); track scheme.value) {
                  <label class="radio-label">
                    <input type="radio"
                           name="colorScheme"
                           [value]="scheme.value"
                           [(ngModel)]="form.colorScheme"
                           kendoRadioButton />
                    <span class="color-scheme-preview">
                      <span class="color-swatch" [style.background]="scheme.previewColor"></span>
                      {{ scheme.label }}
                    </span>
                  </label>
                }
              </div>
            </div>
          } @else {
            <div class="form-field">
              <label>{{ texts().targetValue }}</label>
              <kendo-numerictextbox
                [(ngModel)]="form.thresholdTarget"
                [min]="0"
                [step]="1"
                [decimals]="0"
                format="n0"
                [placeholder]="texts().targetValuePlaceholder">
              </kendo-numerictextbox>
              <p class="field-hint">{{ texts().targetValueHint }}</p>
            </div>
          }

          <div class="form-field">
            <label>{{ texts().decimalPlaces }}</label>
            <kendo-numerictextbox
              [(ngModel)]="form.decimalPlaces"
              [min]="0"
              [max]="6"
              [step]="1"
              [decimals]="0"
              format="n0">
            </kendo-numerictextbox>
            <p class="field-hint">{{ texts().decimalPlacesHint }}</p>
          </div>

          <div class="form-row">
            <div class="form-field checkbox-field">
              <label>
                <input type="checkbox" [(ngModel)]="form.compactNumbers" kendoCheckBox />
                {{ texts().compactNumbers }}
              </label>
            </div>
          </div>

          @if (form.compactNumbers) {
            <div class="form-field">
              <label>{{ texts().valueScale }}</label>
              <kendo-dropdownlist
                [data]="valueMultiplierOptions()"
                [textField]="'label'"
                [valueField]="'value'"
                [valuePrimitive]="true"
                [(ngModel)]="form.valueMultiplier">
                <ng-template kendoDropDownListValueTemplate let-dataItem>{{ dataItem?.label }}</ng-template>
              </kendo-dropdownlist>
              <p class="field-hint">{{ texts().valueScaleHint }}</p>
            </div>
          }

          <div class="form-row">
            <div class="form-field checkbox-field">
              <label>
                <input type="checkbox" [(ngModel)]="form.showLegend" kendoCheckBox />
                {{ texts().showLegend }}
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
      </div>

      @if (selectedPersistentQuery && optionsError; as message) {
        <p class="options-error" role="alert">{{ message }}</p>
      }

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

    .color-scheme-grid {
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

    .color-scheme-preview {
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .color-swatch {
      display: inline-block;
      width: 16px;
      height: 16px;
      border-radius: 3px;
      border: 1px solid var(--kendo-color-border, #dee2e6);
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

    .column-item {
      display: flex;
      justify-content: space-between;
      gap: 16px;
    }

    .column-path {
      font-weight: 500;
    }

    .options-error {
      margin: 0 16px 8px;
      font-size: 0.85rem;
      color: var(--kendo-color-error, #dc3545);
    }

    .column-type {
      font-size: 0.8rem;
      color: var(--kendo-color-subtle, #6c757d);
    }
  `]
})
export class HeatmapConfigDialogComponent implements OnInit {
  private readonly getRuntimeQueryColumnsGQL = inject(GetRuntimeQueryColumnsDtoGQL);
  private readonly queryExecutor = inject(QueryExecutorService);
  private readonly stateService = inject(MeshBoardStateService);
  private readonly windowRef = inject(WindowRef);

  /** Texts in the host's language (English without a host translation). */
  protected readonly texts: Signal<typeof DEFAULT_HEATMAP_CONFIG_MESSAGES>;

  constructor() {
    // Assigned here, not as a field initialiser (Vitest class-field snapshot of relative imports).
    this.texts = injectMeshBoardTexts(HEATMAP_CONFIG_I18N_AREA, DEFAULT_HEATMAP_CONFIG_MESSAGES);
  }

  @ViewChild('querySelector') querySelector?: QuerySelectorComponent;

  // Initial values for editing
  @Input() initialQueryRtId?: string;
  @Input() initialQueryName?: string;
  @Input() initialQueryFamily?: QueryFamily;
  @Input() initialIgnoreTimeFilter?: boolean;
  @Input() initialEntitySelectorId?: string;
  @Input() initialDateField?: string;
  @Input() initialDateEndField?: string;
  @Input() initialValueField?: string;
  @Input() initialAggregation?: HeatmapAggregation;
  @Input() initialWeightField?: string;
  @Input() initialTimestampIsBucketEnd?: boolean;
  @Input() initialBucketWidthMinutes?: number;
  @Input() initialTimeWindow?: HeatmapTimeWindow;
  @Input() initialColorScheme?: HeatmapColorScheme;
  @Input() initialColorMode?: HeatmapColorMode;
  @Input() initialThresholdTarget?: number;
  @Input() initialShowLegend?: boolean;
  @Input() initialLegendPosition?: 'top' | 'bottom' | 'left' | 'right';
  @Input() initialDecimalPlaces?: number;
  @Input() initialCompactNumbers?: boolean;
  @Input() initialValueMultiplier?: number;
  @Input() initialFilters?: WidgetFilterConfig[];

  // State
  isLoadingInitial = false;
  isLoadingColumns = false;

  // Persistent Query
  selectedPersistentQuery: PersistentQueryItem | null = null;
  ignoreTimeFilter = false;
  entitySelectorId?: string;
  queryColumns: QueryColumnItem[] = [];
  numericColumns: QueryColumnItem[] = [];
  dateTimeColumns: QueryColumnItem[] = [];

  // Filter state
  filters: FieldFilterItem[] = [];
  filterVariables: FilterVariable[] = [];

  // Aggregation options
  readonly aggregationOptions = computed(() => {
    const t = this.texts();
    return [
      { value: 'count', label: t.aggregationCount },
      { value: 'sum', label: t.aggregationSum },
      { value: 'avg', label: t.aggregationAvg },
      { value: 'weightedAvg', label: t.aggregationWeightedAvg }
    ];
  });

  // Own time window units (AB#7956)
  readonly timeWindowUnitOptions = computed<{ value: RelativeTimeUnit; label: string }[]>(() => {
    const t = this.texts();
    return [
      { value: 'hours', label: t.unitHours },
      { value: 'days', label: t.unitDays },
      { value: 'weeks', label: t.unitWeeks },
      { value: 'months', label: t.unitMonths }
    ];
  });

  // Color mode options
  readonly colorModeOptions = computed(() => [
    { value: 'gradient' as HeatmapColorMode, label: this.texts().colorModeGradient },
    { value: 'threshold' as HeatmapColorMode, label: this.texts().colorModeThreshold }
  ]);

  // Color scheme options
  readonly colorSchemeOptions = computed(() => {
    const t = this.texts();
    return [
      { value: 'green' as HeatmapColorScheme, label: t.schemeGreen, previewColor: '#66bb6a' },
      { value: 'redGreen' as HeatmapColorScheme, label: t.schemeRedGreen, previewColor: '#aed581' },
      { value: 'blue' as HeatmapColorScheme, label: t.schemeBlue, previewColor: '#42a5f5' },
      { value: 'heat' as HeatmapColorScheme, label: t.schemeHeat, previewColor: '#ff9800' }
    ];
  });

  // Value multiplier options
  readonly valueMultiplierOptions = computed(() => {
    const t = this.texts();
    return [
      { value: 1, label: t.multiplierAsIs },
      { value: 1000, label: t.multiplierThousands },
      { value: 1000000, label: t.multiplierMillions }
    ];
  });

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
    dateField: '',
    dateEndField: '' as string | undefined,
    valueField: '' as string | undefined,
    aggregation: 'count' as HeatmapAggregation,
    weightField: undefined as string | undefined,
    timestampIsBucketEnd: false,
    bucketWidthMinutes: undefined as number | undefined,
    useTimeWindow: false,
    timeWindowValue: 30 as number | undefined,
    timeWindowUnit: 'days' as RelativeTimeUnit,
    colorScheme: 'green' as HeatmapColorScheme,
    colorMode: 'gradient' as HeatmapColorMode,
    thresholdTarget: undefined as number | undefined,
    showLegend: true,
    legendPosition: 'bottom' as 'top' | 'bottom' | 'left' | 'right',
    decimalPlaces: 2,
    compactNumbers: false,
    valueMultiplier: 1
  };

  get isValid(): boolean {
    return this.selectedPersistentQuery !== null && this.form.dateField !== '' && this.optionsError === null;
  }

  /** Why the AB#7956 options block saving, or `null`. */
  get optionsError(): string | null {
    if (this.form.aggregation === 'weightedAvg' && (!this.form.valueField || !this.form.weightField)) {
      return this.texts().weightedMeanNeedsFields;
    }
    if (this.form.timestampIsBucketEnd && !this.form.dateEndField && !isPositiveInteger(this.form.bucketWidthMinutes)) {
      return this.texts().enterBucketWidth;
    }
    if (this.form.useTimeWindow && this.selectedQueryFamily !== 'runtime' && !isPositiveInteger(this.form.timeWindowValue)) {
      return this.texts().enterTimeWindow;
    }
    return null;
  }

  /** Entity selectors available on the current MeshBoard (for the scope picker). */
  get availableEntitySelectors(): EntitySelectorConfig[] {
    return this.stateService.getEntitySelectors();
  }

  get selectedQueryFamily(): QueryFamily | null {
    return queryFamily(this.selectedPersistentQuery?.ckTypeId) ?? this.initialQueryFamily ?? null;
  }

  async ngOnInit(): Promise<void> {
    // Initialize filter variables from MeshBoard state
    this.filterVariables = this.stateService.getVariables().map(v => ({
      name: v.name,
      label: v.label || v.name,
      type: v.type
    }));

    // Initialize form with initial values
    this.form.dateField = this.initialDateField ?? '';
    this.form.dateEndField = this.initialDateEndField;
    this.form.valueField = this.initialValueField;
    this.form.aggregation = this.initialAggregation ?? 'count';
    this.form.weightField = this.initialWeightField;
    this.form.timestampIsBucketEnd = this.initialTimestampIsBucketEnd ?? false;
    this.form.bucketWidthMinutes = this.initialBucketWidthMinutes;
    this.form.useTimeWindow = !!this.initialTimeWindow;
    this.form.timeWindowValue = this.initialTimeWindow?.value ?? 30;
    this.form.timeWindowUnit = this.initialTimeWindow?.unit ?? 'days';
    this.form.colorScheme = this.initialColorScheme ?? 'green';
    this.form.colorMode = this.initialColorMode ?? 'gradient';
    this.form.thresholdTarget = this.initialThresholdTarget;
    this.form.showLegend = this.initialShowLegend ?? true;
    this.form.legendPosition = this.initialLegendPosition ?? 'bottom';
    this.form.decimalPlaces = this.initialDecimalPlaces ?? 2;
    this.form.compactNumbers = this.initialCompactNumbers ?? false;
    this.form.valueMultiplier = this.initialValueMultiplier ?? 1;
    this.ignoreTimeFilter = this.initialIgnoreTimeFilter ?? false;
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

    // If editing with initial query, load it after view init
    if (this.initialQueryRtId) {
      this.isLoadingInitial = true;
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
    this.dateTimeColumns = [];
    this.filters = [];
    this.form.dateField = '';
    this.form.dateEndField = undefined;
    this.form.valueField = undefined;
    this.form.weightField = undefined;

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
      const dateTimeTypes = ['DATE_TIME', 'DATETIME', 'DATE'];

      this.numericColumns = this.queryColumns.filter(c =>
        numericTypes.includes(c.attributeValueType)
      );
      this.dateTimeColumns = this.queryColumns.filter(c =>
        dateTimeTypes.includes(c.attributeValueType)
      );

      // If no explicit datetime columns found, also allow string columns
      // (datetime values are sometimes returned as strings)
      if (this.dateTimeColumns.length === 0) {
        this.dateTimeColumns = this.queryColumns;
      }

      if (!this.initialQueryRtId && this.dateTimeColumns.length > 0) {
        this.form.dateField = this.dateTimeColumns[0].attributePath;
      }
    } catch (error) {
      console.error('Error loading query columns:', error);
      this.queryColumns = [];
      this.numericColumns = [];
      this.dateTimeColumns = [];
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
    const weighted = this.form.aggregation === 'weightedAvg';
    const bucketEnd = this.form.timestampIsBucketEnd && !this.form.dateEndField;
    const timeWindow: HeatmapTimeWindow | undefined = this.form.useTimeWindow && family !== 'runtime' && isPositiveInteger(this.form.timeWindowValue)
      ? { value: this.form.timeWindowValue, unit: this.form.timeWindowUnit }
      : undefined;

    const result: HeatmapConfigResult = {
      ckTypeId: '',
      rtId: '',
      queryRtId: this.selectedPersistentQuery.rtId,
      queryName: this.selectedPersistentQuery.name,
      queryFamily: family,
      ignoreTimeFilter: this.ignoreTimeFilter,
      entitySelectorId: this.entitySelectorId,
      dateField: this.form.dateField,
      dateEndField: this.form.dateEndField || undefined,
      valueField: this.form.valueField || undefined,
      aggregation: this.form.aggregation,
      weightField: weighted ? (this.form.weightField || undefined) : undefined,
      timestampIsBucketEnd: bucketEnd ? true : undefined,
      bucketWidthMinutes: bucketEnd ? this.form.bucketWidthMinutes : undefined,
      timeWindow,
      colorScheme: this.form.colorScheme,
      colorMode: this.form.colorMode,
      thresholdTarget: this.form.colorMode === 'threshold' ? (this.form.thresholdTarget ?? undefined) : undefined,
      showLegend: this.form.showLegend,
      legendPosition: this.form.legendPosition,
      decimalPlaces: this.form.decimalPlaces,
      compactNumbers: this.form.compactNumbers,
      valueMultiplier: this.form.compactNumbers ? this.form.valueMultiplier : undefined,
      filters: filtersDto
    };

    this.windowRef.close(result);
  }

  onCancel(): void {
    this.windowRef.close();
  }
}

function isPositiveInteger(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}
