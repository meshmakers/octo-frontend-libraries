import { Component, Input, OnInit, inject, ChangeDetectionStrategy, Signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { WindowRef } from '@progress/kendo-angular-dialog';
import { ButtonsModule } from '@progress/kendo-angular-buttons';
import { InputsModule } from '@progress/kendo-angular-inputs';
import { DropDownsModule } from '@progress/kendo-angular-dropdowns';
import { WidgetConfigResult } from '../../services/widget-registry.service';
import { SummaryCardTile, PersistentQueryCellSource, EntitySelectorConfig } from '../../models/meshboard.models';
import { MeshBoardStateService } from '../../services/meshboard-state.service';
import { PersistentQueryCellEditorComponent } from '../../components/persistent-query-cell-editor/persistent-query-cell-editor.component';
import { ItemLocalizedTexts, localizedItemTexts } from '../../utils/meshboard-language';
import { injectMeshBoardTexts } from '../../texts/meshboard-texts';
import { formatMeshBoardMessage } from '../../utils/meshboard-messages';

/** Translation area of the summary card configuration dialog: keys `MM.OCTO_MESHBOARD.SUMMARY_CARD_CONFIG.<member>`. */
export const SUMMARY_CARD_CONFIG_I18N_AREA = 'SUMMARY_CARD_CONFIG';
/** English defaults of the summary card configuration dialog texts (mirrored in i18n/en.json). */
export const DEFAULT_SUMMARY_CARD_CONFIG_MESSAGES = {
  gridColumns: 'Grid Columns',
  tilesSection: 'Tiles',
  tileTitle: 'Tile {number}',
  remove: 'Remove',
  labelPlaceholder: 'Label',
  prefixPlaceholder: 'Prefix',
  suffixPlaceholder: 'Suffix',
  colorDefault: 'default',
  colorPrimary: 'primary',
  colorSuccess: 'success',
  colorWarning: 'warning',
  colorError: 'error',
  sizeNormal: 'normal',
  sizeFull: 'full',
  sourceEntity: 'entity',
  sourceAggregation: 'aggregation',
  sourcePersistentQuery: 'persistentQuery',
  ckTypeIdPlaceholder: 'CK Type ID',
  runtimeIdPlaceholder: 'Runtime ID',
  attributePlaceholder: 'Attribute',
  aggAttributePlaceholder: 'Attribute (for sum/avg)',
  aggregationCount: 'count',
  aggregationSum: 'sum',
  aggregationAvg: 'avg',
  aggregationMin: 'min',
  aggregationMax: 'max',
  addTile: '+ Add Tile',
  cancel: 'Cancel',
  save: 'Save',
};

/** A dropdown entry with a translated label and a stable value. */
interface SummaryCardOption<T extends string = string> {
  text: string;
  value: T;
}

export interface SummaryCardConfigResult extends WidgetConfigResult {
  columns: number;
  tiles: SummaryCardTile[];
}

type TileSourceType = 'entity' | 'aggregation' | 'persistentQuery';

interface EditableTile {
  id: string;
  label: string;
  prefix: string;
  suffix: string;
  color: string;
  size: string;
  sourceType: TileSourceType;
  rtId: string;
  ckTypeId: string;
  attributePath: string;
  aggregation: string;
  aggAttribute: string;
  persistentQuerySource?: PersistentQueryCellSource;
  localizedTexts?: ItemLocalizedTexts;
}

@Component({
  selector: 'mm-summary-card-config-dialog',
  standalone: true,
  imports: [CommonModule, FormsModule, ButtonsModule, InputsModule, DropDownsModule, PersistentQueryCellEditorComponent],
  template: `
    <div class="config-container">
      <div class="config-form">
        <div class="form-field">
          <label>{{ texts().gridColumns }}</label>
          <kendo-numerictextbox [(ngModel)]="form.columns" [min]="1" [max]="6" [format]="'n0'" [spinners]="true"></kendo-numerictextbox>
        </div>

        <h4>{{ texts().tilesSection }}</h4>
        @for (tile of form.tiles; track $index) {
          <div class="tile-config">
            <div class="tile-header">
              <strong>{{ tileTitle($index + 1) }}</strong>
              <button kendoButton fillMode="flat" (click)="removeTile($index)">{{ texts().remove }}</button>
            </div>
            <div class="tile-row">
              <kendo-textbox [(ngModel)]="tile.label" [placeholder]="texts().labelPlaceholder" style="flex: 1;"></kendo-textbox>
              <kendo-textbox [(ngModel)]="tile.prefix" [placeholder]="texts().prefixPlaceholder" style="width: 60px;"></kendo-textbox>
              <kendo-textbox [(ngModel)]="tile.suffix" [placeholder]="texts().suffixPlaceholder" style="width: 80px;"></kendo-textbox>
            </div>
            <div class="tile-row">
              <kendo-dropdownlist [data]="colorOptions()" textField="text" valueField="value" [valuePrimitive]="true" [(ngModel)]="tile.color" style="width: 110px;">
                <ng-template kendoDropDownListValueTemplate let-dataItem>{{ dataItem?.text }}</ng-template>
              </kendo-dropdownlist>
              <kendo-dropdownlist [data]="sizeOptions()" textField="text" valueField="value" [valuePrimitive]="true" [(ngModel)]="tile.size" style="width: 110px;">
                <ng-template kendoDropDownListValueTemplate let-dataItem>{{ dataItem?.text }}</ng-template>
              </kendo-dropdownlist>
              <kendo-dropdownlist [data]="sourceTypeOptions()" textField="text" valueField="value" [valuePrimitive]="true" [(ngModel)]="tile.sourceType" style="width: 120px;">
                <ng-template kendoDropDownListValueTemplate let-dataItem>{{ dataItem?.text }}</ng-template>
              </kendo-dropdownlist>
            </div>
            @if (tile.sourceType === 'entity') {
              <div class="tile-row">
                <kendo-textbox [(ngModel)]="tile.ckTypeId" [placeholder]="texts().ckTypeIdPlaceholder" style="flex: 1;"></kendo-textbox>
                <kendo-textbox [(ngModel)]="tile.rtId" [placeholder]="texts().runtimeIdPlaceholder" style="flex: 1;"></kendo-textbox>
                <kendo-textbox [(ngModel)]="tile.attributePath" [placeholder]="texts().attributePlaceholder" style="width: 120px;"></kendo-textbox>
              </div>
            }
            @if (tile.sourceType === 'aggregation') {
              <div class="tile-row">
                <kendo-textbox [(ngModel)]="tile.ckTypeId" [placeholder]="texts().ckTypeIdPlaceholder" style="flex: 1;"></kendo-textbox>
                <kendo-dropdownlist [data]="aggregationOptions()" textField="text" valueField="value" [valuePrimitive]="true" [(ngModel)]="tile.aggregation" style="width: 100px;">
                  <ng-template kendoDropDownListValueTemplate let-dataItem>{{ dataItem?.text }}</ng-template>
                </kendo-dropdownlist>
                <kendo-textbox [(ngModel)]="tile.aggAttribute" [placeholder]="texts().aggAttributePlaceholder" style="flex: 1;"></kendo-textbox>
              </div>
            }
            @if (tile.sourceType === 'persistentQuery') {
              <div class="tile-row">
                <mm-persistent-query-cell-editor
                  style="flex: 1;"
                  [initialSource]="tile.persistentQuerySource"
                  [selectors]="entitySelectors"
                  (sourceChange)="tile.persistentQuerySource = $event">
                </mm-persistent-query-cell-editor>
              </div>
            }
          </div>
        }
        <button kendoButton fillMode="flat" (click)="addTile()">{{ texts().addTile }}</button>
      </div>

      <div class="action-bar mm-dialog-actions">
        <button kendoButton fillMode="flat" (click)="onCancel()">{{ texts().cancel }}</button>
        <button kendoButton themeColor="primary" [disabled]="!isValid" (click)="onSave()">{{ texts().save }}</button>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host { display: block; height: 100%; }
    .config-container { display: flex; flex-direction: column; height: 100%; }
    .config-form { flex: 1; overflow-y: auto; padding: 16px; display: flex; flex-direction: column; gap: 12px; }
    .form-field { display: flex; flex-direction: column; gap: 6px; }
    .form-field label { font-weight: 600; font-size: 0.9rem; }
    h4 { margin: 8px 0 4px; font-size: 0.95rem; }
    .tile-config { border: 1px solid var(--kendo-color-border, #dee2e6); border-radius: 4px; padding: 10px; margin-bottom: 8px; display: flex; flex-direction: column; gap: 6px; }
    .tile-header { display: flex; justify-content: space-between; align-items: center; }
    .tile-row { display: flex; gap: 6px; align-items: center; }
  `]
})
export class SummaryCardConfigDialogComponent implements OnInit {
  private readonly windowRef = inject(WindowRef);
  private readonly stateService = inject(MeshBoardStateService);

  /** Dialog texts in the host language; they follow a language switch. */
  protected readonly texts: Signal<typeof DEFAULT_SUMMARY_CARD_CONFIG_MESSAGES>;
  /** Tile color options; labels follow a language switch, values stay. */
  readonly colorOptions: Signal<SummaryCardOption[]>;
  /** Tile size options; labels follow a language switch, values stay. */
  readonly sizeOptions: Signal<SummaryCardOption[]>;
  /** Tile source options; labels follow a language switch, values stay. */
  readonly sourceTypeOptions: Signal<SummaryCardOption<TileSourceType>[]>;

  constructor() {
    this.texts = injectMeshBoardTexts(SUMMARY_CARD_CONFIG_I18N_AREA, DEFAULT_SUMMARY_CARD_CONFIG_MESSAGES);
    this.colorOptions = computed<SummaryCardOption[]>(() => {
      const t = this.texts();
      return [
        { text: t.colorDefault, value: 'default' },
        { text: t.colorPrimary, value: 'primary' },
        { text: t.colorSuccess, value: 'success' },
        { text: t.colorWarning, value: 'warning' },
        { text: t.colorError, value: 'error' }
      ];
    });
    this.sizeOptions = computed<SummaryCardOption[]>(() => {
      const t = this.texts();
      return [
        { text: t.sizeNormal, value: 'normal' },
        { text: t.sizeFull, value: 'full' }
      ];
    });
    this.sourceTypeOptions = computed<SummaryCardOption<TileSourceType>[]>(() => {
      const t = this.texts();
      return [
        { text: t.sourceEntity, value: 'entity' },
        { text: t.sourceAggregation, value: 'aggregation' },
        { text: t.sourcePersistentQuery, value: 'persistentQuery' }
      ];
    });
  }

  /** Heading of the tile with the given 1-based number. */
  protected tileTitle(number: number): string {
    return formatMeshBoardMessage(this.texts().tileTitle, { number });
  }

  @Input() initialColumns?: number;
  @Input() initialTiles?: SummaryCardTile[];

  entitySelectors: EntitySelectorConfig[] = [];

  form = {
    columns: 2,
    tiles: [] as EditableTile[]
  };

  /** Aggregation options; labels follow a language switch, the stored values stay `count`, `sum`, … */
  readonly aggregationOptions = computed<SummaryCardOption[]>(() => {
    const t = this.texts();
    return [
      { text: t.aggregationCount, value: 'count' },
      { text: t.aggregationSum, value: 'sum' },
      { text: t.aggregationAvg, value: 'avg' },
      { text: t.aggregationMin, value: 'min' },
      { text: t.aggregationMax, value: 'max' }
    ];
  });

  get isValid(): boolean {
    return this.form.tiles.length > 0 && this.form.tiles.every(t => {
      if (!t.label) return false;
      return t.sourceType === 'persistentQuery' ? !!t.persistentQuerySource?.queryRtId : !!t.ckTypeId;
    });
  }

  ngOnInit(): void {
    this.form.columns = this.initialColumns ?? 2;
    this.entitySelectors = this.stateService.getEntitySelectors();
    if (this.initialTiles) {
      this.form.tiles = this.initialTiles.map((t, i) => ({
        id: t.id || `tile-${i}`,
        label: t.label,
        prefix: t.prefix ?? '',
        suffix: t.suffix ?? '',
        color: t.color ?? 'default',
        size: t.size ?? 'normal',
        sourceType: t.persistentQuerySource ? 'persistentQuery' : t.entitySource ? 'entity' : 'aggregation',
        rtId: t.entitySource?.rtId ?? '',
        ckTypeId: t.entitySource?.ckTypeId ?? t.aggregationSource?.ckTypeId ?? '',
        attributePath: t.entitySource?.attributePath ?? '',
        aggregation: t.aggregationSource?.aggregation ?? 'count',
        aggAttribute: t.aggregationSource?.attribute ?? '',
        persistentQuerySource: t.persistentQuerySource,
        localizedTexts: localizedItemTexts(t)
      }));
    }
  }

  addTile(): void {
    this.form.tiles.push({
      id: `tile-${Date.now()}`,
      label: '', prefix: '', suffix: '',
      color: 'default', size: 'normal',
      sourceType: 'entity',
      rtId: '', ckTypeId: '', attributePath: '',
      aggregation: 'count', aggAttribute: ''
    });
  }

  removeTile(index: number): void {
    this.form.tiles.splice(index, 1);
  }

  onSave(): void {
    const tiles: SummaryCardTile[] = this.form.tiles.map(t => {
      const tile: SummaryCardTile = {
        id: t.id,
        label: t.label,
        prefix: t.prefix || undefined,
        suffix: t.suffix || undefined,
        color: (t.color as SummaryCardTile['color']) || undefined,
        size: (t.size as SummaryCardTile['size']) || undefined,
        ...t.localizedTexts
      };

      if (t.sourceType === 'persistentQuery') {
        tile.persistentQuerySource = t.persistentQuerySource;
      } else if (t.sourceType === 'entity') {
        tile.entitySource = { rtId: t.rtId, ckTypeId: t.ckTypeId, attributePath: t.attributePath };
      } else {
        tile.aggregationSource = {
          ckTypeId: t.ckTypeId,
          aggregation: t.aggregation as 'count',
          attribute: t.aggAttribute || undefined
        };
      }
      return tile;
    });

    this.windowRef.close({
      ckTypeId: '',
      columns: this.form.columns,
      tiles
    } as SummaryCardConfigResult);
  }

  onCancel(): void {
    this.windowRef.close();
  }
}
