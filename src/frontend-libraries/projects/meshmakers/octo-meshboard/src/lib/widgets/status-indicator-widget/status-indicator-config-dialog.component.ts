import { Component, Input, OnInit, inject, ChangeDetectionStrategy, Signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { WindowRef } from '@progress/kendo-angular-dialog';
import { ButtonsModule } from '@progress/kendo-angular-buttons';
import { InputsModule } from '@progress/kendo-angular-inputs';
import { DropDownsModule } from '@progress/kendo-angular-dropdowns';
import { WidgetConfigResult } from '../../services/widget-registry.service';
import { ServiceCallDataSource } from '../../models/meshboard.models';
import { injectMeshBoardTexts } from '../../texts/meshboard-texts';

/** Translation area of the status indicator configuration dialog: keys `MM.OCTO_MESHBOARD.STATUS_INDICATOR_CONFIG.<member>`. */
export const STATUS_INDICATOR_CONFIG_I18N_AREA = 'STATUS_INDICATOR_CONFIG';
/** English defaults of the status indicator configuration dialog texts (mirrored in i18n/en.json). */
export const DEFAULT_STATUS_INDICATOR_CONFIG_MESSAGES = {
  checkType: 'Check Type',
  checkTypeHint: 'Select what to check for status.',
  callTypeModelAvailable: 'Model Available',
  callTypeHealthCheck: 'Health Check',
  modelName: 'Model Name',
  modelNamePlaceholder: 'e.g., System.Communication',
  modelNameHint: 'The Construction Kit model to check for availability.',
  serviceType: 'Service Type',
  serviceTypeHint: 'Select the service to check.',
  serviceIdentity: 'Identity Service',
  serviceAssetRepository: 'Asset Repository',
  serviceBot: 'Bot Service',
  serviceCommunicationController: 'Communication Controller',
  serviceMeshAdapter: 'Mesh Adapter',
  labelsSection: 'Labels',
  trueLabel: 'True Label',
  falseLabel: 'False Label',
  colorsSection: 'Colors',
  trueColor: 'True Color',
  falseColor: 'False Color',
  cancel: 'Cancel',
  save: 'Save',
};

export interface StatusIndicatorConfigResult extends WidgetConfigResult {
  ckTypeId: string;
  callType: ServiceCallDataSource['callType'];
  modelName?: string;
  serviceType?: ServiceCallDataSource['serviceType'];
  trueLabel?: string;
  falseLabel?: string;
  trueColor?: string;
  falseColor?: string;
}

interface CallTypeOption {
  value: ServiceCallDataSource['callType'];
  label: string;
}

interface ServiceTypeOption {
  value: ServiceCallDataSource['serviceType'];
  label: string;
}

@Component({
  selector: 'mm-status-indicator-config-dialog',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ButtonsModule,
    InputsModule,
    DropDownsModule
  ],
  template: `
    <div class="config-container">

      <div class="config-form">
        <!-- Check Type Selection -->
        <div class="form-field">
          <label>{{ texts().checkType }} <span class="required">*</span></label>
          <kendo-dropdownlist
            [data]="callTypeOptions()"
            textField="label"
            valueField="value"
            [valuePrimitive]="true"
            [(ngModel)]="form.callType"
            (valueChange)="onCallTypeChange($event)">
            <ng-template kendoDropDownListValueTemplate let-dataItem>{{ dataItem?.label }}</ng-template>
          </kendo-dropdownlist>
          <p class="field-hint">{{ texts().checkTypeHint }}</p>
        </div>

        <!-- Model Name (for modelAvailable) -->
        @if (form.callType === 'modelAvailable') {
          <div class="form-field">
            <label>{{ texts().modelName }} <span class="required">*</span></label>
            <kendo-textbox
              [(ngModel)]="form.modelName"
              [placeholder]="texts().modelNamePlaceholder">
            </kendo-textbox>
            <p class="field-hint">{{ texts().modelNameHint }}</p>
          </div>
        }

        <!-- Service Type (for healthCheck) -->
        @if (form.callType === 'healthCheck') {
          <div class="form-field">
            <label>{{ texts().serviceType }} <span class="required">*</span></label>
            <kendo-dropdownlist
              [data]="serviceTypeOptions()"
              textField="label"
              valueField="value"
              [valuePrimitive]="true"
              [(ngModel)]="form.serviceType">
              <ng-template kendoDropDownListValueTemplate let-dataItem>{{ dataItem?.label }}</ng-template>
            </kendo-dropdownlist>
            <p class="field-hint">{{ texts().serviceTypeHint }}</p>
          </div>
        }

        <!-- Display Options -->
        <div class="form-section">
          <h4>{{ texts().labelsSection }}</h4>

          <div class="form-row">
            <div class="form-field flex-1">
              <label>{{ texts().trueLabel }}</label>
              <kendo-textbox
                [(ngModel)]="form.trueLabel"
                placeholder="ENABLED">
              </kendo-textbox>
            </div>
            <div class="form-field flex-1">
              <label>{{ texts().falseLabel }}</label>
              <kendo-textbox
                [(ngModel)]="form.falseLabel"
                placeholder="DISABLED">
              </kendo-textbox>
            </div>
          </div>
        </div>

        <div class="form-section">
          <h4>{{ texts().colorsSection }}</h4>

          <div class="form-row">
            <div class="form-field flex-1">
              <label>{{ texts().trueColor }}</label>
              <kendo-colorpicker
                [(ngModel)]="form.trueColor"
                [format]="'hex'"
                [view]="'palette'">
              </kendo-colorpicker>
            </div>
            <div class="form-field flex-1">
              <label>{{ texts().falseColor }}</label>
              <kendo-colorpicker
                [(ngModel)]="form.falseColor"
                [format]="'hex'"
                [view]="'palette'">
              </kendo-colorpicker>
            </div>
          </div>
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
      flex: 1;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 20px;
      padding: 16px;
    }

    .form-field {
      display: flex;
      flex-direction: column;
      gap: 6px;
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

    .form-row {
      display: flex;
      gap: 16px;
    }

    .required {
      color: var(--kendo-color-error, #dc3545);
    }
  `]
})
export class StatusIndicatorConfigDialogComponent implements OnInit {
  private readonly windowRef = inject(WindowRef);

  /** Dialog texts in the host language; they follow a language switch. */
  protected readonly texts: Signal<typeof DEFAULT_STATUS_INDICATOR_CONFIG_MESSAGES>;
  /** Check type options; labels follow a language switch. */
  readonly callTypeOptions: Signal<CallTypeOption[]>;
  /** Service options; labels follow a language switch. */
  readonly serviceTypeOptions: Signal<ServiceTypeOption[]>;

  constructor() {
    this.texts = injectMeshBoardTexts(STATUS_INDICATOR_CONFIG_I18N_AREA, DEFAULT_STATUS_INDICATOR_CONFIG_MESSAGES);
    this.callTypeOptions = computed<CallTypeOption[]>(() => {
      const t = this.texts();
      return [
        { value: 'modelAvailable', label: t.callTypeModelAvailable },
        { value: 'healthCheck', label: t.callTypeHealthCheck }
      ];
    });
    this.serviceTypeOptions = computed<ServiceTypeOption[]>(() => {
      const t = this.texts();
      return [
        { value: 'identity', label: t.serviceIdentity },
        { value: 'asset-repository', label: t.serviceAssetRepository },
        { value: 'bot', label: t.serviceBot },
        { value: 'communication-controller', label: t.serviceCommunicationController },
        { value: 'mesh-adapter', label: t.serviceMeshAdapter }
      ];
    });
  }

  @Input() initialCallType?: ServiceCallDataSource['callType'];
  @Input() initialModelName?: string;
  @Input() initialServiceType?: ServiceCallDataSource['serviceType'];
  @Input() initialTrueLabel?: string;
  @Input() initialFalseLabel?: string;
  @Input() initialTrueColor?: string;
  @Input() initialFalseColor?: string;


  form = {
    callType: 'modelAvailable' as ServiceCallDataSource['callType'],
    modelName: '',
    serviceType: 'identity' as ServiceCallDataSource['serviceType'],
    trueLabel: 'ENABLED',
    falseLabel: 'DISABLED',
    trueColor: '#10b981',
    falseColor: '#ef4444'
  };

  get isValid(): boolean {
    if (!this.form.callType) return false;
    if (this.form.callType === 'modelAvailable' && !this.form.modelName?.trim()) return false;
    if (this.form.callType === 'healthCheck' && !this.form.serviceType) return false;
    return true;
  }

  ngOnInit(): void {
    this.form.callType = this.initialCallType ?? 'modelAvailable';
    this.form.modelName = this.initialModelName ?? '';
    this.form.serviceType = this.initialServiceType ?? 'identity';
    this.form.trueLabel = this.initialTrueLabel ?? 'ENABLED';
    this.form.falseLabel = this.initialFalseLabel ?? 'DISABLED';
    this.form.trueColor = this.initialTrueColor ?? '#10b981';
    this.form.falseColor = this.initialFalseColor ?? '#ef4444';
  }

  onCallTypeChange(callType: ServiceCallDataSource['callType']): void {
    this.form.callType = callType;
  }

  onSave(): void {
    this.windowRef.close({
      ckTypeId: '',
      callType: this.form.callType,
      modelName: this.form.callType === 'modelAvailable' ? this.form.modelName : undefined,
      serviceType: this.form.callType === 'healthCheck' ? this.form.serviceType : undefined,
      trueLabel: this.form.trueLabel || undefined,
      falseLabel: this.form.falseLabel || undefined,
      trueColor: this.form.trueColor || undefined,
      falseColor: this.form.falseColor || undefined
    });
  }

  onCancel(): void {
    this.windowRef.close();
  }
}
