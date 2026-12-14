import { Component, inject, ChangeDetectionStrategy, Signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { WindowRef } from '@progress/kendo-angular-dialog';
import { ButtonsModule } from '@progress/kendo-angular-buttons';
import { InputsModule } from '@progress/kendo-angular-inputs';
import { LabelModule } from '@progress/kendo-angular-label';
import { injectMeshBoardTexts } from '../../texts/meshboard-texts';

/** Translation area of the alert banner configuration dialog: keys `MM.OCTO_MESHBOARD.ALERT_BANNER_CONFIG.<member>`. */
export const ALERT_BANNER_CONFIG_I18N_AREA = 'ALERT_BANNER_CONFIG';
/** English defaults of the alert banner configuration dialog texts (mirrored in i18n/en.json). */
export const DEFAULT_ALERT_BANNER_CONFIG_MESSAGES = {
  ckTypeId: 'CK Type ID',
  rotationInterval: 'Rotation Interval (ms)',
  maxAlerts: 'Max Alerts',
  cancel: 'Cancel',
  save: 'Save',
};

export interface AlertBannerConfigResult {
  ckTypeId: string;
  rotationInterval: number;
  showIcon: boolean;
  maxAlerts: number;
}

@Component({
  selector: 'mm-alert-banner-config-dialog',
  standalone: true,
  imports: [CommonModule, FormsModule, ButtonsModule, InputsModule, LabelModule],
  template: `
    <div class="config-form">
      <div class="form-group">
        <kendo-label [text]="texts().ckTypeId">
          <kendo-textbox [(ngModel)]="ckTypeId"></kendo-textbox>
        </kendo-label>
      </div>
      <div class="form-group">
        <kendo-label [text]="texts().rotationInterval">
          <kendo-numerictextbox [(ngModel)]="rotationInterval" [min]="1000" [step]="1000" [format]="'n0'"></kendo-numerictextbox>
        </kendo-label>
      </div>
      <div class="form-group">
        <kendo-label [text]="texts().maxAlerts">
          <kendo-numerictextbox [(ngModel)]="maxAlerts" [min]="1" [max]="100" [format]="'n0'"></kendo-numerictextbox>
        </kendo-label>
      </div>
      <div class="mm-dialog-actions">
        <button kendoButton fillMode="flat" (click)="onCancel()">{{ texts().cancel }}</button>
        <button kendoButton themeColor="primary" (click)="onSave()">{{ texts().save }}</button>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .config-form { display: flex; flex-direction: column; gap: 12px; padding: 16px; }
    .form-group { display: flex; flex-direction: column; gap: 4px; }
  `]
})
export class AlertBannerConfigDialogComponent {
  private readonly windowRef = inject(WindowRef);

  /** Dialog texts in the host language; they follow a language switch. */
  protected readonly texts: Signal<typeof DEFAULT_ALERT_BANNER_CONFIG_MESSAGES>;

  constructor() {
    this.texts = injectMeshBoardTexts(ALERT_BANNER_CONFIG_I18N_AREA, DEFAULT_ALERT_BANNER_CONFIG_MESSAGES);
  }

  ckTypeId = 'System.Notification/StatefulEvent';
  rotationInterval = 5000;
  showIcon = true;
  maxAlerts = 20;

  onSave(): void {
    const result: AlertBannerConfigResult = {
      ckTypeId: this.ckTypeId,
      rotationInterval: this.rotationInterval,
      showIcon: this.showIcon,
      maxAlerts: this.maxAlerts
    };
    this.windowRef.close(result);
  }

  onCancel(): void {
    this.windowRef.close();
  }
}
