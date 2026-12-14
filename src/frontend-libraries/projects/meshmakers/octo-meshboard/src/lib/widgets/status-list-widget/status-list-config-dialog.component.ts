import { Component, Input, OnInit, inject, ChangeDetectionStrategy, Signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { WindowRef } from '@progress/kendo-angular-dialog';
import { ButtonsModule } from '@progress/kendo-angular-buttons';
import { InputsModule } from '@progress/kendo-angular-inputs';
import { WidgetConfigResult } from '../../services/widget-registry.service';
import { ItemLocalizedTexts, localizedItemTexts } from '../../utils/meshboard-language';
import { injectMeshBoardTexts } from '../../texts/meshboard-texts';

/** Translation area of the status list configuration dialog: keys `MM.OCTO_MESHBOARD.STATUS_LIST_CONFIG.<member>`. */
export const STATUS_LIST_CONFIG_I18N_AREA = 'STATUS_LIST_CONFIG';
/** English defaults of the status list configuration dialog texts (mirrored in i18n/en.json). */
export const DEFAULT_STATUS_LIST_CONFIG_MESSAGES = {
  entityType: 'Entity Type',
  entityTypePlaceholder: 'e.g. System.Communication/Adapter',
  entityTypeHint: 'Full CK type ID',
  labelField: 'Label Field',
  labelFieldPlaceholder: 'e.g. name',
  labelFieldHint: 'Attribute name for the item label',
  statusField: 'Status Field',
  statusFieldPlaceholder: 'e.g. complianceStatus',
  statusFieldHint: 'Attribute name for the status value (enum)',
  statusColorsSection: 'Status Colors',
  statusColorsHint: 'Map status values to badge colors and labels.',
  statusValuePlaceholder: 'Status value',
  badgeLabelPlaceholder: 'Badge label',
  remove: 'Remove',
  addStatusColor: '+ Add Status Color',
  cancel: 'Cancel',
  save: 'Save',
};

export interface StatusListConfigResult extends WidgetConfigResult {
  ckTypeId: string;
  labelField: string;
  statusField: string;
  statusColors?: Record<string, { color: string; label?: string; labels?: Record<string, string> }>;
}

@Component({
  selector: 'mm-status-list-config-dialog',
  standalone: true,
  imports: [CommonModule, FormsModule, ButtonsModule, InputsModule],
  template: `
    <div class="config-container">
      <div class="config-form">
        <div class="form-field">
          <label>{{ texts().entityType }} <span class="required">*</span></label>
          <kendo-textbox [(ngModel)]="form.ckTypeId" [placeholder]="texts().entityTypePlaceholder"></kendo-textbox>
          <p class="field-hint">{{ texts().entityTypeHint }}</p>
        </div>

        <div class="form-field">
          <label>{{ texts().labelField }} <span class="required">*</span></label>
          <kendo-textbox [(ngModel)]="form.labelField" [placeholder]="texts().labelFieldPlaceholder"></kendo-textbox>
          <p class="field-hint">{{ texts().labelFieldHint }}</p>
        </div>

        <div class="form-field">
          <label>{{ texts().statusField }} <span class="required">*</span></label>
          <kendo-textbox [(ngModel)]="form.statusField" [placeholder]="texts().statusFieldPlaceholder"></kendo-textbox>
          <p class="field-hint">{{ texts().statusFieldHint }}</p>
        </div>

        <div class="form-section">
          <h4>{{ texts().statusColorsSection }}</h4>
          <p class="field-hint">{{ texts().statusColorsHint }}</p>
          @for (entry of statusColorEntries; track $index) {
            <div class="color-row">
              <kendo-textbox [(ngModel)]="entry.key" [placeholder]="texts().statusValuePlaceholder" style="width: 120px;"></kendo-textbox>
              <kendo-textbox [(ngModel)]="entry.color" placeholder="#10b981" style="width: 100px;"></kendo-textbox>
              <kendo-textbox [(ngModel)]="entry.label" [placeholder]="texts().badgeLabelPlaceholder" style="flex: 1;"></kendo-textbox>
              <button kendoButton fillMode="flat" (click)="removeStatusColor($index)">{{ texts().remove }}</button>
            </div>
          }
          <button kendoButton fillMode="flat" (click)="addStatusColor()">{{ texts().addStatusColor }}</button>
        </div>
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
    .required { color: var(--kendo-color-error, #dc3545); }
    .field-hint { margin: 0; font-size: 0.8rem; color: var(--kendo-color-subtle, #6c757d); }
    .form-section { margin-top: 8px; }
    .form-section h4 { margin: 0 0 4px 0; font-size: 0.95rem; font-weight: 600; }
    .color-row { display: flex; gap: 8px; align-items: center; margin-bottom: 8px; }
  `]
})
export class StatusListConfigDialogComponent implements OnInit {
  private readonly windowRef = inject(WindowRef);

  /** Dialog texts in the host language; they follow a language switch. */
  protected readonly texts: Signal<typeof DEFAULT_STATUS_LIST_CONFIG_MESSAGES>;

  constructor() {
    this.texts = injectMeshBoardTexts(STATUS_LIST_CONFIG_I18N_AREA, DEFAULT_STATUS_LIST_CONFIG_MESSAGES);
  }

  @Input() initialCkTypeId?: string;
  @Input() initialLabelField?: string;
  @Input() initialStatusField?: string;
  @Input() initialStatusColors?: Record<string, { color: string; label?: string; labels?: Record<string, string> }>;

  form = {
    ckTypeId: '',
    labelField: '',
    statusField: ''
  };

  statusColorEntries: { key: string; color: string; label: string; localizedTexts?: ItemLocalizedTexts }[] = [];

  get isValid(): boolean {
    return !!this.form.ckTypeId && !!this.form.labelField && !!this.form.statusField;
  }

  ngOnInit(): void {
    this.form.ckTypeId = this.initialCkTypeId ?? '';
    this.form.labelField = this.initialLabelField ?? '';
    this.form.statusField = this.initialStatusField ?? '';

    if (this.initialStatusColors) {
      this.statusColorEntries = Object.entries(this.initialStatusColors).map(([key, val]) => ({
        key,
        color: val.color,
        label: val.label ?? '',
        localizedTexts: localizedItemTexts(val)
      }));
    }
  }

  addStatusColor(): void {
    this.statusColorEntries.push({ key: '', color: '#10b981', label: '' });
  }

  removeStatusColor(index: number): void {
    this.statusColorEntries.splice(index, 1);
  }

  onSave(): void {
    const statusColors: Record<string, { color: string; label?: string; labels?: Record<string, string> }> = {};
    for (const entry of this.statusColorEntries) {
      if (entry.key) {
        statusColors[entry.key] = {
          color: entry.color,
          label: entry.label || undefined,
          ...(entry.localizedTexts?.labels !== undefined ? { labels: entry.localizedTexts.labels } : {})
        };
      }
    }

    this.windowRef.close({
      ckTypeId: this.form.ckTypeId,
      labelField: this.form.labelField,
      statusField: this.form.statusField,
      statusColors: Object.keys(statusColors).length > 0 ? statusColors : undefined
    } as StatusListConfigResult);
  }

  onCancel(): void {
    this.windowRef.close();
  }
}
