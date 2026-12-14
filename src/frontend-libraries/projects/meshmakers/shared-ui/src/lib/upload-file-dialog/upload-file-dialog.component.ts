import { Component, ElementRef, Input, signal, ViewChild, inject, ChangeDetectionStrategy } from '@angular/core';
import {NotificationService} from '@progress/kendo-angular-notification';
import {ButtonComponent} from '@progress/kendo-angular-buttons';
import {
  DialogActionsComponent,
  DialogContentBase,
  DialogRef,
} from '@progress/kendo-angular-dialog';
import {NgIf} from '@angular/common';
import {SVGIconComponent} from '@progress/kendo-angular-icons';
import {deleteIcon, upload} from '../svg-icons';
import {FileUploadResult} from '../models/confirmation';
import { MmDialogActionsDirective } from '../dialog-actions/dialog-actions.directive';
import { DEFAULT_UPLOAD_FILE_DIALOG_MESSAGES, UploadFileDialogMessages } from './upload-file-dialog.messages';

@Component({
  selector: 'mm-upload-file-dialog',
  imports: [
    MmDialogActionsDirective,
    ButtonComponent,
    DialogActionsComponent,
    NgIf,
    SVGIconComponent
  ],
  templateUrl: './upload-file-dialog.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './upload-file-dialog.component.css'
})
export class UploadFileDialogComponent extends DialogContentBase {
  private readonly dialogRef: DialogRef;
  private readonly notificationService = inject(NotificationService);

  @Input() message = '';
  @Input() mimeTypes: string | null = null;
  @Input() fileExtensions: string | null = null;
  /** Button and notification texts; members left out keep the English defaults. */
  @Input() messages: Partial<UploadFileDialogMessages> | null | undefined;

  /** The effective texts: {@link messages} over the English defaults. */
  protected get texts(): UploadFileDialogMessages {
    return { ...DEFAULT_UPLOAD_FILE_DIALOG_MESSAGES, ...definedMessages(this.messages) };
  }

  protected fileName = signal('');
  protected fileSize = signal(0);
  protected uploadProgress = signal(0);
  @ViewChild('fileInput') protected fileInput: ElementRef | undefined;
  protected selectedFile: File | null = null;
  protected uploadSuccess: boolean;
  protected uploadError: boolean;

  constructor() {
    const dialogRef = inject(DialogRef);

    super(dialogRef);
    this.dialogRef = dialogRef;

    this.uploadError = false;
    this.uploadSuccess = false;
  }


  // Handler for file input change
  onFileChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    this.uploadFile(file);
  }

  // Handler for the file drop
  onFileDrop(event: DragEvent): void {
    event.preventDefault();
    const file = event.dataTransfer?.files[0] as File | null;
    this.uploadFile(file);
  }

  // Prevent default dragover behavior
  onDragOver(event: DragEvent): void {
    event.preventDefault();
  }

  // Method to handle file upload
  uploadFile(file: File | null): void {
    const allowedMimeTypes = this.mimeTypes?.split(',').map((mimeType) => mimeType.trim()) ?? [];
    const allowedFileExtensions = this.fileExtensions?.split(',').map((mimeType) => mimeType.trim()) ?? [];
    if (!file) {
      return;
    }
    const extension = file.name.substring(file.name.lastIndexOf('.')).toLowerCase();

    if ((allowedFileExtensions.includes(extension) || allowedMimeTypes.includes(file.type)) ||
      allowedFileExtensions.length > 0 && allowedMimeTypes.length > 0) {
      this.selectedFile = file;
      this.fileSize.set(Math.round(file.size / 1024)); // Set file size in KB

      this.uploadSuccess = true;
      this.uploadError = false;
      this.fileName.set(file.name); // Set image name
    } else {
      this.uploadSuccess = false;
      this.uploadError = true;

      this.notificationService.show({
        content: this.texts.fileTypeNotSupported,
        hideAfter: 600,
        position: {horizontal: 'right', vertical: 'top'},
        animation: {type: 'fade', duration: 400},
        type: {style: 'error', icon: true},
      });
    }
  }

  // Method to remove a file
  removeFile(): void {
    this.selectedFile = null;
    this.fileName.set('');
    this.fileSize.set(0);
    this.uploadSuccess = false;
    this.uploadError = false;
    this.uploadProgress.set(0);
  }

  onOk(): void {
    if (this.selectedFile) {
      this.dialogRef.close(new FileUploadResult(this.selectedFile));
    }
  }

  onCancel(): void {
    this.dialogRef.close(null);
  }

  protected get upload(): typeof upload { return upload; }
  protected get deleteIcon(): typeof deleteIcon { return deleteIcon; }
}

/** The members of a partial messages object that carry a text; an empty or `undefined` member keeps the default. */
function definedMessages<T extends object>(messages: Partial<T> | null | undefined): Partial<T> {
  const result: Partial<T> = {};
  for (const [key, value] of Object.entries(messages ?? {})) {
    if (typeof value === 'string' && value.length > 0) {
      (result as Record<string, string>)[key] = value;
    }
  }
  return result;
}
