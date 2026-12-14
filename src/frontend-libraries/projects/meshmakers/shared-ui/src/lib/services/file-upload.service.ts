import { Injectable, inject } from '@angular/core';
import {DialogRef, DialogService} from '@progress/kendo-angular-dialog';
import {UploadFileDialogComponent} from '../upload-file-dialog/upload-file-dialog.component';
import {FileUploadResult} from '../models/confirmation';
import {UploadFileDialogMessages} from '../upload-file-dialog/upload-file-dialog.messages';

@Injectable()
export class FileUploadService {
  private readonly dialogService = inject(DialogService);

  /** Texts used when a call passes no `messages`; members left out keep the English defaults. */
  public defaultMessages: Partial<UploadFileDialogMessages> | undefined;

  /**
   * Opens the upload dialog. `messages` sets the button and notification texts (e.g. the host's
   * translations); without it {@link defaultMessages}, then the English defaults apply.
   */
  public async showUploadDialog(title: string, message: string, mimeTypes: string | null = null, fileExtensions: string | null = null,
    messages?: Partial<UploadFileDialogMessages>): Promise<File | null> {

    const dialogRef: DialogRef = this.dialogService.open({
      title,
      content: UploadFileDialogComponent
    });

    const component = dialogRef.content.instance as UploadFileDialogComponent;
    component.message = message;
    component.mimeTypes = mimeTypes;
    component.fileExtensions = fileExtensions;
    component.messages = messages ?? this.defaultMessages;

    return new Promise<File | null>((resolve) => {
      dialogRef.result.subscribe((result) => {
        if (result instanceof FileUploadResult) {
          resolve(result.selectedFile as File);
        } else {
          resolve(null);
        }
      });
    });
  }
}
