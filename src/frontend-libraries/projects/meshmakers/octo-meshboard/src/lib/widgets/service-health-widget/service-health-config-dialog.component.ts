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

/** Translation area of the service health configuration dialog: keys `MM.OCTO_MESHBOARD.SERVICE_HEALTH_CONFIG.<member>`. */
export const SERVICE_HEALTH_CONFIG_I18N_AREA = 'SERVICE_HEALTH_CONFIG';
/** English defaults of the service health configuration dialog texts (mirrored in i18n/en.json). */
export const DEFAULT_SERVICE_HEALTH_CONFIG_MESSAGES = {
  serviceType: 'Service Type',
  serviceTypeHint: 'Select the service to monitor.',
  serviceIdentity: 'Identity Service',
  serviceAssetRepository: 'Asset Repository',
  serviceBot: 'Bot Service',
  serviceCommunicationController: 'Communication Controller',
  serviceMeshAdapter: 'Mesh Adapter',
  serviceCustom: 'Custom Endpoint',
  customEndpoint: 'Custom Endpoint',
  customEndpointHint: 'The base URL for the health check (must end with /).',
  displayOptionsSection: 'Display Options',
  yes: 'Yes',
  no: 'No',
  showPulse: 'Show pulse animation when healthy',
  navigateOnClick: 'Navigate on click',
  detailRoute: 'Detail Route',
  detailRouteHint: 'The route to navigate to when clicked.',
  cancel: 'Cancel',
  save: 'Save',
};

export interface ServiceHealthConfigResult extends WidgetConfigResult {
  ckTypeId: string;
  serviceType: ServiceCallDataSource['serviceType'];
  customEndpoint?: string;
  showPulse: boolean;
  navigateOnClick: boolean;
  detailRoute?: string;
}

interface ServiceTypeOption {
  value: ServiceCallDataSource['serviceType'];
  label: string;
}

@Component({
  selector: 'mm-service-health-config-dialog',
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
        <!-- Service Type Selection -->
        <div class="form-field">
          <label>{{ texts().serviceType }} <span class="required">*</span></label>
          <kendo-dropdownlist
            [data]="serviceTypeOptions()"
            textField="label"
            valueField="value"
            [valuePrimitive]="true"
            [(ngModel)]="form.serviceType"
            (valueChange)="onServiceTypeChange($event)">
            <ng-template kendoDropDownListValueTemplate let-dataItem>{{ dataItem?.label }}</ng-template>
          </kendo-dropdownlist>
          <p class="field-hint">{{ texts().serviceTypeHint }}</p>
        </div>

        <!-- Custom Endpoint (only for custom service) -->
        @if (form.serviceType === 'custom') {
          <div class="form-field">
            <label>{{ texts().customEndpoint }} <span class="required">*</span></label>
            <kendo-textbox
              [(ngModel)]="form.customEndpoint"
              placeholder="https://example.com/api/">
            </kendo-textbox>
            <p class="field-hint">{{ texts().customEndpointHint }}</p>
          </div>
        }

        <!-- Display Options -->
        <div class="form-section">
          <h4>{{ texts().displayOptionsSection }}</h4>

          <div class="form-field">
            <kendo-switch
              [(ngModel)]="form.showPulse"
              [onLabel]="texts().yes"
              [offLabel]="texts().no">
            </kendo-switch>
            <label class="switch-label">{{ texts().showPulse }}</label>
          </div>

          <div class="form-field">
            <kendo-switch
              [(ngModel)]="form.navigateOnClick"
              [onLabel]="texts().yes"
              [offLabel]="texts().no">
            </kendo-switch>
            <label class="switch-label">{{ texts().navigateOnClick }}</label>
          </div>

          @if (form.navigateOnClick) {
            <div class="form-field">
              <label>{{ texts().detailRoute }}</label>
              <kendo-textbox
                [(ngModel)]="form.detailRoute"
                placeholder="/health/identity">
              </kendo-textbox>
              <p class="field-hint">{{ texts().detailRouteHint }}</p>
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

    .form-field label {
      font-weight: 600;
      font-size: 0.9rem;
      color: var(--kendo-color-on-app-surface, #212529);
    }

    .switch-label {
      font-weight: 400 !important;
      margin-left: 8px;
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

    .required {
      color: var(--kendo-color-error, #dc3545);
    }
  `]
})
export class ServiceHealthConfigDialogComponent implements OnInit {
  private readonly windowRef = inject(WindowRef);

  /** Dialog texts in the host language; they follow a language switch. */
  protected readonly texts: Signal<typeof DEFAULT_SERVICE_HEALTH_CONFIG_MESSAGES>;
  /** Service options; labels follow a language switch. */
  readonly serviceTypeOptions: Signal<ServiceTypeOption[]>;

  constructor() {
    this.texts = injectMeshBoardTexts(SERVICE_HEALTH_CONFIG_I18N_AREA, DEFAULT_SERVICE_HEALTH_CONFIG_MESSAGES);
    this.serviceTypeOptions = computed<ServiceTypeOption[]>(() => {
      const t = this.texts();
      return [
        { value: 'identity', label: t.serviceIdentity },
        { value: 'asset-repository', label: t.serviceAssetRepository },
        { value: 'bot', label: t.serviceBot },
        { value: 'communication-controller', label: t.serviceCommunicationController },
        { value: 'mesh-adapter', label: t.serviceMeshAdapter },
        { value: 'custom', label: t.serviceCustom }
      ];
    });
  }

  @Input() initialServiceType?: ServiceCallDataSource['serviceType'];
  @Input() initialCustomEndpoint?: string;
  @Input() initialShowPulse?: boolean;
  @Input() initialNavigateOnClick?: boolean;
  @Input() initialDetailRoute?: string;


  form = {
    serviceType: 'identity' as ServiceCallDataSource['serviceType'],
    customEndpoint: '',
    showPulse: true,
    navigateOnClick: false,
    detailRoute: ''
  };

  get isValid(): boolean {
    if (!this.form.serviceType) return false;
    if (this.form.serviceType === 'custom' && !this.form.customEndpoint?.trim()) return false;
    if (this.form.navigateOnClick && !this.form.detailRoute?.trim()) return false;
    return true;
  }

  ngOnInit(): void {
    this.form.serviceType = this.initialServiceType ?? 'identity';
    this.form.customEndpoint = this.initialCustomEndpoint ?? '';
    this.form.showPulse = this.initialShowPulse ?? true;
    this.form.navigateOnClick = this.initialNavigateOnClick ?? false;
    this.form.detailRoute = this.initialDetailRoute ?? '';
  }

  onServiceTypeChange(serviceType: ServiceCallDataSource['serviceType']): void {
    this.form.serviceType = serviceType;
    if (serviceType !== 'custom') {
      this.form.customEndpoint = '';
    }
  }

  onSave(): void {
    this.windowRef.close({
      ckTypeId: '',
      serviceType: this.form.serviceType,
      customEndpoint: this.form.serviceType === 'custom' ? this.form.customEndpoint : undefined,
      showPulse: this.form.showPulse,
      navigateOnClick: this.form.navigateOnClick,
      detailRoute: this.form.navigateOnClick ? this.form.detailRoute : undefined
    });
  }

  onCancel(): void {
    this.windowRef.close();
  }
}
