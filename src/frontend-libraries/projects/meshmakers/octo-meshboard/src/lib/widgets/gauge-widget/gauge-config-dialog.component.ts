import { Component, Input, OnInit, inject, ViewChild, signal, computed, Signal, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { WindowRef } from '@progress/kendo-angular-dialog';
import { ButtonsModule } from '@progress/kendo-angular-buttons';
import { InputsModule } from '@progress/kendo-angular-inputs';
import { DropDownsModule } from '@progress/kendo-angular-dropdowns';
import { CkTypeSelectorInputComponent, FieldFilterEditorComponent, FieldFilterItem, FilterVariable } from '@meshmakers/octo-ui';
import { CkTypeSelectorItem, CkTypeSelectorService, FieldFilterOperatorsDto, AttributeSelectorService, AttributeItem, FieldFilterDto } from '@meshmakers/octo-services';
import { EntitySelectInputComponent, MM_ACTION_ICONS } from '@meshmakers/shared-ui';
import { LoadingOverlayComponent } from '../../components/loading-overlay/loading-overlay.component';
import { GetEntitiesByCkTypeDtoGQL } from '../../graphQL/getEntitiesByCkType';
import { QueryExecutorService } from '../../services/query-executor.service';
import { GetRuntimeQueryColumnsDtoGQL } from '../../graphQL/getRuntimeQueryColumns';
import { firstValueFrom } from 'rxjs';
import { GaugeType, GaugeRange, KpiQueryMode, WidgetFilterConfig, EntitySelectorConfig, MeshBoardVariable } from '../../models/meshboard.models';
import { WidgetConfigResult } from '../../services/widget-registry.service';
import { MeshBoardStateService } from '../../services/meshboard-state.service';
import { RuntimeEntityItem, PersistentQueryItem, QueryColumnItem, CategoryValueItem, RuntimeEntitySelectDataSource, RuntimeEntityDialogDataSource, DEFAULT_RUNTIME_ENTITY_DIALOG_COLUMNS_MESSAGES, RUNTIME_ENTITY_DIALOG_COLUMNS_I18N_AREA } from '../../utils/runtime-entity-data-sources';
import { QueryFamily, queryFamily } from '../../utils/query-family';
import { QuerySelectorComponent } from '../../components/query-selector/query-selector.component';
import { SdTimeFilterToggleComponent } from '../../components/sd-time-filter-toggle/sd-time-filter-toggle.component';
import { EntitySelectorScopePickerComponent } from '../../components/entity-selector-scope-picker/entity-selector-scope-picker.component';
import { matchesAttributePath } from '../../utils/widget-data-utils';
import { ExpressionEvaluatorService } from '@meshmakers/octo-process-diagrams';
import { declaredFormulaVariableNames, FormulaValidationResult, validateFormulaField } from '../../utils/meshboard-formula';
import { FormulaFieldComponent } from '../../components/formula-field/formula-field.component';
import { columnProbeWindow } from '../../utils/column-probe-window';
import { injectMeshBoardTexts } from '../../texts/meshboard-texts';
import { formatMeshBoardMessage } from '../../utils/meshboard-messages';
import { injectEntitySelectTexts } from '../../texts/entity-select-texts';

/**
 * Data source type for Gauge. `'formula'` computes the value from a formula over MeshBoard
 * variables (stored as static data source with `valueMode: 'formula'`, AB#7950).
 */
export type GaugeDataSourceType = 'runtimeEntity' | 'persistentQuery' | 'formula';

/**
 * Configuration result from the Gauge dialog
 */
export interface GaugeConfigResult extends WidgetConfigResult {
  dataSourceType: GaugeDataSourceType;
  // Runtime entity fields
  ckTypeId: string;
  rtId?: string;
  valueAttribute: string;
  labelAttribute?: string;
  // Persistent query fields
  queryRtId?: string;
  queryName?: string;
  queryFamily?: QueryFamily;
  ignoreTimeFilter?: boolean;
  /** Asset-scope binding: id of the entity selector whose selection scopes the stream-data query. */
  entitySelectorId?: string;
  queryMode?: KpiQueryMode;
  queryValueField?: string;
  queryCategoryField?: string;
  queryCategoryValue?: string;
  // Formula field (AB#7950)
  formula?: string;
  // Gauge options
  gaugeType: GaugeType;
  min?: number;
  max?: number;
  ranges?: GaugeRange[];
  showLabel?: boolean;
  prefix?: string;
  suffix?: string;
  reverse?: boolean;
  // Filters
  filters?: FieldFilterDto[];
}

/** Translation area of the gauge configuration dialog: keys `MM.OCTO_MESHBOARD.GAUGE_CONFIG.<member>`. */
export const GAUGE_CONFIG_I18N_AREA = 'GAUGE_CONFIG';
/** English defaults of the gauge configuration dialog texts (mirrored in i18n/en.json). */
export const DEFAULT_GAUGE_CONFIG_MESSAGES = {
  dataSource: 'Data Source',
  runtimeEntity: 'Runtime Entity',
  query: 'Query',
  formula: 'Formula',
  runtimeEntities: 'Runtime Entities',
  selectRuntimeEntitiesPlaceholder: 'Select Runtime Entities...',
  selectRuntimeEntitiesTitle: 'Select Runtime Entities',
  runtimeEntitiesHint: 'Select the type of Runtime Entities for the data source.',
  entity: 'Entity',
  searchEntityPlaceholder: 'Search for an entity...',
  selectEntityTitle: 'Select Entity',
  firstSelectRuntimeEntities: 'First select Runtime Entities...',
  valueAttribute: 'Value Attribute',
  searchAttributePlaceholder: 'Search or select an attribute...',
  loadingAttributes: 'Loading attributes...',
  selectQueryPlaceholder: 'Select a Query...',
  queryMode: 'Query Mode',
  simpleCountHint: 'Shows the total count of query results.',
  aggregationHint: 'Shows the aggregated value from the query.',
  groupedAggregationHint: 'Shows the value for a specific category.',
  valueField: 'Value Field',
  selectValueFieldPlaceholder: 'Select value field...',
  loadingColumns: 'Loading columns...',
  categoryField: 'Category Field',
  selectCategoryFieldPlaceholder: 'Select category field...',
  categoryValue: 'Category Value',
  selectCategoryValuePlaceholder: 'Select category value...',
  loadingValues: 'Loading values...',
  firstSelectCategoryField: 'First select a category field...',
  displayOptions: 'Display Options',
  prefix: 'Prefix',
  prefixPlaceholder: 'e.g., $, EUR...',
  suffix: 'Suffix',
  suffixPlaceholder: 'e.g., %, units...',
  labelAttribute: 'Label Attribute (optional)',
  labelAttributeHint: 'Optional attribute to use as a dynamic label.',
  filters: 'Filters',
  filtersHint: 'Define filters to narrow down the data.',
  queryModeSimpleCount: 'Total Count (Simple Query)',
  queryModeAggregation: 'Aggregation Value',
  queryModeGroupedAggregation: 'Grouped Aggregation',
  cancel: 'Cancel',
  save: 'Save',
  formulaPlaceholder: 'e.g., {example}',
  gaugeValueAttributeHint: 'The numeric attribute to display on the gauge.',
  queryHint: 'Select a query to provide data for this gauge.',
  gaugeType: 'Gauge Type',
  scaleSettings: 'Scale Settings',
  minimum: 'Minimum',
  maximum: 'Maximum',
  reverseScale: 'Reverse Scale',
  showValueLabel: 'Show Value Label',
  colorRanges: 'Color Ranges (optional)',
  colorRangesHint: 'Define color zones for different value ranges.',
  rangeFrom: 'From',
  rangeTo: 'To',
  removeRange: 'Remove range',
  removeRangeNumbered: 'Remove range {number}',
  addRange: 'Add Range',
  gaugeTypeArc: 'Arc Gauge',
  gaugeTypeArcDescription: 'Semi-circular gauge with center label',
  gaugeTypeCircular: 'Circular Gauge',
  gaugeTypeCircularDescription: 'Full circle gauge with center label',
  gaugeTypeRadial: 'Radial Gauge',
  gaugeTypeRadialDescription: 'Classic speedometer style with pointer',
  gaugeTypeLinear: 'Linear Gauge',
  gaugeTypeLinearDescription: 'Vertical bar gauge with pointer',
};

interface GaugeTypeOption {
  value: GaugeType;
  label: string;
  description: string;
}

/**
 * Configuration dialog for Gauge widgets.
 * Allows selecting data source, gauge type, value attribute, and display options.
 */
@Component({
  selector: 'mm-gauge-config-dialog',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ButtonsModule,
    InputsModule,
    DropDownsModule,
    CkTypeSelectorInputComponent,
    EntitySelectInputComponent,
    FieldFilterEditorComponent,
    QuerySelectorComponent,
    SdTimeFilterToggleComponent,
    EntitySelectorScopePickerComponent,
    LoadingOverlayComponent,
    FormulaFieldComponent
  ],
  template: `
    <div class="config-container">

      <div class="config-form" [class.loading]="isLoadingInitial">
        <mm-loading-overlay [loading]="isLoadingInitial" />

        <!-- Data Source Type Selection -->
        <div class="form-field">
          <label>{{ texts().dataSource }}</label>
          <div class="mode-toggle">
            <button
              kendoButton
              [fillMode]="dataSourceType === 'runtimeEntity' ? 'solid' : 'outline'"
              [themeColor]="dataSourceType === 'runtimeEntity' ? 'primary' : 'base'"
              (click)="onDataSourceTypeChange('runtimeEntity')">
              {{ texts().runtimeEntity }}
            </button>
            <button
              kendoButton
              [fillMode]="dataSourceType === 'persistentQuery' ? 'solid' : 'outline'"
              [themeColor]="dataSourceType === 'persistentQuery' ? 'primary' : 'base'"
              (click)="onDataSourceTypeChange('persistentQuery')">
              {{ texts().query }}
            </button>
            <button
              kendoButton
              [fillMode]="dataSourceType === 'formula' ? 'solid' : 'outline'"
              [themeColor]="dataSourceType === 'formula' ? 'primary' : 'base'"
              (click)="onDataSourceTypeChange('formula')">
              {{ texts().formula }}
            </button>
          </div>
        </div>

        <!-- ============================================================ -->
        <!-- FORMULA (AB#7950) -->
        <!-- ============================================================ -->
        @if (dataSourceType === 'formula') {
          <mm-meshboard-formula-field
            [(formula)]="form.formula"
            [variables]="formulaVariables"
            [declaredNames]="declaredVariableNames"
            [numericOnly]="true"
            [clampHint]="true"
            [placeholder]="formulaPlaceholder()">
          </mm-meshboard-formula-field>
        }

        <!-- ============================================================ -->
        <!-- RUNTIME ENTITY DATA SOURCE -->
        <!-- ============================================================ -->
        @if (dataSourceType === 'runtimeEntity') {
          <!-- Runtime Entities Selection -->
          <div class="form-field">
            <label>{{ texts().runtimeEntities }}</label>
            <mm-ck-type-selector-input
              #ckTypeSelector
              [placeholder]="texts().selectRuntimeEntitiesPlaceholder"
              [minSearchLength]="2"
              [dialogTitle]="texts().selectRuntimeEntitiesTitle"
              [ngModel]="selectedCkType"
              (ckTypeSelected)="onCkTypeSelected($event)"
              (ckTypeCleared)="onCkTypeCleared()">
            </mm-ck-type-selector-input>
            <p class="field-hint">{{ texts().runtimeEntitiesHint }}</p>
          </div>

          <!-- Entity Selection -->
          <div class="form-field" [class.disabled]="!selectedCkType">
            <label>{{ texts().entity }}</label>
            @if (selectedCkType && entityDataSource) {
              <mm-entity-select-input
                #entitySelector
                [dataSource]="entityDataSource"
                [dialogDataSource]="entityDialogDataSource"
                [placeholder]="texts().searchEntityPlaceholder"
                [dialogTitle]="texts().selectEntityTitle"
                [messages]="entitySelectTexts.input()"
                [dialogMessages]="entitySelectTexts.dialog()"
                [minSearchLength]="1"
                [ngModel]="selectedEntity"
                (entitySelected)="onEntitySelected($event)"
                (entityCleared)="onEntityCleared()">
              </mm-entity-select-input>
            } @else {
              <kendo-textbox
                [disabled]="true"
                [placeholder]="texts().firstSelectRuntimeEntities">
              </kendo-textbox>
            }
          </div>

          <!-- Value Attribute (Runtime Entity) -->
          <div class="form-field" [class.disabled]="!selectedCkType">
            <label>{{ texts().valueAttribute }}</label>
            @if (selectedCkType && !isLoadingAttributes()) {
              <kendo-combobox
                [data]="filteredValueAttributes()"
                [textField]="'attributePath'"
                [valueField]="'attributePath'"
                [valuePrimitive]="true"
                [(ngModel)]="form.valueAttribute"
                [filterable]="true"
                (filterChange)="onValueAttributeFilter($event)"
                [placeholder]="texts().searchAttributePlaceholder">
                <ng-template kendoComboBoxItemTemplate let-dataItem>
                  <div class="attribute-item">
                    <span class="attribute-path">{{ dataItem.attributePath }}</span>
                    <span class="attribute-type">{{ dataItem.attributeValueType }}</span>
                  </div>
                </ng-template>
              </kendo-combobox>
            } @else if (isLoadingAttributes()) {
              <kendo-textbox [disabled]="true" [placeholder]="texts().loadingAttributes"></kendo-textbox>
            } @else {
              <kendo-textbox [disabled]="true" [placeholder]="texts().firstSelectRuntimeEntities"></kendo-textbox>
            }
            <p class="field-hint">{{ texts().gaugeValueAttributeHint }}</p>
          </div>
        }

        <!-- ============================================================ -->
        <!-- PERSISTENT QUERY DATA SOURCE -->
        <!-- ============================================================ -->
        @if (dataSourceType === 'persistentQuery') {
          <!-- Query Selection -->
          <div class="form-field">
            <label>{{ texts().query }} <span class="required">*</span></label>
            <mm-query-selector
              #querySelector
              [(ngModel)]="selectedPersistentQuery"
              (querySelected)="onQuerySelected($event)"
              [placeholder]="texts().selectQueryPlaceholder"
              [hint]="texts().queryHint">
            </mm-query-selector>
          </div>

          <!-- Stream-data: opt out of the MeshBoard time-filter binding -->
          <mm-sd-time-filter-toggle
            [family]="selectedQueryFamily"
            [(ignoreTimeFilter)]="ignoreTimeFilter">
          </mm-sd-time-filter-toggle>

          <mm-entity-selector-scope-picker
            [family]="selectedQueryFamily"
            [selectors]="availableEntitySelectors"
            [(entitySelectorId)]="entitySelectorId">
          </mm-entity-selector-scope-picker>

          <!-- Query Mode Selection -->
          <div class="form-field">
            <label>{{ texts().queryMode }}</label>
            <kendo-dropdownlist
              [data]="queryModeOptions()"
              textField="label"
              valueField="value"
              [valuePrimitive]="true"
              [(ngModel)]="queryMode"
              (valueChange)="onQueryModeChange($event)">
              <ng-template kendoDropDownListValueTemplate let-dataItem>{{ dataItem?.label }}</ng-template>
            </kendo-dropdownlist>
            <p class="field-hint">
              @switch (queryMode) {
                @case ('simpleCount') { {{ texts().simpleCountHint }} }
                @case ('aggregation') { {{ texts().aggregationHint }} }
                @case ('groupedAggregation') { {{ texts().groupedAggregationHint }} }
              }
            </p>
          </div>

          <!-- Aggregation: Value Field Selection -->
          @if (queryMode === 'aggregation' && selectedPersistentQuery) {
            <div class="form-field">
              <label>{{ texts().valueField }} <span class="required">*</span></label>
              @if (!isLoadingQueryColumns) {
                <kendo-combobox
                  [data]="queryColumns"
                  [textField]="'attributePath'"
                  [valueField]="'attributePath'"
                  [valuePrimitive]="true"
                  [(ngModel)]="form.queryValueField"
                  [placeholder]="texts().selectValueFieldPlaceholder">
                  <ng-template kendoComboBoxItemTemplate let-dataItem>
                    <div class="column-item">
                      <span class="column-path">{{ dataItem.attributePath }}</span>
                      <span class="column-type">{{ dataItem.attributeValueType }}</span>
                    </div>
                  </ng-template>
                </kendo-combobox>
              } @else {
                <kendo-textbox [disabled]="true" [placeholder]="texts().loadingColumns"></kendo-textbox>
              }
            </div>
          }

          <!-- Grouped Aggregation: Category and Value Field Selection -->
          @if (queryMode === 'groupedAggregation' && selectedPersistentQuery) {
            <div class="form-field">
              <label>{{ texts().categoryField }} <span class="required">*</span></label>
              @if (!isLoadingQueryColumns) {
                <kendo-combobox
                  [data]="queryColumns"
                  [textField]="'attributePath'"
                  [valueField]="'attributePath'"
                  [valuePrimitive]="true"
                  [(ngModel)]="form.queryCategoryField"
                  (valueChange)="onCategoryFieldChange($event)"
                  [placeholder]="texts().selectCategoryFieldPlaceholder">
                  <ng-template kendoComboBoxItemTemplate let-dataItem>
                    <div class="column-item">
                      <span class="column-path">{{ dataItem.attributePath }}</span>
                      <span class="column-type">{{ dataItem.attributeValueType }}</span>
                    </div>
                  </ng-template>
                </kendo-combobox>
              } @else {
                <kendo-textbox [disabled]="true" [placeholder]="texts().loadingColumns"></kendo-textbox>
              }
            </div>

            <div class="form-field" [class.disabled]="!form.queryCategoryField">
              <label>{{ texts().categoryValue }} <span class="required">*</span></label>
              @if (!isLoadingCategoryValues && form.queryCategoryField) {
                <kendo-combobox
                  [data]="categoryValues"
                  [textField]="'displayValue'"
                  [valueField]="'value'"
                  [valuePrimitive]="true"
                  [(ngModel)]="form.queryCategoryValue"
                  [placeholder]="texts().selectCategoryValuePlaceholder">
                </kendo-combobox>
              } @else if (isLoadingCategoryValues) {
                <kendo-textbox [disabled]="true" [placeholder]="texts().loadingValues"></kendo-textbox>
              } @else {
                <kendo-textbox [disabled]="true" [placeholder]="texts().firstSelectCategoryField"></kendo-textbox>
              }
            </div>

            <div class="form-field">
              <label>{{ texts().valueField }} <span class="required">*</span></label>
              @if (!isLoadingQueryColumns) {
                <kendo-combobox
                  [data]="queryColumns"
                  [textField]="'attributePath'"
                  [valueField]="'attributePath'"
                  [valuePrimitive]="true"
                  [(ngModel)]="form.queryValueField"
                  [placeholder]="texts().selectValueFieldPlaceholder">
                  <ng-template kendoComboBoxItemTemplate let-dataItem>
                    <div class="column-item">
                      <span class="column-path">{{ dataItem.attributePath }}</span>
                      <span class="column-type">{{ dataItem.attributeValueType }}</span>
                    </div>
                  </ng-template>
                </kendo-combobox>
              } @else {
                <kendo-textbox [disabled]="true" [placeholder]="texts().loadingColumns"></kendo-textbox>
              }
            </div>
          }
        }

        <!-- Gauge Type Selection -->
        <div class="form-field">
          <label>{{ texts().gaugeType }}</label>
          <kendo-dropdownlist
            [data]="gaugeTypeOptions()"
            textField="label"
            valueField="value"
            [valuePrimitive]="true"
            [(ngModel)]="form.gaugeType">
            <ng-template kendoDropDownListValueTemplate let-dataItem>{{ dataItem?.label }}</ng-template>
            <ng-template kendoDropDownListItemTemplate let-dataItem>
              <div class="gauge-type-item">
                <span class="gauge-type-label">{{ dataItem.label }}</span>
                <span class="gauge-type-desc">{{ dataItem.description }}</span>
              </div>
            </ng-template>
          </kendo-dropdownlist>
        </div>

        <!-- Scale Settings -->
        <div class="form-section">
          <h4>{{ texts().scaleSettings }}</h4>

          <div class="form-row">
            <div class="form-field flex-1">
              <label>{{ texts().minimum }}</label>
              <kendo-numerictextbox
                [(ngModel)]="form.min"
                [decimals]="2"
                [spinners]="false"
                placeholder="0">
              </kendo-numerictextbox>
            </div>
            <div class="form-field flex-1">
              <label>{{ texts().maximum }}</label>
              <kendo-numerictextbox
                [(ngModel)]="form.max"
                [decimals]="2"
                [spinners]="false"
                placeholder="100">
              </kendo-numerictextbox>
            </div>
          </div>

          <div class="form-field">
            <label>
              <input type="checkbox" kendoCheckBox [(ngModel)]="form.reverse">
              <span class="checkbox-label">{{ texts().reverseScale }}</span>
            </label>
          </div>
        </div>

        <!-- Display Options -->
        <div class="form-section">
          <h4>{{ texts().displayOptions }}</h4>

          <div class="form-row">
            <div class="form-field flex-1">
              <label>{{ texts().prefix }}</label>
              <kendo-textbox
                [(ngModel)]="form.prefix"
                [placeholder]="texts().prefixPlaceholder">
              </kendo-textbox>
            </div>
            <div class="form-field flex-1">
              <label>{{ texts().suffix }}</label>
              <kendo-textbox
                [(ngModel)]="form.suffix"
                [placeholder]="texts().suffixPlaceholder">
              </kendo-textbox>
            </div>
          </div>

          <div class="form-field">
            <label>
              <input type="checkbox" kendoCheckBox [(ngModel)]="form.showLabel">
              <span class="checkbox-label">{{ texts().showValueLabel }}</span>
            </label>
          </div>

          <!-- Label Attribute (only for runtime entity) -->
          @if (dataSourceType === 'runtimeEntity') {
            <div class="form-field" [class.disabled]="!selectedCkType">
              <label>{{ texts().labelAttribute }}</label>
              @if (selectedCkType && !isLoadingAttributes()) {
                <kendo-combobox
                  [data]="filteredLabelAttributes()"
                  [textField]="'attributePath'"
                  [valueField]="'attributePath'"
                  [valuePrimitive]="true"
                  [(ngModel)]="form.labelAttribute"
                  [filterable]="true"
                  (filterChange)="onLabelAttributeFilter($event)"
                  [placeholder]="texts().searchAttributePlaceholder">
                  <ng-template kendoComboBoxItemTemplate let-dataItem>
                    <div class="attribute-item">
                      <span class="attribute-path">{{ dataItem.attributePath }}</span>
                      <span class="attribute-type">{{ dataItem.attributeValueType }}</span>
                    </div>
                  </ng-template>
                </kendo-combobox>
              } @else if (isLoadingAttributes()) {
                <kendo-textbox [disabled]="true" [placeholder]="texts().loadingAttributes"></kendo-textbox>
              } @else {
                <kendo-textbox [disabled]="true" [placeholder]="texts().firstSelectRuntimeEntities"></kendo-textbox>
              }
              <p class="field-hint">{{ texts().labelAttributeHint }}</p>
            </div>
          }
        </div>

        <!-- Filters Section -->
        @if (dataSourceType !== 'formula' && (dataSourceType === 'runtimeEntity' ? selectedCkType?.rtCkTypeId : selectedPersistentQuery?.queryCkTypeId)) {
          <div class="form-section">
            <h4>{{ texts().filters }}</h4>
            <p class="section-hint">{{ texts().filtersHint }}</p>
            <mm-field-filter-editor
              [ckTypeId]="(dataSourceType === 'runtimeEntity' ? selectedCkType?.rtCkTypeId : selectedPersistentQuery?.queryCkTypeId) ?? undefined"
              [filters]="filters"
              [enableVariables]="filterVariables.length > 0"
              [availableVariables]="filterVariables"
              (filtersChange)="onFiltersChange($event)">
            </mm-field-filter-editor>
          </div>
        }

        <!-- Color Ranges -->
        <div class="form-section">
          <h4>{{ texts().colorRanges }}</h4>
          <p class="field-hint">{{ texts().colorRangesHint }}</p>

          @for (range of form.ranges; track $index) {
            <div class="range-row">
              <kendo-numerictextbox
                [(ngModel)]="range.from"
                [decimals]="0"
                [spinners]="false"
                [placeholder]="texts().rangeFrom"
                class="range-input">
              </kendo-numerictextbox>
              <span class="range-separator">-</span>
              <kendo-numerictextbox
                [(ngModel)]="range.to"
                [decimals]="0"
                [spinners]="false"
                [placeholder]="texts().rangeTo"
                class="range-input">
              </kendo-numerictextbox>
              <input
                type="color"
                [(ngModel)]="range.color"
                class="color-picker">
              <button kendoButton [fillMode]="'flat'" themeColor="error" [svgIcon]="deleteIcon"
                      [title]="texts().removeRange" [attr.aria-label]="removeRangeLabel($index)"
                      (click)="removeRange($index)"></button>
            </div>
          }

          <button kendoButton [fillMode]="'outline'" (click)="addRange()">
            {{ texts().addRange }}
          </button>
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
      padding: 16px;
      position: relative;
      flex: 1;
      overflow-y: auto;
    }

    .config-form.loading {
      pointer-events: none;
    }

    .form-field {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .form-field.disabled {
      opacity: 0.6;
    }

    .form-field.flex-1 {
      flex: 1;
    }

    .form-field label {
      font-weight: 600;
      font-size: 0.9rem;
      color: var(--kendo-color-on-app-surface, #212529);
    }

    .field-hint {
      margin: 0;
      font-size: 0.8rem;
      color: var(--kendo-color-subtle, #6c757d);
    }

    .form-section {
      padding: 16px;
      background: var(--kendo-color-surface-alt, #f8f9fa);
      border: 1px solid var(--kendo-color-border, #dee2e6);
      border-radius: 4px;
    }

    .form-section h4 {
      margin: 0 0 16px 0;
      font-size: 0.95rem;
      color: var(--kendo-color-primary, #0d6efd);
    }

    .section-hint {
      margin: 0 0 12px 0;
      font-size: 0.85rem;
      color: var(--kendo-color-subtle, #6c757d);
    }

    .form-row {
      display: flex;
      gap: 16px;
    }

    .checkbox-label {
      margin-left: 8px;
      font-weight: normal;
    }

    .gauge-type-item {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .gauge-type-label {
      font-weight: 500;
    }

    .gauge-type-desc {
      font-size: 0.75rem;
      color: var(--kendo-color-subtle, #6c757d);
    }

    .attribute-item {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      width: 100%;
    }

    .attribute-path {
      flex: 1;
    }

    .attribute-type {
      font-size: 0.75rem;
      color: var(--kendo-color-subtle, #6c757d);
      background: var(--kendo-color-surface-alt, #f8f9fa);
      padding: 2px 6px;
      border-radius: 3px;
    }

    .range-row {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 8px;
    }

    .range-input {
      width: 80px;
    }

    .range-separator {
      color: var(--kendo-color-subtle, #6c757d);
    }

    .color-picker {
      width: 40px;
      height: 32px;
      padding: 2px;
      border: 1px solid var(--kendo-color-border, #dee2e6);
      border-radius: 4px;
      cursor: pointer;
    }

    .mode-toggle {
      display: flex;
      gap: 8px;
    }

    .mode-toggle button {
      flex: 1;
    }

    .required {
      color: var(--kendo-color-error, #dc3545);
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
export class GaugeConfigDialogComponent implements OnInit {
  /** Texts of the entity search input and its dialog in the host language (follow a language switch). */
  readonly entitySelectTexts = injectEntitySelectTexts();
  protected readonly deleteIcon = MM_ACTION_ICONS.delete;

  private readonly getEntitiesByCkTypeGQL = inject(GetEntitiesByCkTypeDtoGQL);
  private readonly ckTypeSelectorService = inject(CkTypeSelectorService);
  private readonly attributeSelectorService = inject(AttributeSelectorService);
  private readonly getRuntimeQueryColumnsGQL = inject(GetRuntimeQueryColumnsDtoGQL);
  private readonly queryExecutor = inject(QueryExecutorService);

  /**
   * Row __typenames the dialog recognises when collecting distinct category
   * values from a query result for the grouped-aggregation category picker.
   */
  private static readonly INTROSPECTION_ROW_TYPES: ReadonlySet<string> = new Set([
    'RtSimpleQueryRow',
    'RtAggregationQueryRow',
    'RtGroupingAggregationQueryRow',
    'StreamDataQueryRow'
  ]);
  private readonly meshBoardStateService = inject(MeshBoardStateService);
  private readonly windowRef = inject(WindowRef);
  private readonly expressionEvaluator = inject(ExpressionEvaluatorService);

  /** Texts in the host's language (English without a host translation). */
  protected readonly texts: Signal<typeof DEFAULT_GAUGE_CONFIG_MESSAGES>;
  private readonly columnTexts: Signal<typeof DEFAULT_RUNTIME_ENTITY_DIALOG_COLUMNS_MESSAGES>;

  constructor() {
    // Assigned here, not as a field initialiser (Vitest class-field snapshot of relative imports).
    this.texts = injectMeshBoardTexts(GAUGE_CONFIG_I18N_AREA, DEFAULT_GAUGE_CONFIG_MESSAGES);
    this.columnTexts = injectMeshBoardTexts(RUNTIME_ENTITY_DIALOG_COLUMNS_I18N_AREA, DEFAULT_RUNTIME_ENTITY_DIALOG_COLUMNS_MESSAGES);
  }

  @ViewChild('ckTypeSelector') ckTypeSelectorInput?: CkTypeSelectorInputComponent;
  @ViewChild('entitySelector') entitySelectorInput?: EntitySelectInputComponent;
  @ViewChild('querySelector') querySelector?: QuerySelectorComponent;

  // Initial values for editing - Runtime Entity
  @Input() initialCkTypeId?: string;
  @Input() initialRtId?: string;
  @Input() initialGaugeType?: GaugeType;
  @Input() initialValueAttribute?: string;
  @Input() initialLabelAttribute?: string;
  @Input() initialMin?: number;
  @Input() initialMax?: number;
  @Input() initialRanges?: GaugeRange[];
  @Input() initialShowLabel?: boolean;
  @Input() initialPrefix?: string;
  @Input() initialSuffix?: string;
  @Input() initialReverse?: boolean;

  // Initial values for editing - Persistent Query
  @Input() initialDataSourceType?: GaugeDataSourceType;
  @Input() initialQueryRtId?: string;
  @Input() initialQueryName?: string;
  @Input() initialQueryFamily?: QueryFamily;
  @Input() initialIgnoreTimeFilter?: boolean;
  @Input() initialEntitySelectorId?: string;
  @Input() initialQueryMode?: KpiQueryMode;
  @Input() initialQueryValueField?: string;
  @Input() initialQueryCategoryField?: string;
  @Input() initialQueryCategoryValue?: string;

  // Initial values for filters
  @Input() initialFilters?: WidgetFilterConfig[];

  // Initial values for the formula (AB#7950)
  /** Id of the edited widget (excluded from the declared output names) */
  @Input() initialWidgetId?: string;
  @Input() initialFormula?: string;

  // Data source type selection
  dataSourceType: GaugeDataSourceType = 'runtimeEntity';

  // Runtime Entity state
  selectedCkType: CkTypeSelectorItem | null = null;
  selectedEntity: RuntimeEntityItem | null = null;
  entityDataSource?: RuntimeEntitySelectDataSource;
  entityDialogDataSource?: RuntimeEntityDialogDataSource;
  isLoadingInitial = false;

  // Persistent Query state
  selectedPersistentQuery: PersistentQueryItem | null = null;
  /** Stream-data opt-out: when true the MeshBoard time filter is not bound to the query. */
  ignoreTimeFilter = false;
  entitySelectorId?: string;
  queryColumns: QueryColumnItem[] = [];
  categoryValues: CategoryValueItem[] = [];
  queryMode: KpiQueryMode = 'simpleCount';

  /** Family of the currently selected query; drives the time-filter toggle's visibility. */
  get selectedQueryFamily(): QueryFamily | null {
    return queryFamily(this.selectedPersistentQuery?.ckTypeId) ?? this.initialQueryFamily ?? null;
  }

  /** Entity selectors available on the current MeshBoard (for the scope picker). */
  get availableEntitySelectors(): EntitySelectorConfig[] {
    return this.meshBoardStateService.getEntitySelectors();
  }
  isLoadingQueryColumns = false;
  isLoadingCategoryValues = false;

  // Attribute selection
  readonly isLoadingAttributes = signal(false);
  readonly availableAttributes = signal<AttributeItem[]>([]);
  readonly filteredValueAttributes = signal<AttributeItem[]>([]);
  readonly filteredLabelAttributes = signal<AttributeItem[]>([]);

  // Filter state
  filters: FieldFilterItem[] = [];
  filterVariables: FilterVariable[] = [];

  form: {
    gaugeType: GaugeType;
    valueAttribute: string;
    labelAttribute: string;
    min: number | null;
    max: number | null;
    ranges: GaugeRange[];
    showLabel: boolean;
    prefix: string;
    suffix: string;
    reverse: boolean;
    // Query-specific form fields
    queryValueField: string;
    queryCategoryField: string;
    queryCategoryValue: string;
    // Formula (AB#7950)
    formula: string;
  } = {
    gaugeType: 'arc',
    valueAttribute: '',
    labelAttribute: '',
    min: 0,
    max: 100,
    ranges: [],
    showLabel: true,
    prefix: '',
    suffix: '',
    reverse: false,
    queryValueField: '',
    queryCategoryField: '',
    queryCategoryValue: '',
    formula: ''
  };

  /**
   * Variables a formula can reference: MeshBoard variables plus the KPIs' published outputs.
   * Read live, so outputs published while the dialog is open become available immediately.
   */
  get formulaVariables(): MeshBoardVariable[] {
    return this.meshBoardStateService.getVariables();
  }

  /** Names that exist by configuration but carry no value yet (declared KPI outputs, selector variables) */
  get declaredVariableNames(): string[] {
    return declaredFormulaVariableNames(
      this.meshBoardStateService.widgets(),
      this.meshBoardStateService.getEntitySelectors(),
      this.initialWidgetId);
  }

  private formulaValidationCache?: { formula: string; names: string; result: FormulaValidationResult };

  /** Validation of the current formula — the same rule the shared formula field shows */
  get formulaValidation(): FormulaValidationResult {
    const formula = this.form.formula;
    const variables = this.formulaVariables;
    const declaredNames = this.declaredVariableNames;
    const names = JSON.stringify([variables.map(v => v.name), declaredNames]);
    if (this.formulaValidationCache?.formula !== formula || this.formulaValidationCache.names !== names) {
      this.formulaValidationCache = {
        formula,
        names,
        result: validateFormulaField(formula, variables, declaredNames, this.expressionEvaluator)
      };
    }
    return this.formulaValidationCache.result;
  }

  /** Formula example shown in the placeholder (formula syntax, not translated). */
  private readonly formulaExample = 'max(0, min(100, (1 - ${import} / ${consumption}) * 100))';

  protected formulaPlaceholder(): string {
    return formatMeshBoardMessage(this.texts().formulaPlaceholder, { example: this.formulaExample });
  }

  protected removeRangeLabel(index: number): string {
    return formatMeshBoardMessage(this.texts().removeRangeNumbered, { number: index + 1 });
  }

  readonly gaugeTypeOptions = computed<GaugeTypeOption[]>(() => {
    const t = this.texts();
    return [
      { value: 'arc', label: t.gaugeTypeArc, description: t.gaugeTypeArcDescription },
      { value: 'circular', label: t.gaugeTypeCircular, description: t.gaugeTypeCircularDescription },
      { value: 'radial', label: t.gaugeTypeRadial, description: t.gaugeTypeRadialDescription },
      { value: 'linear', label: t.gaugeTypeLinear, description: t.gaugeTypeLinearDescription }
    ];
  });

  readonly queryModeOptions = computed(() => [
    { value: 'simpleCount' as KpiQueryMode, label: this.texts().queryModeSimpleCount },
    { value: 'aggregation' as KpiQueryMode, label: this.texts().queryModeAggregation },
    { value: 'groupedAggregation' as KpiQueryMode, label: this.texts().queryModeGroupedAggregation }
  ]);

  get isValid(): boolean {
    if (this.dataSourceType === 'formula') {
      return this.formulaValidation.valid;
    }
    if (this.dataSourceType === 'persistentQuery') {
      if (!this.selectedPersistentQuery) return false;
      if (this.queryMode === 'simpleCount') return true;
      if (this.queryMode === 'aggregation') return this.form.queryValueField !== '';
      if (this.queryMode === 'groupedAggregation') {
        return this.form.queryCategoryField !== '' &&
               this.form.queryCategoryValue !== '' &&
               this.form.queryValueField !== '';
      }
      return false;
    }
    // Runtime entity validation
    return (
      this.selectedCkType !== null &&
      this.selectedEntity !== null &&
      (this.form.valueAttribute?.trim() ?? '') !== ''
    );
  }

  async ngOnInit(): Promise<void> {
    // Initialize filter variables from MeshBoard state
    this.filterVariables = this.meshBoardStateService.getVariables().map(v => ({
      name: v.name,
      label: v.label || v.name,
      type: v.type
    }));

    // Initialize form with initial values
    this.form.gaugeType = this.initialGaugeType || 'arc';
    this.form.valueAttribute = this.initialValueAttribute || '';
    this.form.labelAttribute = this.initialLabelAttribute || '';
    this.form.min = this.initialMin ?? 0;
    this.form.max = this.initialMax ?? 100;
    this.form.ranges = this.initialRanges ? [...this.initialRanges] : [];
    this.form.showLabel = this.initialShowLabel !== false;
    this.form.prefix = this.initialPrefix || '';
    this.form.suffix = this.initialSuffix || '';
    this.form.reverse = this.initialReverse ?? false;
    this.form.queryValueField = this.initialQueryValueField || '';
    this.form.queryCategoryField = this.initialQueryCategoryField || '';
    this.form.queryCategoryValue = this.initialQueryCategoryValue || '';
    this.form.formula = this.initialFormula || '';

    // Initialize filters
    if (this.initialFilters && this.initialFilters.length > 0) {
      this.filters = this.initialFilters.map((f, index) => ({
        id: index + 1,
        attributePath: f.attributePath,
        operator: f.operator as FieldFilterOperatorsDto,
        comparisonValue: f.comparisonValue
      }));
    }

    // Determine data source type
    this.dataSourceType = this.initialDataSourceType || 'runtimeEntity';
    this.queryMode = this.initialQueryMode || 'simpleCount';
    this.ignoreTimeFilter = this.initialIgnoreTimeFilter ?? false;
    this.entitySelectorId = this.initialEntitySelectorId;

    if (this.dataSourceType === 'persistentQuery' && this.initialQueryRtId) {
      this.isLoadingInitial = true;
      setTimeout(async () => {
        if (this.querySelector) {
          const query = await this.querySelector.selectByRtId(this.initialQueryRtId!);
          if (query) {
            this.selectedPersistentQuery = query;
            await this.loadQueryColumnsAndValues(query.rtId);
          }
        }
        this.isLoadingInitial = false;
      }, 100);
    } else if (this.initialCkTypeId) {
      await this.loadInitialValues();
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
        this.onCkTypeSelected(ckType);

        if (this.initialRtId && this.entityDataSource) {
          await this.loadInitialEntity();
        }
      }
    } catch (error) {
      console.error('Error loading initial values:', error);
    } finally {
      this.isLoadingInitial = false;
    }
  }

  private async loadInitialEntity(): Promise<void> {
    if (!this.initialRtId || !this.initialCkTypeId) return;

    try {
      const result = await firstValueFrom(
        this.getEntitiesByCkTypeGQL.fetch({
          variables: {
            ckTypeId: this.initialCkTypeId,
            rtId: this.initialRtId,
            // Only rt* fields are read (SECRET-safe, AB#5542).
            attributeNames: []
          }
        })
      );

      const items = result.data?.runtime?.runtimeEntities?.items ?? [];
      const entity = items
        .filter((item): item is NonNullable<typeof item> => item !== null)
        .find(item => item.rtId === this.initialRtId);

      if (entity) {
        this.selectedEntity = {
          rtId: entity.rtId,
          ckTypeId: entity.ckTypeId,
          rtWellKnownName: entity.rtWellKnownName ?? undefined,
          rtDisplayName: entity.rtDisplayName,
          rtDisplayDescription: entity.rtDisplayDescription ?? undefined,
          displayName: entity.rtDisplayName
        };
      }
    } catch (error) {
      console.error('Error loading initial entity:', error);
    }
  }

  onCkTypeSelected(ckType: CkTypeSelectorItem): void {
    this.selectedCkType = ckType;
    this.selectedEntity = null;

    this.entityDataSource = new RuntimeEntitySelectDataSource(
      this.getEntitiesByCkTypeGQL,
      ckType.fullName
    );
    this.entityDialogDataSource = new RuntimeEntityDialogDataSource(
      this.getEntitiesByCkTypeGQL,
      ckType.rtCkTypeId,
      () => this.columnTexts()
    );

    // Load available attributes for this CK type (fullName is required for the GraphQL query)
    this.loadAvailableAttributes(ckType.fullName);
  }

  onCkTypeCleared(): void {
    this.selectedCkType = null;
    this.selectedEntity = null;
    this.entityDataSource = undefined;
    this.entityDialogDataSource = undefined;
    this.availableAttributes.set([]);
    this.filteredValueAttributes.set([]);
    this.filteredLabelAttributes.set([]);
    this.filters = [];
  }

  private loadAvailableAttributes(ckTypeId: string): void {
    this.isLoadingAttributes.set(true);
    this.attributeSelectorService.getAvailableAttributes(ckTypeId).subscribe({
      next: (result) => {
        this.availableAttributes.set(result.items);
        this.filteredValueAttributes.set(result.items);
        this.filteredLabelAttributes.set(result.items);
        this.isLoadingAttributes.set(false);
      },
      error: (err) => {
        console.error('Error loading attributes:', err);
        this.availableAttributes.set([]);
        this.filteredValueAttributes.set([]);
        this.filteredLabelAttributes.set([]);
        this.isLoadingAttributes.set(false);
      }
    });
  }

  onValueAttributeFilter(filter: string): void {
    const filterLower = filter.toLowerCase();
    const filtered = this.availableAttributes().filter(attr =>
      attr.attributePath.toLowerCase().includes(filterLower)
    );
    this.filteredValueAttributes.set(filtered);
  }

  onLabelAttributeFilter(filter: string): void {
    const filterLower = filter.toLowerCase();
    const filtered = this.availableAttributes().filter(attr =>
      attr.attributePath.toLowerCase().includes(filterLower)
    );
    this.filteredLabelAttributes.set(filtered);
  }

  onEntitySelected(entity: RuntimeEntityItem): void {
    this.selectedEntity = entity;
  }

  onEntityCleared(): void {
    this.selectedEntity = null;
  }

  addRange(): void {
    const lastRange = this.form.ranges[this.form.ranges.length - 1];
    const newFrom = lastRange ? lastRange.to : 0;
    const newTo = Math.min(newFrom + 25, this.form.max ?? 100);

    this.form.ranges.push({
      from: newFrom,
      to: newTo,
      color: '#4caf50'
    });
  }

  removeRange(index: number): void {
    this.form.ranges.splice(index, 1);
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

    if (this.dataSourceType === 'formula') {
      this.windowRef.close({
        dataSourceType: 'formula',
        ckTypeId: '',
        rtId: undefined,
        valueAttribute: '',
        formula: this.form.formula.trim(),
        ...this.gaugeOptionsResult(),
        filters: undefined
      });
    } else if (this.dataSourceType === 'persistentQuery' && this.selectedPersistentQuery) {
      const family = queryFamily(this.selectedPersistentQuery.ckTypeId) ?? this.initialQueryFamily ?? undefined;
      this.windowRef.close({
        dataSourceType: 'persistentQuery',
        ckTypeId: '',
        rtId: undefined,
        valueAttribute: '',
        queryRtId: this.selectedPersistentQuery.rtId,
        queryName: this.selectedPersistentQuery.name,
        queryFamily: family,
        ignoreTimeFilter: this.ignoreTimeFilter,
        entitySelectorId: this.entitySelectorId,
        queryMode: this.queryMode,
        queryValueField: this.form.queryValueField || undefined,
        queryCategoryField: this.form.queryCategoryField || undefined,
        queryCategoryValue: this.form.queryCategoryValue || undefined,
        gaugeType: this.form.gaugeType,
        min: this.form.min ?? undefined,
        max: this.form.max ?? undefined,
        ranges: this.form.ranges.length > 0 ? this.form.ranges : undefined,
        showLabel: this.form.showLabel,
        prefix: this.form.prefix || undefined,
        suffix: this.form.suffix || undefined,
        reverse: this.form.reverse || undefined,
        filters: filtersDto
      });
    } else if (this.selectedCkType && this.selectedEntity) {
      this.windowRef.close({
        dataSourceType: 'runtimeEntity',
        ckTypeId: this.selectedCkType.rtCkTypeId,
        rtId: this.selectedEntity.rtId,
        gaugeType: this.form.gaugeType,
        valueAttribute: this.form.valueAttribute,
        labelAttribute: this.form.labelAttribute || undefined,
        min: this.form.min ?? undefined,
        max: this.form.max ?? undefined,
        ranges: this.form.ranges.length > 0 ? this.form.ranges : undefined,
        showLabel: this.form.showLabel,
        prefix: this.form.prefix || undefined,
        suffix: this.form.suffix || undefined,
        reverse: this.form.reverse || undefined,
        filters: filtersDto
      });
    }
  }

  /** Gauge options shared by every data source */
  private gaugeOptionsResult(): Pick<GaugeConfigResult, 'gaugeType' | 'min' | 'max' | 'ranges' | 'showLabel' | 'prefix' | 'suffix' | 'reverse'> {
    return {
      gaugeType: this.form.gaugeType,
      min: this.form.min ?? undefined,
      max: this.form.max ?? undefined,
      ranges: this.form.ranges.length > 0 ? this.form.ranges : undefined,
      showLabel: this.form.showLabel,
      prefix: this.form.prefix || undefined,
      suffix: this.form.suffix || undefined,
      reverse: this.form.reverse || undefined
    };
  }

  onCancel(): void {
    this.windowRef.close();
  }

  // ============================================================================
  // Data Source Type Selection
  // ============================================================================

  onDataSourceTypeChange(type: GaugeDataSourceType): void {
    this.dataSourceType = type;
  }

  // ============================================================================
  // Persistent Query Methods
  // ============================================================================

  async onQuerySelected(query: PersistentQueryItem | null): Promise<void> {
    this.selectedPersistentQuery = query;
    this.queryColumns = [];
    this.categoryValues = [];
    this.filters = [];
    this.form.queryValueField = '';
    this.form.queryCategoryField = '';
    this.form.queryCategoryValue = '';

    if (query) {
      // Load query columns for field mapping
      await this.loadQueryColumnsAndValues(query.rtId);
    }
  }

  async onQueryModeChange(mode: KpiQueryMode): Promise<void> {
    this.queryMode = mode;
    this.form.queryValueField = '';
    this.form.queryCategoryField = '';
    this.form.queryCategoryValue = '';
    this.categoryValues = [];

    // Query columns should already be loaded, but reload if needed for category values
    if (this.selectedPersistentQuery && mode === 'groupedAggregation' && this.queryColumns.length === 0) {
      await this.loadQueryColumnsAndValues(this.selectedPersistentQuery.rtId);
    }
  }

  private async loadQueryColumnsAndValues(queryRtId: string): Promise<void> {
    this.isLoadingQueryColumns = true;
    // queryFamily may be undefined when the selected query metadata is missing —
    // fetchColumnsForFamily resolves it via the executor's one-time lookup.
    const family = queryFamily(this.selectedPersistentQuery?.ckTypeId) ?? this.initialQueryFamily;

    try {
      this.queryColumns = await this.fetchColumnsForFamily(family, queryRtId);

      if (this.queryColumns.length > 0 && this.queryMode === 'groupedAggregation' && this.form.queryCategoryField) {
        await this.loadCategoryValuesForField(queryRtId, this.form.queryCategoryField);
      }
    } catch (error) {
      console.error('Error loading query columns:', error);
      this.queryColumns = [];
    } finally {
      this.isLoadingQueryColumns = false;
    }
  }

  /**
   * Runtime queries use the metadata-only resolver (no aggregation executed);
   * stream-data queries fall back to executing the query with `first: 1`.
   * When `family` is unknown (legacy configs), the executor resolves it once
   * by rtId lookup.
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
      rtId, columnProbeWindow(this.meshBoardStateService.resolveStreamDataTimeArgs()));
    return columns.map(c => ({
      attributePath: c.attributePath,
      attributeValueType: c.attributeValueType ?? '',
      aggregationType: c.aggregationType ?? null
    }));
  }

  async onCategoryFieldChange(categoryField: string): Promise<void> {
    this.form.queryCategoryField = categoryField;
    this.form.queryCategoryValue = '';
    this.categoryValues = [];

    if (this.selectedPersistentQuery && categoryField) {
      await this.loadCategoryValuesForField(this.selectedPersistentQuery.rtId, categoryField);
    }
  }

  private async loadCategoryValuesForField(queryRtId: string, categoryField: string): Promise<void> {
    this.isLoadingCategoryValues = true;
    // family may be undefined — the executor falls back to a lookup.
    const family = queryFamily(this.selectedPersistentQuery?.ckTypeId) ?? this.initialQueryFamily;

    try {
      // A grouped Integral query needs from/to like its column list (AB#7975).
      const result = await this.queryExecutor.executeWithProbeWindow(
        family, queryRtId, { first: 100 }, columnProbeWindow(this.meshBoardStateService.resolveStreamDataTimeArgs()));

      const values = new Set<string>();
      for (const row of result.rows) {
        if (!GaugeConfigDialogComponent.INTROSPECTION_ROW_TYPES.has(row.__typename ?? '')) continue;
        for (const cell of row.cells) {
          if (matchesAttributePath(cell.attributePath, categoryField) && cell.value !== null && cell.value !== undefined) {
            values.add(String(cell.value));
          }
        }
      }

      this.categoryValues = Array.from(values).map(v => ({
        value: v,
        displayValue: v
      }));
    } catch (error) {
      console.error('Error loading category values:', error);
      this.categoryValues = [];
    } finally {
      this.isLoadingCategoryValues = false;
    }
  }

  // ============================================================================
  // Filter Methods
  // ============================================================================

  onFiltersChange(updatedFilters: FieldFilterItem[]): void {
    this.filters = updatedFilters;
  }
}
