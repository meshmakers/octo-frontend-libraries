import { ChangeDetectorRef, Component, inject, OnDestroy, AfterViewInit, ChangeDetectionStrategy } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { Observable, Subscription } from 'rxjs';
import { ProgressValue } from './progress-value';
import {
  PROGRESS_WINDOW_MESSAGES,
  ProgressWindowMessages,
  resolveProgressWindowMessages,
} from './progress-window.messages';

export interface ProgressWindowData {
  isDeterminate: boolean;
  progress: Observable<ProgressValue>;
  isCancelOperationAvailable: boolean;
  cancelOperation: () => void;
  /** Texts of this window; win over {@link PROGRESS_WINDOW_MESSAGES}, then the English defaults apply. */
  messages?: ProgressWindowMessages;
}

@Component({
  selector: 'mm-progress-window',
  standalone: true,
  imports: [MatDialogModule, MatButtonModule, MatProgressBarModule],
  template: `
    <mat-dialog-content>
      <div class="progress-section">
        @if (isDeterminate) {
          <mat-progress-bar mode="determinate" [value]="progressPercent"></mat-progress-bar>
        } @else {
          <mat-progress-bar mode="indeterminate"></mat-progress-bar>
        }
        @if (statusText) {
          <p class="status-text">{{ statusText }}</p>
        }
      </div>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      @if (isCancelOperationAvailable) {
        <button mat-stroked-button (click)="onCancelClick()">{{ texts.cancel }}</button>
      }
    </mat-dialog-actions>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .progress-section {
      display: flex;
      flex-direction: column;
      gap: 12px;
      min-width: 350px;
    }
    .status-text {
      margin: 0;
      font-size: 14px;
      text-align: center;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  `]
})
export class ProgressWindowComponent implements AfterViewInit, OnDestroy {
  private readonly dialogRef = inject<MatDialogRef<ProgressWindowComponent>>(MatDialogRef);
  private readonly data = inject<ProgressWindowData>(MAT_DIALOG_DATA);
  private readonly cdr = inject(ChangeDetectorRef);
  private progressSubscription?: Subscription;
  private readonly hostMessages = inject(PROGRESS_WINDOW_MESSAGES, { optional: true });

  /** The texts in effect, read on every render (a getter source follows a language switch). */
  get texts(): Required<ProgressWindowMessages> {
    return resolveProgressWindowMessages(this.hostMessages, this.data.messages);
  }

  isDeterminate: boolean;
  isCancelOperationAvailable: boolean;
  statusText: string | null = null;
  progressPercent = 0;

  constructor() {
    this.isDeterminate = this.data.isDeterminate;
    this.isCancelOperationAvailable = this.data.isCancelOperationAvailable;
  }

  ngAfterViewInit(): void {
    if (this.data.progress) {
      this.progressSubscription = this.data.progress.subscribe((value: ProgressValue) => {
        this.statusText = value.statusText;
        this.progressPercent = value.progressValue;
        this.cdr.detectChanges();
      });
    }
  }

  ngOnDestroy(): void {
    this.progressSubscription?.unsubscribe();
  }

  onCancelClick(): void {
    if (this.data.cancelOperation) {
      this.data.cancelOperation();
    }
    this.dialogRef.close();
  }
}
