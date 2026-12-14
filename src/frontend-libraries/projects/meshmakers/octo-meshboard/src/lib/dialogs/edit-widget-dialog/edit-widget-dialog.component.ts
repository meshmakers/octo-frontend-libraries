import { Component, EventEmitter, Input, Output, OnInit, ChangeDetectionStrategy, Signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DialogModule } from '@progress/kendo-angular-dialog';
import { InputsModule } from '@progress/kendo-angular-inputs';
import { ButtonsModule } from '@progress/kendo-angular-buttons';
import { DropDownsModule } from '@progress/kendo-angular-dropdowns';
import { MeshBoardGridService } from '../../services/meshboard-grid.service';
import { AnyWidgetConfig, WidgetZone } from '../../models/meshboard.models';
import { MmDialogActionsDirective } from '@meshmakers/shared-ui';
import { injectMeshBoardTexts } from '../../texts/meshboard-texts';

/** Translation area of the edit-widget dialog: keys `MM.OCTO_MESHBOARD.EDIT_WIDGET_DIALOG.<member>`. */
export const EDIT_WIDGET_DIALOG_I18N_AREA = 'EDIT_WIDGET_DIALOG';
/** English defaults of the edit-widget dialog texts (mirrored in i18n/en.json). */
export const DEFAULT_EDIT_WIDGET_DIALOG_MESSAGES = {
  dialogTitle: 'Edit Widget',
  title: 'Title',
  titlePlaceholder: 'Enter widget title',
  zone: 'Zone',
  zoneGrid: 'Grid',
  zoneBanner: 'Banner',
  column: 'Column',
  row: 'Row',
  width: 'Width (columns)',
  height: 'Height (rows)',
  bannerHint: 'Banner widgets are rendered as a full-width stack above the grid.',
  chromeless: 'Hide title bar and border in view mode',
  cancel: 'Cancel',
  save: 'Save',
  overlapError: 'Position overlaps with another widget. Please choose a different position.',
  outOfBoundsError: 'Widget extends beyond the grid. Reduce column or width.',
};

/** A validation error of the dialog; its text follows the language. */
type EditWidgetError = '' | 'overlap' | 'outOfBounds';

export interface WidgetPositionUpdate {
  id: string;
  title: string;
  col: number;
  row: number;
  colSpan: number;
  rowSpan: number;
  chromeless?: boolean;
  zone?: WidgetZone;
}

interface ZoneOption {
  text: string;
  value: WidgetZone;
}

@Component({
  selector: 'mm-edit-widget-dialog',
  standalone: true,
  imports: [
    MmDialogActionsDirective,
    CommonModule,
    FormsModule,
    DialogModule,
    InputsModule,
    ButtonsModule,
    DropDownsModule
  ],
  template: `
    <kendo-dialog
      [title]="texts().dialogTitle"
      [minWidth]="350"
      [width]="400"
      (close)="onCancel()">

      <div class="edit-widget-form">
        <div class="form-field">
          <label for="editWidgetTitle">{{ texts().title }}</label>
          <kendo-textbox
            id="editWidgetTitle"
            [(ngModel)]="form.title"
            [placeholder]="texts().titlePlaceholder">
          </kendo-textbox>
        </div>

        <div class="form-field">
          <label for="editWidgetZone">{{ texts().zone }}</label>
          <kendo-dropdownlist
            id="editWidgetZone"
            [data]="zoneOptions()"
            textField="text"
            valueField="value"
            [value]="selectedZoneOption"
            (valueChange)="onZoneChange($event)">
            <ng-template kendoDropDownListValueTemplate let-dataItem>{{ dataItem?.text }}</ng-template>
          </kendo-dropdownlist>
        </div>

        @if (form.zone !== 'banner') {
          <div class="form-row">
            <div class="form-field">
              <label for="editWidgetCol">{{ texts().column }}</label>
              <kendo-numerictextbox
                id="editWidgetCol"
                [(value)]="form.col"
                [min]="1"
                [max]="maxColumns"
                [decimals]="0"
                [format]="'n0'">
              </kendo-numerictextbox>
            </div>
            <div class="form-field">
              <label for="editWidgetRow">{{ texts().row }}</label>
              <kendo-numerictextbox
                id="editWidgetRow"
                [(value)]="form.row"
                [min]="1"
                [decimals]="0"
                [format]="'n0'">
              </kendo-numerictextbox>
            </div>
          </div>

          <div class="form-row">
            <div class="form-field">
              <label for="editWidgetColSpan">{{ texts().width }}</label>
              <kendo-numerictextbox
                id="editWidgetColSpan"
                [(value)]="form.colSpan"
                [min]="1"
                [max]="maxColumns"
                [decimals]="0"
                [format]="'n0'">
              </kendo-numerictextbox>
            </div>
            <div class="form-field">
              <label for="editWidgetRowSpan">{{ texts().height }}</label>
              <kendo-numerictextbox
                id="editWidgetRowSpan"
                [(value)]="form.rowSpan"
                [min]="1"
                [decimals]="0"
                [format]="'n0'">
              </kendo-numerictextbox>
            </div>
          </div>
        } @else {
          <div class="form-hint">
            {{ texts().bannerHint }}
          </div>
        }

        <div class="form-field form-field-checkbox">
          <input type="checkbox" id="editWidgetChromeless" [(ngModel)]="form.chromeless" />
          <label for="editWidgetChromeless">{{ texts().chromeless }}</label>
        </div>

        @if (error) {
          <div class="form-error">{{ errorText }}</div>
        }
      </div>

      <kendo-dialog-actions class="mm-dialog-actions">
        <button kendoButton fillMode="flat" (click)="onCancel()">{{ texts().cancel }}</button>
        <button
          kendoButton
          themeColor="primary"
          (click)="onSave()">
          {{ texts().save }}
        </button>
      </kendo-dialog-actions>

    </kendo-dialog>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .edit-widget-form {
      display: flex;
      flex-direction: column;
      gap: 16px;
      padding: 8px 0;
    }

    .form-field {
      display: flex;
      flex-direction: column;
      gap: 4px;

      label {
        font-weight: 500;
        font-size: 0.875rem;
        color: var(--kendo-color-on-app-surface, #212529);
      }
    }

    .form-row {
      display: flex;
      gap: 16px;

      .form-field {
        flex: 1;
      }
    }

    .form-field-checkbox {
      flex-direction: row;
      align-items: center;
      gap: 8px;

      label {
        font-weight: 400;
      }
    }

    .form-hint {
      font-size: 0.8rem;
      opacity: 0.7;
      padding: 8px 12px;
      border-left: 3px solid var(--kendo-color-primary, #0d6efd);
      background: var(--kendo-color-surface-alt, rgba(0, 0, 0, 0.05));
      border-radius: 2px;
    }

    .form-error {
      color: var(--kendo-color-error, #dc3545);
      font-size: 0.875rem;
      padding: 8px;
      background: var(--kendo-color-error-subtle, rgba(220, 53, 69, 0.1));
      border-radius: 4px;
    }
  `]
})
export class EditWidgetDialogComponent implements OnInit {
  @Input() widget!: AnyWidgetConfig;
  @Input() widgets: AnyWidgetConfig[] = [];
  @Input() maxColumns = 6;
  @Input() gridService!: MeshBoardGridService;

  @Output() save = new EventEmitter<WidgetPositionUpdate>();
  @Output() cancelled = new EventEmitter<void>();

  protected readonly texts: Signal<typeof DEFAULT_EDIT_WIDGET_DIALOG_MESSAGES>;

  /** Zone options; their texts follow a language switch, the selected zone stays. */
  readonly zoneOptions: Signal<ZoneOption[]>;

  constructor() {
    this.texts = injectMeshBoardTexts(EDIT_WIDGET_DIALOG_I18N_AREA, DEFAULT_EDIT_WIDGET_DIALOG_MESSAGES);
    this.zoneOptions = computed(() => [
      { text: this.texts().zoneGrid, value: 'grid' },
      { text: this.texts().zoneBanner, value: 'banner' }
    ]);
  }

  /** The option of the current zone (in the current language). */
  get selectedZoneOption(): ZoneOption {
    const options = this.zoneOptions();
    return options.find(o => o.value === (this.form.zone ?? 'grid')) ?? options[0];
  }

  form: WidgetPositionUpdate = {
    id: '',
    title: '',
    col: 1,
    row: 1,
    colSpan: 1,
    rowSpan: 1
  };

  error: EditWidgetError = '';

  /** The text of the current validation error in the current language. */
  get errorText(): string {
    switch (this.error) {
      case 'overlap':
        return this.texts().overlapError;
      case 'outOfBounds':
        return this.texts().outOfBoundsError;
      default:
        return '';
    }
  }

  ngOnInit(): void {
    const zone = this.widget.zone ?? 'grid';
    this.form = {
      id: this.widget.id,
      title: this.widget.title,
      col: this.widget.col,
      row: this.widget.row,
      colSpan: this.widget.colSpan,
      rowSpan: this.widget.rowSpan,
      chromeless: this.widget.chromeless ?? false,
      zone
    };
  }

  onZoneChange(option: ZoneOption): void {
    this.form.zone = option.value;
    this.error = '';
  }

  onSave(): void {
    // Skip grid validation for banner zone widgets
    if (this.form.zone !== 'banner') {
      // Validate: check for overlaps
      const wouldOverlap = this.gridService.wouldCauseOverlap(
        this.widgets,
        this.form.id,
        this.form.col,
        this.form.row,
        this.form.colSpan,
        this.form.rowSpan
      );

      if (wouldOverlap) {
        this.error = 'overlap';
        return;
      }

      // Validate: check bounds
      if (this.gridService.isOutOfBounds(this.form.col, this.form.colSpan, this.maxColumns)) {
        this.error = 'outOfBounds';
        return;
      }
    }

    this.save.emit(this.form);
  }

  onCancel(): void {
    this.cancelled.emit();
  }
}
