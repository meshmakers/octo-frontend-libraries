/**
 * Texts of the {@link UploadFileDialogComponent} (buttons and the "file type not supported"
 * notification). A host app passes a partial object (e.g. its translations) to
 * `FileUploadService.showUploadDialog(…, messages)` or sets `FileUploadService.defaultMessages`;
 * every member it leaves out keeps the English default.
 */
export interface UploadFileDialogMessages {
  cancel: string;
  upload: string;
  fileTypeNotSupported: string;
}

export const DEFAULT_UPLOAD_FILE_DIALOG_MESSAGES: UploadFileDialogMessages = {
  cancel: 'Cancel',
  upload: 'Upload',
  fileTypeNotSupported: 'File type not supported!',
};
