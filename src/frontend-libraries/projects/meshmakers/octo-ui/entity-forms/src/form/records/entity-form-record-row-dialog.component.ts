import { formatDate } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, untracked } from '@angular/core';
import { injectMmFormatLocale } from '@meshmakers/shared-ui';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { DialogRef } from '@progress/kendo-angular-dialog';
import { ButtonsModule } from '@progress/kendo-angular-buttons';
import { InputsModule } from '@progress/kendo-angular-inputs';
import { DateInputsModule } from '@progress/kendo-angular-dateinputs';
import { DropDownsModule } from '@progress/kendo-angular-dropdowns';
import type { CkRecordInfo } from '../../models/entity-form.models';
import { EntityFormsMessages, injectEntityFormsMessages, secretStatusLabelsOf } from '../../entity-forms.messages';
import { injectCkLabels } from '../../ck-labels/ck-labels';
import {
  buildRecordFieldModels,
  buildRow,
  formatRecordCell,
  formatRecordSecretCell,
  RecordFieldModel,
  recordCellTitle,
  recordSecretState,
  toControlValue
} from './entity-form-record-row';

/**
 * Row editor of `mm-entity-form-records-field`. Fields are generated from the record's CK
 * attributes with the auto-editor rules; every sub-field is optional (see
 * `buildRecordFieldModels`). Nested RECORD / RECORD_ARRAY sub-fields and unsupported value types
 * are shown read-only and their values are passed through unchanged.
 *
 * SECRET members (AB#5528, handover §2) show the set / not-set badge and a write-only input: a
 * typed value replaces the member, an empty input keeps the stored value — the server carries it
 * over from the stored element with the same record key (changing the key therefore drops it).
 * Read-only users see the badge only.
 *
 * Closes its `DialogRef` with the resulting flat camelCase row, or with `undefined` on cancel.
 */
@Component({
  selector: 'mm-entity-form-record-row-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ButtonsModule, InputsModule, DateInputsModule, DropDownsModule],
  template: `
    <form class="mm-efr-dialog" [formGroup]="form()" (ngSubmit)="onApply()">
      @for (field of fields(); track field.attributeName) {
        <div class="mm-efr-field" [attr.data-attribute]="field.attributeName">
          <label class="mm-efr-label" [attr.for]="'efr-' + field.attributeName">{{ field.label }}</label>
          @switch (field.editor) {
            @case ('text') {
              <kendo-textbox [id]="'efr-' + field.attributeName" [formControlName]="field.attributeName"></kendo-textbox>
            }
            @case ('number') {
              <kendo-numerictextbox [id]="'efr-' + field.attributeName" [formControlName]="field.attributeName"
                                    [spinners]="false" format="#.##########"></kendo-numerictextbox>
            }
            @case ('toggle') {
              <kendo-switch [id]="'efr-' + field.attributeName" [formControlName]="field.attributeName"></kendo-switch>
            }
            @case ('datetime') {
              <kendo-datetimepicker [id]="'efr-' + field.attributeName" [formControlName]="field.attributeName"></kendo-datetimepicker>
            }
            @case ('enum') {
              <kendo-dropdownlist [id]="'efr-' + field.attributeName" [formControlName]="field.attributeName"
                                  [data]="field.enumOptions ?? []" textField="name" valueField="key"
                                  [valuePrimitive]="true" [defaultItem]="enumDefaultItem()">
                <ng-template kendoDropDownListItemTemplate let-item>
                  <span class="mm-efr-enum-option" [attr.title]="item.key === null ? null : (item.value ?? item.name)">{{ item.name }}</span>
                </ng-template>
                <ng-template kendoDropDownListValueTemplate let-item>
                  <span class="mm-efr-enum-option" [attr.title]="item?.key === null || item?.key === undefined ? null : (item.value ?? item.name)">{{ item?.name }}</span>
                </ng-template>
              </kendo-dropdownlist>
            }
            @case ('chips') {
              <kendo-multiselect [id]="'efr-' + field.attributeName" [formControlName]="field.attributeName"
                                 [data]="[]" [allowCustom]="true" [placeholder]="msg().chipsPlaceholder"></kendo-multiselect>
            }
            @case ('secret') {
              <div class="mm-efr-secret">
                <span class="mm-efr-secret-badge" [attr.data-secret-state]="secretStateKey(field)">{{ secretBadge(field) }}</span>
                @if (!readOnly()) {
                  @if (secretWritesDisabled()) {
                    <span class="mm-efr-hint" data-secret-writes-disabled>{{ msg().secretWritesDisabled }}</span>
                  }
                  <kendo-textbox [id]="'efr-' + field.attributeName" [formControlName]="field.attributeName" type="password"
                                 [placeholder]="secretPlaceholder(field)"
                                 [inputAttributes]="{ autocomplete: 'new-password', spellcheck: 'false' }"></kendo-textbox>
                }
              </div>
            }
            @default {
              <div class="mm-efr-readonly" [id]="'efr-' + field.attributeName">
                <span class="mm-efr-readonly-value" [attr.title]="displayTitle(field)">{{ display(field) }}</span>
                <span class="mm-efr-hint">{{ field.editor === 'nested' ? msg().nestedRecordReadOnly : msg().unsupportedEditor }}</span>
              </div>
            }
          }
          @if (field.description) {
            <small class="mm-efr-help">{{ field.description }}</small>
          }
        </div>
      }
      <div class="mm-dialog-actions">
        <button kendoButton type="button" (click)="onCancel()">{{ msg().cancel }}</button>
        @if (!readOnly()) {
          <button kendoButton type="submit" themeColor="primary">{{ msg().apply }}</button>
        }
      </div>
    </form>
  `,
  styles: [`
    :host { display: block; }
    .mm-efr-dialog { display: flex; flex-direction: column; gap: 12px; min-width: 320px; }
    .mm-efr-field { display: flex; flex-direction: column; gap: 4px; }
    .mm-efr-label { font-weight: 500; color: var(--theme-text-primary, inherit); }
    .mm-efr-help, .mm-efr-hint { color: var(--theme-text-secondary, inherit); font-size: 0.85em; }
    .mm-efr-readonly { display: flex; flex-direction: column; gap: 2px; padding: 4px 0; }
    .mm-efr-readonly-value { font-family: monospace; word-break: break-all; }
    .mm-efr-secret { display: flex; flex-direction: column; gap: 4px; }
    .mm-efr-secret-badge { align-self: flex-start; font-size: 0.8em; padding: 0 8px; border-radius: 8px;
      background: var(--theme-bg-subtle, rgba(127, 127, 127, 0.15)); color: var(--theme-text-secondary, inherit); }
  `]
})
export class EntityFormRecordRowDialogComponent {
  private readonly dialogRef = inject(DialogRef, { optional: true });
  /** Locale of dates: the host's `MM_FORMAT_LOCALE`, else `LOCALE_ID` (AB#11195). */
  private readonly locale = injectMmFormatLocale();

  /** CK metadata of the record; set by the opener (`ComponentRef.setInput`). */
  readonly record = input<CkRecordInfo | null>(null);
  /** Row being edited; `null` adds a new row. */
  readonly row = input<Record<string, unknown> | null>(null);
  readonly readOnly = input(false);
  /** No key ring (Q17): SECRET members keep their stored value; the input is disabled with a hint. */
  readonly secretWritesDisabled = input(false);
  readonly messages = input<Partial<EntityFormsMessages>>({});

  private readonly resolveMessages = injectEntityFormsMessages();
  protected readonly msg = computed(() => this.resolveMessages(this.messages()));
  /** System CK labels (AB#6082 M7): field labels and enum options like the normal fields, in the current language. */
  private readonly ckLabels = injectCkLabels();
  protected readonly fields = computed<RecordFieldModel[]>(() =>
    buildRecordFieldModels(this.record()?.attributes ?? [], { labels: this.ckLabels, ckRecordId: this.record()?.ckRecordId }));
  /**
   * Field identities: the controls are rebuilt only when these change, so a language switch (new labels,
   * same fields) keeps unsaved input.
   */
  private readonly fieldShape = computed(
    () => this.fields().map(f => `${f.attributeName}:${f.editor}:${f.readOnly}`).join('|'),
  );
  protected readonly enumDefaultItem = computed(() => ({ key: null, name: this.msg().enumPlaceholder }));

  /** Rebuilt whenever the record metadata, the row or the read-only state changes. */
  readonly form = computed(() => {
    this.fieldShape();
    const fields = untracked(() => this.fields());
    return this.buildForm(fields, this.row(), this.readOnly(), this.secretWritesDisabled());
  });

  /** The row resulting from the current form state (original keys preserved). */
  result(): Record<string, unknown> {
    return buildRow(this.fields(), this.row(), this.form().getRawValue());
  }

  /** Badge of a SECRET member: the shared status wording, or "new value" for a typed one. */
  protected secretBadge(field: RecordFieldModel): string {
    const m = this.msg();
    return formatRecordSecretCell(this.row()?.[field.attributeName], secretStatusLabelsOf(m), m.secretRecordMemberNewValue,
      (date) => formatDate(date, 'medium', this.locale()));
  }

  protected secretStateKey(field: RecordFieldModel): string {
    const state = recordSecretState(this.row()?.[field.attributeName]);
    return !state ? 'new' : state.keyMissing ? 'keyMissing' : state.isSet ? 'set' : 'notSet';
  }

  protected secretPlaceholder(field: RecordFieldModel): string {
    const state = recordSecretState(this.row()?.[field.attributeName]);
    return state && (state.isSet || state.keyMissing) ? this.msg().secretRecordMemberKeep : this.msg().secretNotSetPlaceholder;
  }

  protected display(field: RecordFieldModel): string {
    return formatRecordCell(this.row()?.[field.attributeName], field.enumOptions);
  }

  /** Tooltip of a read-only value: the CK value name behind an enum label (AB#6082 M7). */
  protected displayTitle(field: RecordFieldModel): string | null {
    return recordCellTitle(this.row()?.[field.attributeName], field.enumOptions);
  }

  protected onApply(): void {
    if (this.readOnly()) {
      this.onCancel();
      return;
    }
    this.dialogRef?.close(this.result());
  }

  protected onCancel(): void {
    this.dialogRef?.close(undefined);
  }

  private buildForm(
    fields: RecordFieldModel[],
    row: Record<string, unknown> | null,
    readOnly: boolean,
    secretWritesDisabled = false
  ): FormGroup<Record<string, FormControl<unknown>>> {
    const form = new FormGroup<Record<string, FormControl<unknown>>>({});
    for (const field of fields) {
      if (field.readOnly) {
        continue;
      }
      const control = new FormControl<unknown>(toControlValue(field, row?.[field.attributeName]));
      if (readOnly || (secretWritesDisabled && field.editor === 'secret')) {
        control.disable({ emitEvent: false });
      }
      form.addControl(field.attributeName, control, { emitEvent: false });
    }
    return form;
  }
}
