import { Component, Input, OnInit, inject, ViewChild, signal, computed, Signal, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { WindowRef } from '@progress/kendo-angular-dialog';
import { ButtonsModule } from '@progress/kendo-angular-buttons';
import { InputsModule } from '@progress/kendo-angular-inputs';
import { DropDownsModule } from '@progress/kendo-angular-dropdowns';
import { CkTypeSelectorInputComponent, FieldFilterEditorComponent, FieldFilterItem, FilterVariable } from '@meshmakers/octo-ui';
import { CkTypeSelectorItem, CkTypeSelectorService, FieldFilterOperatorsDto, AttributeSelectorService, AttributeItem, FieldFilterDto } from '@meshmakers/octo-services';
import {
  EntitySelectInputComponent
} from '@meshmakers/shared-ui';
import { LoadingOverlayComponent } from '../../components/loading-overlay/loading-overlay.component';
import { GetEntitiesByCkTypeDtoGQL } from '../../graphQL/getEntitiesByCkType';
import { QueryExecutorService } from '../../services/query-executor.service';
import { GetRuntimeQueryColumnsDtoGQL } from '../../graphQL/getRuntimeQueryColumns';
import { firstValueFrom } from 'rxjs';
import { AnyWidgetConfig, KpiQueryMode, KpiWidgetConfig, WidgetFilterConfig, EntitySelectorConfig, MeshBoardVariable, MeshBoardTimeShift } from '../../models/meshboard.models';
import { WidgetConfigResult } from '../../services/widget-registry.service';
import { MeshBoardStateService } from '../../services/meshboard-state.service';
import { MeshBoardVariableService } from '../../services/meshboard-variable.service';
import { ExpressionEvaluatorService } from '@meshmakers/octo-process-diagrams';
import { declaredFormulaVariableNames, findVariableCycles, FormulaValidationResult, validateFormulaField } from '../../utils/meshboard-formula';
import { FormulaFieldComponent } from '../../components/formula-field/formula-field.component';
import { RuntimeEntityItem, PersistentQueryItem, QueryColumnItem, CategoryValueItem, RuntimeEntitySelectDataSource, RuntimeEntityDialogDataSource, DEFAULT_RUNTIME_ENTITY_DIALOG_COLUMNS_MESSAGES, RUNTIME_ENTITY_DIALOG_COLUMNS_I18N_AREA } from '../../utils/runtime-entity-data-sources';
import { QueryFamily, queryFamily } from '../../utils/query-family';
import { QuerySelectorComponent } from '../../components/query-selector/query-selector.component';
import { SdTimeFilterToggleComponent } from '../../components/sd-time-filter-toggle/sd-time-filter-toggle.component';
import { SdTimeShiftEditorComponent } from '../../components/sd-time-shift-editor/sd-time-shift-editor.component';
import { normalizeTimeShift } from '../../utils/time-shift';
import { EntitySelectorScopePickerComponent } from '../../components/entity-selector-scope-picker/entity-selector-scope-picker.component';
import { matchesAttributePath } from '../../utils/widget-data-utils';
import { KPI_MAX_DECIMAL_PLACES, normalizeKpiDecimalPlaces } from '../../utils/kpi-decimal-places';
import { columnProbeWindow } from '../../utils/column-probe-window';
import { MeshBoardTextPart, injectMeshBoardTexts, meshBoardTextParts } from '../../texts/meshboard-texts';
import { formatMeshBoardMessage } from '../../utils/meshboard-messages';
import { injectEntitySelectTexts } from '../../texts/entity-select-texts';

/**
 * Data source type for KPI. `'formula'` computes the value from a formula over
 * MeshBoard variables (stored as static data source with `valueMode: 'formula'`).
 */
export type KpiDataSourceType = 'runtimeEntity' | 'persistentQuery' | 'static' | 'formula';

/**
 * Configuration result from the KPI dialog
 */
export interface KpiConfigResult extends WidgetConfigResult {
  dataSourceType: KpiDataSourceType;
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
  timeShift?: MeshBoardTimeShift;
  /** Change to the current period under the shifted value (AB#9245); set only with a time shift. */
  showChange?: true;
  /** With showChange: an increase is bad (AB#9245); set only when bad. */
  increaseIsGood?: false;
  /** Asset-scope binding: id of the entity selector whose selection scopes the stream-data query. */
  entitySelectorId?: string;
  queryMode?: KpiQueryMode;
  queryValueField?: string;
  queryCategoryField?: string;
  queryCategoryValue?: string;
  // Static fields
  staticValue?: string;
  // Formula fields
  formula?: string;
  /** Publishes the displayed raw value as runtime MeshBoard variable (all modes) */
  outputVariableName?: string;
  // Display options
  prefix?: string;
  suffix?: string;
  trend?: 'up' | 'down' | 'neutral';
  comparisonText?: string;
  decimalPlaces?: number;
  // Filters
  filters?: FieldFilterDto[];
}

/** Translation area of the KPI configuration dialog: keys `MM.OCTO_MESHBOARD.KPI_CONFIG.<member>`. */
export const KPI_CONFIG_I18N_AREA = 'KPI_CONFIG';
/** English defaults of the KPI configuration dialog texts (mirrored in i18n/en.json). */
export const DEFAULT_KPI_CONFIG_MESSAGES = {
  dataSource: 'Data Source',
  runtimeEntity: 'Runtime Entity',
  query: 'Query',
  static: 'Static',
  formula: 'Formula',
  runtimeEntities: 'Runtime Entities',
  selectRuntimeEntitiesPlaceholder: 'Select Runtime Entities...',
  selectRuntimeEntitiesTitle: 'Select Runtime Entities',
  runtimeEntitiesHint: 'Select the type of Runtime Entities for the data source.',
  mode: 'Mode',
  countEntities: 'Count Entities',
  singleEntityValue: 'Single Entity Value',
  countModeHint: 'Display the count of all entities of the selected type.',
  singleModeHint: 'Display a specific attribute value from a single entity.',
  entity: 'Entity',
  searchEntityPlaceholder: 'Search for an entity...',
  selectEntityTitle: 'Select Entity',
  firstSelectRuntimeEntities: 'First select Runtime Entities...',
  valueAttribute: 'Value Attribute',
  searchAttributePlaceholder: 'Search or select an attribute...',
  loadingAttributes: 'Loading attributes...',
  valueAttributeHint: 'The attribute path to display as the KPI value.',
  labelAttribute: 'Label Attribute (optional)',
  labelAttributeHint: 'Optional attribute to use as a dynamic label.',
  selectQueryPlaceholder: 'Select a Query...',
  queryHint: 'Select a query to provide data for this KPI.',
  queryMode: 'Query Mode',
  simpleCountHint: 'Shows the total count of query results.',
  aggregationHint: 'Shows the aggregated value from the query.',
  groupedAggregationHint: 'Shows the value for a specific category.',
  valueField: 'Value Field',
  selectValueFieldPlaceholder: 'Select value field...',
  loadingColumns: 'Loading columns...',
  aggregatedValueFieldHint: 'The column containing the aggregated value.',
  categoryField: 'Category Field',
  selectCategoryFieldPlaceholder: 'Select category field...',
  categoryFieldHint: 'The grouping column (e.g., legalEntityType).',
  categoryValue: 'Category Value',
  selectCategoryValuePlaceholder: 'Select category value...',
  loadingValues: 'Loading values...',
  firstSelectCategoryField: 'First select a category field...',
  categoryValueHint: 'The specific category to display (e.g., LegalPerson).',
  numericValueFieldHint: 'The column containing the numeric value.',
  value: 'Value',
  staticValuePlaceholder: 'e.g., Fixed text or a variable reference',
  staticValueHint: 'Enter a static value or reference a MeshBoard variable using {syntax} syntax.',
  outputVariable: 'Output Variable',
  outputVariablePlaceholder: 'e.g., consumption',
  outputVariableHint: 'Optional. Publishes the displayed raw value as MeshBoard variable for formulas, texts and filters of other widgets.',
  displayOptions: 'Display Options',
  prefix: 'Prefix',
  prefixPlaceholder: 'e.g., $, EUR...',
  suffix: 'Suffix',
  suffixPlaceholder: 'e.g., %, units...',
  trend: 'Trend',
  trendNone: 'None',
  trendUp: 'Up (positive)',
  trendDown: 'Down (negative)',
  trendNeutral: 'Neutral',
  comparisonText: 'Comparison Text',
  comparisonTextPlaceholder: 'e.g. +3,1% vs. last week',
  comparisonTextHint: 'Displayed below the value in the trend color. Supports {syntax}',
  decimalPlaces: 'Decimal Places',
  automatic: 'Automatic',
  decimalPlacesHint: 'Fixed number of decimal places for numeric values (0-3). Leave empty for automatic (two for a fractional value, none for a whole number).',
  filters: 'Filters',
  filtersHint: 'Define filters to narrow down the data.',
  queryModeSimpleCount: 'Total Count (Simple Query)',
  queryModeAggregation: 'Aggregation Value',
  queryModeGroupedAggregation: 'Grouped Aggregation',
  invalidVariableName: 'Use letters, digits and underscores only; the name must not start with a digit.',
  variableExists: 'A MeshBoard variable named "{name}" already exists.',
  variablePublishedByWidget: 'Widget "{title}" already publishes "{name}".',
  circularReference: 'Circular reference: the formula depends on this widget\'s own output.',
  cancel: 'Cancel',
  save: 'Save',
};

interface TrendOption {
  value: 'up' | 'down' | 'neutral' | undefined;
  label: string;
}

/**
 * Configuration dialog for KPI widgets.
 * Allows selecting data source, value attribute, and display options.
 */
@Component({
  selector: 'mm-kpi-config-dialog',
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
    SdTimeShiftEditorComponent,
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
              [fillMode]="dataSourceType === 'static' ? 'solid' : 'outline'"
              [themeColor]="dataSourceType === 'static' ? 'primary' : 'base'"
              (click)="onDataSourceTypeChange('static')">
              {{ texts().static }}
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

          <!-- Mode Selection (Count vs Single Entity) -->
          <div class="form-field">
            <label>{{ texts().mode }}</label>
            <div class="mode-toggle">
              <button
                kendoButton
                [fillMode]="isCountMode ? 'solid' : 'outline'"
                [themeColor]="isCountMode ? 'primary' : 'base'"
                (click)="setCountMode(true)">
                {{ texts().countEntities }}
              </button>
              <button
                kendoButton
                [fillMode]="!isCountMode ? 'solid' : 'outline'"
                [themeColor]="!isCountMode ? 'primary' : 'base'"
                (click)="setCountMode(false)">
                {{ texts().singleEntityValue }}
              </button>
            </div>
            <p class="field-hint">
              {{ isCountMode ? texts().countModeHint : texts().singleModeHint }}
            </p>
          </div>

          <!-- Entity Selection (only for single entity mode) -->
          @if (!isCountMode) {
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

            <!-- Value Attribute -->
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
              <p class="field-hint">{{ texts().valueAttributeHint }}</p>
            </div>

            <!-- Label Attribute -->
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

          <mm-sd-time-shift-editor
            [family]="selectedQueryFamily"
            [ignoreTimeFilter]="ignoreTimeFilter"
            [(timeShift)]="timeShift"
            [offerShowChange]="true"
            [(showChange)]="showChange"
            [(increaseIsGood)]="increaseIsGood">
          </mm-sd-time-shift-editor>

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
              <p class="field-hint">{{ texts().aggregatedValueFieldHint }}</p>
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
              <p class="field-hint">{{ texts().categoryFieldHint }}</p>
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
              <p class="field-hint">{{ texts().categoryValueHint }}</p>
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
              <p class="field-hint">{{ texts().numericValueFieldHint }}</p>
            </div>
          }
        }

        <!-- ============================================================ -->
        <!-- STATIC DATA SOURCE -->
        <!-- ============================================================ -->
        @if (dataSourceType === 'static') {
          <div class="form-field">
            <label>{{ texts().value }} <span class="required">*</span></label>
            <kendo-textbox
              [(ngModel)]="form.staticValue"
              [placeholder]="texts().staticValuePlaceholder">
            </kendo-textbox>
            <p class="field-hint">
              @for (part of staticValueHintParts(); track $index) {
                @if (part.slot === 'syntax') {
                  <code>{{variableSyntaxHint}}</code>
                } @else {
                  <ng-container>{{ part.text }}</ng-container>
                }
              }
            </p>
          </div>
        }

        <!-- ============================================================ -->
        <!-- FORMULA -->
        <!-- ============================================================ -->
        @if (dataSourceType === 'formula') {
          <mm-meshboard-formula-field
            [(formula)]="form.formula"
            [variables]="formulaVariables"
            [declaredNames]="declaredVariableNames">
          </mm-meshboard-formula-field>
        }

        <!-- Output Variable -->
        <div class="form-field">
          <label>{{ texts().outputVariable }}</label>
          <kendo-textbox [(ngModel)]="form.outputVariableName" [placeholder]="texts().outputVariablePlaceholder"></kendo-textbox>
          @if (outputVariableError) {
            <p class="field-error">{{ outputVariableError }}</p>
          } @else {
            <p class="field-hint">{{ texts().outputVariableHint }}</p>
          }
          @if (cycleError) {
            <p class="field-error">{{ cycleError }}</p>
          }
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
            <label>{{ texts().trend }}</label>
            <kendo-dropdownlist
              [data]="trendOptions()"
              textField="label"
              valueField="value"
              [valuePrimitive]="true"
              [(ngModel)]="form.trend">
              <ng-template kendoDropDownListValueTemplate let-dataItem>{{ dataItem?.label }}</ng-template>
            </kendo-dropdownlist>
          </div>
          <div class="form-field">
            <label>{{ texts().comparisonText }}</label>
            <kendo-textbox [(ngModel)]="form.comparisonText" [placeholder]="texts().comparisonTextPlaceholder"></kendo-textbox>
            <p class="section-hint">{{ comparisonTextHint() }}</p>
          </div>
          <div class="form-field">
            <label>{{ texts().decimalPlaces }}</label>
            <kendo-numerictextbox
              [(ngModel)]="form.decimalPlaces"
              [min]="0"
              [max]="maxDecimalPlaces"
              [step]="1"
              [decimals]="0"
              format="n0"
              [placeholder]="texts().automatic">
            </kendo-numerictextbox>
            <p class="section-hint">{{ texts().decimalPlacesHint }}</p>
          </div>
        </div>

        <!-- Filters Section -->
        @if (dataSourceType === 'runtimeEntity' ? selectedCkType?.rtCkTypeId : selectedPersistentQuery?.queryCkTypeId) {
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
    :host {
      display: block;
      height: 100%;
    }

    .config-container {
      display: flex;
      flex-direction: column;
      height: 100%;
    }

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

    .mode-toggle {
      display: flex;
      gap: 8px;
    }

    .mode-toggle button {
      flex: 1;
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

    .required {
      color: var(--kendo-color-error, #dc3545);
    }

    .field-error {
      margin: 0;
      font-size: 0.8rem;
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
export class KpiConfigDialogComponent implements OnInit {
  /** Texts of the entity search input and its dialog in the host language (follow a language switch). */
  readonly entitySelectTexts = injectEntitySelectTexts();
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
  private readonly variableService = inject(MeshBoardVariableService);
  private readonly expressionEvaluator = inject(ExpressionEvaluatorService);
  private readonly windowRef = inject(WindowRef);

  /** Texts in the host's language (English without a host translation). */
  protected readonly texts: Signal<typeof DEFAULT_KPI_CONFIG_MESSAGES>;
  private readonly columnTexts: Signal<typeof DEFAULT_RUNTIME_ENTITY_DIALOG_COLUMNS_MESSAGES>;
  /** The static value hint, split around `{syntax}` (rendered as code). */
  protected readonly staticValueHintParts: Signal<MeshBoardTextPart[]>;

  constructor() {
    // Assigned here, not as a field initialiser (Vitest class-field snapshot of relative imports).
    this.texts = injectMeshBoardTexts(KPI_CONFIG_I18N_AREA, DEFAULT_KPI_CONFIG_MESSAGES);
    this.staticValueHintParts = computed(() => meshBoardTextParts(this.texts().staticValueHint, ['syntax']));
    this.columnTexts = injectMeshBoardTexts(RUNTIME_ENTITY_DIALOG_COLUMNS_I18N_AREA, DEFAULT_RUNTIME_ENTITY_DIALOG_COLUMNS_MESSAGES);
  }

  @ViewChild('ckTypeSelector') ckTypeSelectorInput?: CkTypeSelectorInputComponent;
  @ViewChild('entitySelector') entitySelectorInput?: EntitySelectInputComponent;
  @ViewChild('querySelector') querySelector?: QuerySelectorComponent;

  // Initial values for editing - Runtime Entity
  @Input() initialCkTypeId?: string;
  @Input() initialRtId?: string;
  @Input() initialValueAttribute?: string;
  @Input() initialLabelAttribute?: string;
  @Input() initialPrefix?: string;
  @Input() initialSuffix?: string;
  @Input() initialTrend?: 'up' | 'down' | 'neutral';
  @Input() initialComparisonText?: string;
  @Input() initialDecimalPlaces?: number;

  // Initial values for editing - Persistent Query
  @Input() initialDataSourceType?: KpiDataSourceType;
  @Input() initialQueryRtId?: string;
  @Input() initialQueryName?: string;
  @Input() initialQueryFamily?: QueryFamily;
  @Input() initialIgnoreTimeFilter?: boolean;
  @Input() initialTimeShift?: MeshBoardTimeShift;
  @Input() initialShowChange?: boolean;
  @Input() initialIncreaseIsGood?: boolean;
  @Input() initialEntitySelectorId?: string;
  @Input() initialQueryMode?: KpiQueryMode;
  @Input() initialQueryValueField?: string;
  @Input() initialQueryCategoryField?: string;
  @Input() initialQueryCategoryValue?: string;

  // Initial values for static
  @Input() initialStaticValue?: string;

  // Initial values for formula / output variable (AB#5364)
  /** Id of the edited widget: excludes its own output from the checks and drives the cycle check */
  @Input() initialWidgetId?: string;
  @Input() initialFormula?: string;
  @Input() initialOutputVariableName?: string;

  // Initial values for filters
  @Input() initialFilters?: WidgetFilterConfig[];

  // Data source type selection
  dataSourceType: KpiDataSourceType = 'runtimeEntity';

  // Runtime Entity state
  selectedCkType: CkTypeSelectorItem | null = null;
  selectedEntity: RuntimeEntityItem | null = null;
  entityDataSource?: RuntimeEntitySelectDataSource;
  entityDialogDataSource?: RuntimeEntityDialogDataSource;
  isLoadingInitial = false;
  isCountMode = false;

  // Persistent Query state
  selectedPersistentQuery: PersistentQueryItem | null = null;
  /** Stream-data opt-out: when true the MeshBoard time filter is not bound to the query. */
  ignoreTimeFilter = false;
  timeShift?: MeshBoardTimeShift;
  showChange = false;
  increaseIsGood = true;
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

  form = {
    valueAttribute: '',
    labelAttribute: '',
    prefix: '',
    suffix: '',
    trend: undefined as 'up' | 'down' | 'neutral' | undefined,
    comparisonText: '',
    decimalPlaces: null as number | null,
    // Query-specific form fields
    queryValueField: '',
    queryCategoryField: '',
    queryCategoryValue: '',
    // Static form fields
    staticValue: '',
    // Formula form fields
    formula: '',
    outputVariableName: ''
  };

  /**
   * Variables a formula can reference: MeshBoard variables plus other widgets' outputs.
   * Read live, so outputs published while the dialog is open (e.g. a query KPI that
   * finished loading) become available immediately.
   */
  get formulaVariables(): MeshBoardVariable[] {
    return this.meshBoardStateService.getVariables()
      .filter(v => !(v.source === 'widget' && v.widgetId === this.initialWidgetId));
  }

  private formulaValidationCache?: { formula: string; names: string; result: FormulaValidationResult };

  /**
   * Variable names that exist by configuration even while they carry no value yet: the
   * outputs declared by other KPIs (e.g. still loading or in error) and the variables an
   * entity selector exposes once an entity is picked.
   */
  get declaredVariableNames(): string[] {
    return declaredFormulaVariableNames(
      this.meshBoardStateService.widgets(),
      this.meshBoardStateService.getEntitySelectors(),
      this.initialWidgetId);
  }

  /**
   * Validation of the current formula (memoized per formula text and available variable names).
   * Declared names count as known, so a reference to an output without a value yet can be saved;
   * the preview keeps evaluating the live values and shows it as pending.
   */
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

  /** Validation message for the output variable name, or `null` when valid or empty */
  get outputVariableError(): string | null {
    const name = this.form.outputVariableName.trim();
    if (!name) return null;
    if (!this.variableService.isValidVariableName(name)) {
      return this.texts().invalidVariableName;
    }
    if ((this.meshBoardStateService.meshBoardConfig().variables ?? []).some(v => v.name === name)) {
      return formatMeshBoardMessage(this.texts().variableExists, { name });
    }
    const otherProducer = this.meshBoardStateService.widgets().find(w =>
      w.id !== this.initialWidgetId && w.type === 'kpi' && (w as KpiWidgetConfig).outputVariableName?.trim() === name);
    if (otherProducer) {
      return formatMeshBoardMessage(this.texts().variablePublishedByWidget, { title: otherProducer.title, name });
    }
    return null;
  }

  /** Circular reference introduced by the pending formula / output name, or `null` */
  get cycleError(): string | null {
    if (this.dataSourceType !== 'formula') return null;
    const widgetId = this.initialWidgetId ?? '__pending-kpi__';
    const widgets = this.meshBoardStateService.widgets();
    const current = widgets.find(w => w.id === widgetId);
    const pending = {
      ...(current ?? { id: widgetId, type: 'kpi', title: '', col: 1, row: 1, colSpan: 1, rowSpan: 1, valueAttribute: '', dataSource: { type: 'static' } }),
      valueMode: 'formula',
      formula: this.form.formula,
      outputVariableName: this.form.outputVariableName.trim() || undefined
    } as KpiWidgetConfig;
    const pendingWidgets: AnyWidgetConfig[] = current
      ? widgets.map(w => w.id === widgetId ? pending : w)
      : [...widgets, pending];
    const configuredNames = (this.meshBoardStateService.meshBoardConfig().variables ?? []).map(v => v.name);
    return findVariableCycles(pendingWidgets, configuredNames).has(widgetId)
      ? this.texts().circularReference
      : null;
  }

  readonly variableSyntaxHint = '${variableName}';

  get maxDecimalPlaces(): number {
    return KPI_MAX_DECIMAL_PLACES;
  }

  /** Hint below the comparison text, with the variable syntax filled in. */
  protected comparisonTextHint(): string {
    return formatMeshBoardMessage(this.texts().comparisonTextHint, { syntax: this.variableSyntaxHint });
  }

  readonly trendOptions = computed<TrendOption[]>(() => [
    { value: undefined, label: this.texts().trendNone },
    { value: 'up', label: this.texts().trendUp },
    { value: 'down', label: this.texts().trendDown },
    { value: 'neutral', label: this.texts().trendNeutral }
  ]);

  readonly queryModeOptions = computed(() => [
    { value: 'simpleCount' as KpiQueryMode, label: this.texts().queryModeSimpleCount },
    { value: 'aggregation' as KpiQueryMode, label: this.texts().queryModeAggregation },
    { value: 'groupedAggregation' as KpiQueryMode, label: this.texts().queryModeGroupedAggregation }
  ]);

  get isValid(): boolean {
    if (this.outputVariableError) return false;
    if (this.dataSourceType === 'formula') {
      return this.formulaValidation.valid && !this.cycleError;
    }
    if (this.dataSourceType === 'static') {
      return (this.form.staticValue?.trim() ?? '') !== '';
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
    if (!this.selectedCkType) return false;
    if (this.isCountMode) return true;
    return this.selectedEntity !== null && (this.form.valueAttribute?.trim() ?? '') !== '';
  }

  async ngOnInit(): Promise<void> {
    // Initialize filter variables from MeshBoard state
    this.filterVariables = this.meshBoardStateService.getVariables().map(v => ({
      name: v.name,
      label: v.label || v.name,
      type: v.type
    }));

    // Initialize form with initial values
    this.form.valueAttribute = this.initialValueAttribute || '';
    this.form.labelAttribute = this.initialLabelAttribute || '';
    this.form.prefix = this.initialPrefix || '';
    this.form.suffix = this.initialSuffix || '';
    this.form.trend = this.initialTrend;
    this.form.comparisonText = this.initialComparisonText || '';
    this.form.decimalPlaces = this.initialDecimalPlaces ?? null;
    this.form.queryValueField = this.initialQueryValueField || '';
    this.form.queryCategoryField = this.initialQueryCategoryField || '';
    this.form.queryCategoryValue = this.initialQueryCategoryValue || '';
    this.form.staticValue = this.initialStaticValue || '';
    this.form.formula = this.initialFormula || '';
    this.form.outputVariableName = this.initialOutputVariableName || '';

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
    this.timeShift = normalizeTimeShift(this.initialTimeShift);
    this.showChange = this.initialShowChange === true;
    this.increaseIsGood = this.initialIncreaseIsGood !== false;
    this.entitySelectorId = this.initialEntitySelectorId;

    // Check if this is count mode (for runtime entity)
    this.isCountMode = this.initialValueAttribute === '_count';

    if (this.dataSourceType === 'persistentQuery' && this.initialQueryRtId) {
      this.isLoadingInitial = true;
      setTimeout(async () => {
        if (this.querySelector) {
          const query = await this.querySelector.selectByRtId(this.initialQueryRtId!);
          if (query) {
            this.selectedPersistentQuery = query;
            await this.loadQueryColumnsAndValues();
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

        if (this.initialRtId && this.entityDataSource && !this.isCountMode) {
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

  setCountMode(countMode: boolean): void {
    this.isCountMode = countMode;
    if (countMode) {
      this.selectedEntity = null;
      this.form.valueAttribute = '_count';
      this.form.labelAttribute = '';
    } else {
      this.form.valueAttribute = '';
    }
  }

  onCkTypeSelected(ckType: CkTypeSelectorItem): void {
    this.selectedCkType = ckType;
    this.selectedEntity = null;

    this.entityDataSource = new RuntimeEntitySelectDataSource(
      this.getEntitiesByCkTypeGQL,
      ckType.rtCkTypeId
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
    // Restrict to direct attributes: navigation expansion explodes deeply (3+ hops)
    // and the backend caps the result at `first` (1000), which crowds out direct
    // attributes that sort later alphabetically (e.g. "temperature" is hidden behind
    // many "containedInSpace.*->..." paths). Direct attributes are what users pick
    // for a KPI value/label in the typical case.
    const includeNavigationProperties = false;
    this.attributeSelectorService
      .getAvailableAttributes(
        ckTypeId,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        includeNavigationProperties
      )
      .subscribe({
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
        valueAttribute: '',
        formula: this.form.formula.trim(),
        ...this.displayFields()
      });
      return;
    }

    if (this.dataSourceType === 'static') {
      this.windowRef.close({
        dataSourceType: 'static',
        ckTypeId: '',
        valueAttribute: '',
        staticValue: this.form.staticValue,
        ...this.displayFields()
      });
      return;
    }

    if (this.dataSourceType === 'persistentQuery' && this.selectedPersistentQuery) {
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
        timeShift: family === 'streamData' ? normalizeTimeShift(this.timeShift) : undefined,
        showChange: family === 'streamData' && normalizeTimeShift(this.timeShift) && this.showChange ? true : undefined,
        increaseIsGood: family === 'streamData' && normalizeTimeShift(this.timeShift) && this.showChange && !this.increaseIsGood ? false : undefined,
        entitySelectorId: this.entitySelectorId,
        queryMode: this.queryMode,
        queryValueField: this.form.queryValueField || undefined,
        queryCategoryField: this.form.queryCategoryField || undefined,
        queryCategoryValue: this.form.queryCategoryValue || undefined,
        ...this.displayFields(),
        filters: filtersDto
      });
    } else if (this.selectedCkType) {
      this.windowRef.close({
        dataSourceType: 'runtimeEntity',
        ckTypeId: this.selectedCkType.rtCkTypeId,
        rtId: this.isCountMode ? undefined : this.selectedEntity?.rtId,
        valueAttribute: this.isCountMode ? '_count' : this.form.valueAttribute,
        labelAttribute: this.form.labelAttribute || undefined,
        ...this.displayFields(),
        filters: filtersDto
      });
    }
  }

  private displayFields(): Pick<KpiConfigResult, 'prefix' | 'suffix' | 'trend' | 'comparisonText' | 'outputVariableName' | 'decimalPlaces'> {
    return {
      prefix: this.form.prefix || undefined,
      suffix: this.form.suffix || undefined,
      trend: this.form.trend,
      comparisonText: this.form.comparisonText || undefined,
      outputVariableName: this.form.outputVariableName.trim() || undefined,
      decimalPlaces: normalizeKpiDecimalPlaces(this.form.decimalPlaces)
    };
  }

  onCancel(): void {
    this.windowRef.close();
  }

  // ============================================================================
  // Data Source Type Selection
  // ============================================================================

  onDataSourceTypeChange(type: KpiDataSourceType): void {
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

  private async loadQueryColumnsAndValues(queryRtId?: string): Promise<void> {
    const rtId = queryRtId || this.selectedPersistentQuery?.rtId;
    if (!rtId) return;

    // queryFamily may be undefined when the selected query metadata is missing —
    // fetchColumnsForFamily resolves it via the executor's one-time lookup.
    const family = queryFamily(this.selectedPersistentQuery?.ckTypeId) ?? this.initialQueryFamily;

    this.isLoadingQueryColumns = true;

    try {
      this.queryColumns = await this.fetchColumnsForFamily(family, rtId);

      // Category values for grouped aggregation are loaded on-demand by
      // loadCategoryValuesForField — only when a categoryField is actually selected.
      if (this.queryColumns.length > 0 && this.queryMode === 'groupedAggregation' && this.form.queryCategoryField) {
        await this.loadCategoryValuesForField(rtId, this.form.queryCategoryField);
      }
    } catch (error) {
      console.error('Error loading query columns:', error);
      this.queryColumns = [];
    } finally {
      this.isLoadingQueryColumns = false;
    }
  }

  /**
   * Loads column metadata for the picker. Runtime queries use the
   * metadata-only resolver (no aggregation executed); stream-data queries
   * fall back to executing the query with `first: 1`. When `family` is
   * unknown (legacy configs), the executor resolves it once by rtId lookup.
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
        // Column AttributePath is already in the engine's wire form for aggregation /
        // grouping columns (e.g. `quantity_sum`, `operatingstatus`) so picker entries
        // double as both the visible label and the stored config value.
        .map(c => ({
          attributePath: c.attributePath ?? '',
          attributeValueType: c.attributeValueType ?? '',
          aggregationType: c.aggregationType ?? null
        }));
    }

    // Stream-data: execute with a tiny page just to surface columns. An Integral
    // column needs from/to (AB#7921), so the executor retries with the board's
    // window — or the last 24 hours when the board has no time filter.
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

    try {
      // family may be undefined here — the executor falls back to a lookup.
      const family = queryFamily(this.selectedPersistentQuery?.ckTypeId) ?? this.initialQueryFamily;
      // A grouped Integral query needs from/to like its column list (AB#7975).
      const result = await this.queryExecutor.executeWithProbeWindow(
        family, queryRtId, { first: 100 }, columnProbeWindow(this.meshBoardStateService.resolveStreamDataTimeArgs()));

      const values = new Set<string>();
      for (const row of result.rows) {
        if (!KpiConfigDialogComponent.INTROSPECTION_ROW_TYPES.has(row.__typename ?? '')) continue;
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
