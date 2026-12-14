import { Component, Input, OnInit, inject, ChangeDetectionStrategy, Signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { WindowRef } from '@progress/kendo-angular-dialog';
import { ButtonsModule } from '@progress/kendo-angular-buttons';
import { InputsModule } from '@progress/kendo-angular-inputs';
import { DropDownsModule } from '@progress/kendo-angular-dropdowns';
import { WidgetConfigResult } from '../../services/widget-registry.service';
import { StatItem, StatColor, AggregationQuery, AggregationType, PersistentQueryCellSource, EntitySelectorConfig } from '../../models/meshboard.models';
import { MeshBoardStateService } from '../../services/meshboard-state.service';
import { PersistentQueryCellEditorComponent } from '../../components/persistent-query-cell-editor/persistent-query-cell-editor.component';
import { MM_ACTION_ICONS } from '@meshmakers/shared-ui';
import { ItemLocalizedTexts, localizedItemTexts } from '../../utils/meshboard-language';
import { injectMeshBoardTexts } from '../../texts/meshboard-texts';
import { formatMeshBoardMessage } from '../../utils/meshboard-messages';

/** Translation area of the stats grid configuration dialog: keys `MM.OCTO_MESHBOARD.STATS_GRID_CONFIG.<member>`. */
export const STATS_GRID_CONFIG_I18N_AREA = 'STATS_GRID_CONFIG';
/** English defaults of the stats grid configuration dialog texts (mirrored in i18n/en.json). */
export const DEFAULT_STATS_GRID_CONFIG_MESSAGES = {
  gridColumns: 'Grid Columns',
  gridColumnsHint: 'Number of columns in the grid (1-6).',
  statistics: 'Statistics',
  addStat: 'Add Stat',
  emptyState: 'No statistics configured. Click "Add Stat" to add one.',
  removeStat: 'Remove statistic',
  removeStatAria: 'Remove statistic {index}',
  label: 'Label',
  labelPlaceholder: 'e.g., Types',
  color: 'Color',
  colorMint: 'Mint',
  colorCyan: 'Cyan',
  colorViolet: 'Violet',
  colorToffee: 'Toffee',
  colorLilac: 'Lilac',
  colorBubblegum: 'Bubblegum',
  colorDefault: 'Default',
  dataSource: 'Data Source',
  sourceAggregation: 'Runtime aggregation',
  sourcePersistentQuery: 'Persistent query',
  ckType: 'CK Type',
  ckModels: 'CK Models',
  ckTypes: 'CK Types',
  ckAttributes: 'CK Attributes',
  ckAssociationRoles: 'CK Association Roles',
  ckEnums: 'CK Enums',
  ckRecords: 'CK Records',
  aggregation: 'Aggregation',
  prefix: 'Prefix',
  prefixPlaceholder: 'e.g., $',
  suffix: 'Suffix',
  suffixPlaceholder: 'e.g., %',
  cancel: 'Cancel',
  save: 'Save',
};

export interface StatsGridConfigResult extends WidgetConfigResult {
  ckTypeId: string;
  stats: StatItem[];
  queries: AggregationQuery[];
  columns: number;
}

type StatSourceType = 'aggregation' | 'persistentQuery';

interface ColorOption {
  value: StatColor;
  label: string;
  color: string;
}

interface CkTypeOption {
  value: string;
  label: string;
}

interface EditableStat {
  id: string;
  label: string;
  sourceType: StatSourceType;
  ckTypeId: string;
  aggregation: AggregationType;
  persistentQuerySource?: PersistentQueryCellSource;
  color: StatColor;
  prefix?: string;
  suffix?: string;
  localizedTexts?: ItemLocalizedTexts;
}

@Component({
  selector: 'mm-stats-grid-config-dialog',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ButtonsModule,
    InputsModule,
    DropDownsModule,
    PersistentQueryCellEditorComponent
  ],
  template: `
    <div class="config-container">

      <div class="config-form">
        <!-- Grid Columns -->
        <div class="form-field">
          <label>{{ texts().gridColumns }}</label>
          <kendo-numerictextbox
            [(ngModel)]="form.columns"
            [min]="1"
            [max]="6"
            [step]="1"
            [format]="'n0'">
          </kendo-numerictextbox>
          <p class="field-hint">{{ texts().gridColumnsHint }}</p>
        </div>

        <!-- Stats List -->
        <div class="form-section">
          <div class="section-header">
            <h4>{{ texts().statistics }}</h4>
            <button kendoButton [icon]="'plus'" (click)="addStat()">{{ texts().addStat }}</button>
          </div>

          @if (form.stats.length === 0) {
            <div class="empty-state">
              {{ texts().emptyState }}
            </div>
          }

          @for (stat of form.stats; track stat.id; let i = $index) {
            <div class="stat-item">
              <div class="stat-header">
                <span class="stat-number">#{{ i + 1 }}</span>
                <button
                  kendoButton
                  [svgIcon]="deleteIcon"
                  [fillMode]="'flat'"
                  [themeColor]="'error'"
                  [title]="texts().removeStat"
                  [attr.aria-label]="format(texts().removeStatAria, { index: i + 1 })"
                  (click)="removeStat(i)">
                </button>
              </div>

              <div class="stat-form">
                <div class="form-row">
                  <div class="form-field flex-2">
                    <label>{{ texts().label }} <span class="required">*</span></label>
                    <kendo-textbox
                      [(ngModel)]="stat.label"
                      [placeholder]="texts().labelPlaceholder">
                    </kendo-textbox>
                  </div>
                  <div class="form-field flex-1">
                    <label>{{ texts().color }}</label>
                    <kendo-dropdownlist
                      [data]="colorOptions()"
                      textField="label"
                      valueField="value"
                      [valuePrimitive]="true"
                      [(ngModel)]="stat.color">
                      <ng-template kendoDropDownListItemTemplate let-dataItem>
                        <div class="color-item">
                          <span class="color-swatch" [style.background]="dataItem.color"></span>
                          <span>{{ dataItem.label }}</span>
                        </div>
                      </ng-template>
                      <ng-template kendoDropDownListValueTemplate let-dataItem>
                        @if (dataItem) {
                          <div class="color-item">
                            <span class="color-swatch" [style.background]="dataItem.color"></span>
                            <span>{{ dataItem.label }}</span>
                          </div>
                        }
                      </ng-template>
                    </kendo-dropdownlist>
                  </div>
                </div>

                <div class="form-row">
                  <div class="form-field flex-1">
                    <label>{{ texts().dataSource }}</label>
                    <kendo-dropdownlist
                      [data]="sourceTypeOptions()"
                      textField="label"
                      valueField="value"
                      [valuePrimitive]="true"
                      [(ngModel)]="stat.sourceType">
                      <ng-template kendoDropDownListValueTemplate let-dataItem>{{ dataItem?.label }}</ng-template>
                    </kendo-dropdownlist>
                  </div>
                </div>

                @if (stat.sourceType !== 'persistentQuery') {
                  <div class="form-row">
                    <div class="form-field flex-2">
                      <label>{{ texts().ckType }} <span class="required">*</span></label>
                      <kendo-dropdownlist
                        [data]="ckTypeOptions()"
                        textField="label"
                        valueField="value"
                        [valuePrimitive]="true"
                        [(ngModel)]="stat.ckTypeId"
                        [filterable]="true"
                        (filterChange)="onCkTypeFilter($event)">
                        <ng-template kendoDropDownListValueTemplate let-dataItem>{{ dataItem?.label }}</ng-template>
                      </kendo-dropdownlist>
                    </div>
                    <div class="form-field flex-1">
                      <label>{{ texts().aggregation }}</label>
                      <kendo-dropdownlist
                        [data]="aggregationOptions"
                        [valuePrimitive]="true"
                        [(ngModel)]="stat.aggregation">
                      </kendo-dropdownlist>
                    </div>
                  </div>
                } @else {
                  <div class="form-row">
                    <div class="form-field flex-1">
                      <mm-persistent-query-cell-editor
                        [initialSource]="stat.persistentQuerySource"
                        [selectors]="entitySelectors"
                        (sourceChange)="stat.persistentQuerySource = $event">
                      </mm-persistent-query-cell-editor>
                    </div>
                  </div>
                }

                <div class="form-row">
                  <div class="form-field flex-1">
                    <label>{{ texts().prefix }}</label>
                    <kendo-textbox
                      [(ngModel)]="stat.prefix"
                      [placeholder]="texts().prefixPlaceholder">
                    </kendo-textbox>
                  </div>
                  <div class="form-field flex-1">
                    <label>{{ texts().suffix }}</label>
                    <kendo-textbox
                      [(ngModel)]="stat.suffix"
                      [placeholder]="texts().suffixPlaceholder">
                    </kendo-textbox>
                  </div>
                </div>
              </div>
            </div>
          }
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
      flex: 1;
      overflow-y: auto;
    }

    .form-field {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .form-field.flex-1 {
      flex: 1;
    }

    .form-field.flex-2 {
      flex: 2;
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

    .section-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 16px;
    }

    .section-header h4 {
      margin: 0;
      font-size: 0.95rem;
      color: var(--kendo-color-primary, #0d6efd);
    }

    .form-row {
      display: flex;
      gap: 16px;
    }

    .required {
      color: var(--kendo-color-error, #dc3545);
    }

    .empty-state {
      text-align: center;
      padding: 24px;
      color: var(--kendo-color-subtle, #6c757d);
      font-style: italic;
    }

    .stat-item {
      padding: 16px;
      margin-bottom: 12px;
      background: var(--kendo-color-surface, #ffffff);
      border: 1px solid var(--kendo-color-border, #dee2e6);
      border-radius: 4px;
    }

    .stat-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 12px;
    }

    .stat-number {
      font-weight: 600;
      color: var(--kendo-color-primary, #0d6efd);
    }

    .stat-form {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .color-item {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .color-swatch {
      width: 16px;
      height: 16px;
      border-radius: 3px;
      border: 1px solid rgba(0,0,0,0.1);
    }
  `]
})
export class StatsGridConfigDialogComponent implements OnInit {
  protected readonly deleteIcon = MM_ACTION_ICONS.delete;

  private readonly windowRef = inject(WindowRef);
  private readonly stateService = inject(MeshBoardStateService);

  /** Dialog texts in the host language; they follow a language switch. */
  protected readonly texts: Signal<typeof DEFAULT_STATS_GRID_CONFIG_MESSAGES>;

  constructor() {
    this.texts = injectMeshBoardTexts(STATS_GRID_CONFIG_I18N_AREA, DEFAULT_STATS_GRID_CONFIG_MESSAGES);
  }

  /** Fills the `{name}` placeholders of a text (template helper). */
  protected format(text: string, values: Record<string, string | number>): string {
    return formatMeshBoardMessage(text, values);
  }

  @Input() initialStats?: StatItem[];
  @Input() initialQueries?: AggregationQuery[];
  @Input() initialColumns?: number;

  entitySelectors: EntitySelectorConfig[] = [];

  readonly sourceTypeOptions = computed(() => [
    { value: 'aggregation' as StatSourceType, label: this.texts().sourceAggregation },
    { value: 'persistentQuery' as StatSourceType, label: this.texts().sourcePersistentQuery }
  ]);

  readonly colorOptions = computed<ColorOption[]>(() => {
    const t = this.texts();
    return [
      { value: 'mint', label: t.colorMint, color: '#98d9c2' },
      { value: 'cyan', label: t.colorCyan, color: '#5bc0be' },
      { value: 'violet', label: t.colorViolet, color: '#9b5de5' },
      { value: 'toffee', label: t.colorToffee, color: '#f4a261' },
      { value: 'lilac', label: t.colorLilac, color: '#c9b1ff' },
      { value: 'bubblegum', label: t.colorBubblegum, color: '#ff99c8' },
      { value: 'default', label: t.colorDefault, color: '#6c757d' }
    ];
  });

  readonly ckTypeOptions = computed<CkTypeOption[]>(() => {
    const t = this.texts();
    return [
      { value: 'ConstructionKit/CkModel', label: t.ckModels },
      { value: 'ConstructionKit/CkType', label: t.ckTypes },
      { value: 'ConstructionKit/CkAttribute', label: t.ckAttributes },
      { value: 'ConstructionKit/CkAssociationRole', label: t.ckAssociationRoles },
      { value: 'ConstructionKit/CkEnum', label: t.ckEnums },
      { value: 'ConstructionKit/CkRecord', label: t.ckRecords }
    ];
  });

  filteredCkTypeOptions: CkTypeOption[] = [];

  aggregationOptions: AggregationType[] = ['count', 'sum', 'avg', 'min', 'max'];

  form = {
    columns: 3,
    stats: [] as EditableStat[]
  };

  private nextId = 1;

  get isValid(): boolean {
    if (this.form.stats.length === 0) return false;
    return this.form.stats.every(stat => {
      if (!stat.label?.trim()) return false;
      return stat.sourceType === 'persistentQuery'
        ? !!stat.persistentQuerySource?.queryRtId
        : !!stat.ckTypeId?.trim();
    });
  }

  ngOnInit(): void {
    this.filteredCkTypeOptions = [...this.ckTypeOptions()];
    this.form.columns = this.initialColumns ?? 3;
    this.entitySelectors = this.stateService.getEntitySelectors();

    // Convert initial stats and queries to editable format
    if (this.initialStats) {
      this.form.stats = this.initialStats.map(stat => {
        const query = this.initialQueries?.find(q => q.id === stat.queryId);
        return {
          id: `stat-${this.nextId++}`,
          label: stat.label,
          sourceType: stat.persistentQuerySource ? 'persistentQuery' : 'aggregation',
          ckTypeId: query?.ckTypeId ?? '',
          aggregation: query?.aggregation ?? 'count',
          persistentQuerySource: stat.persistentQuerySource,
          color: stat.color ?? 'default',
          prefix: stat.prefix,
          suffix: stat.suffix,
          localizedTexts: localizedItemTexts(stat)
        };
      });
    }
  }

  onCkTypeFilter(filter: string): void {
    const filterLower = filter.toLowerCase();
    this.filteredCkTypeOptions = this.ckTypeOptions().filter(opt =>
      opt.label.toLowerCase().includes(filterLower) ||
      opt.value.toLowerCase().includes(filterLower)
    );
  }

  addStat(): void {
    this.form.stats.push({
      id: `stat-${this.nextId++}`,
      label: '',
      sourceType: 'aggregation',
      ckTypeId: 'ConstructionKit/CkType',
      aggregation: 'count',
      color: 'default'
    });
  }

  removeStat(index: number): void {
    this.form.stats.splice(index, 1);
  }

  onSave(): void {
    // Build stats and queries from form
    const stats: StatItem[] = [];
    const queries: AggregationQuery[] = [];

    for (const stat of this.form.stats) {
      const queryId = `query-${stat.id}`;

      if (stat.sourceType === 'persistentQuery') {
        // Persistent-query stat — value comes from the executor, no aggregation query.
        stats.push({
          label: stat.label,
          queryId,
          persistentQuerySource: stat.persistentQuerySource,
          color: stat.color,
          prefix: stat.prefix,
          suffix: stat.suffix,
          ...stat.localizedTexts
        });
        continue;
      }

      stats.push({
        label: stat.label,
        queryId,
        color: stat.color,
        prefix: stat.prefix,
        suffix: stat.suffix,
        ...stat.localizedTexts
      });

      queries.push({
        id: queryId,
        ckTypeId: stat.ckTypeId,
        aggregation: stat.aggregation
      });
    }

    this.windowRef.close({
      ckTypeId: '',
      stats,
      queries,
      columns: this.form.columns
    });
  }

  onCancel(): void {
    this.windowRef.close();
  }
}
