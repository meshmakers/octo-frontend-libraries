import {Injectable, inject} from '@angular/core';
import {DialogRef, DialogService} from '@progress/kendo-angular-dialog';
import {firstValueFrom} from 'rxjs';
import {ImportStrategyDialogComponent, ImportStrategyDialogResult} from './import-strategy-dialog.component';
import {ImportStrategyDto} from '../models/importStrategyDto';
import {ImportStrategyDialogMessages} from './import-strategy-dialog.messages';

@Injectable()
export class ImportStrategyDialogService {
  private readonly dialogService = inject(DialogService);

  /** Texts used when a call passes no `messages`; members left out keep the English defaults. */
  public defaultMessages: Partial<ImportStrategyDialogMessages> | undefined;

  /**
   * Opens the import strategy dialog. Without `message` the prompt is `messages.selectStrategy`;
   * `messages` sets the option and button texts (e.g. the host's translations), without it
   * {@link defaultMessages}, then the English defaults apply.
   */
  public async showImportStrategyDialog(title = 'Import', message?: string,
    messages?: Partial<ImportStrategyDialogMessages>): Promise<ImportStrategyDto | null> {
    const dialogRef: DialogRef = this.dialogService.open({
      title,
      content: ImportStrategyDialogComponent
    });

    const component = dialogRef.content.instance as ImportStrategyDialogComponent;
    component.message = message ?? '';
    component.messages = messages ?? this.defaultMessages;

    const result = await firstValueFrom(dialogRef.result);
    if (result instanceof ImportStrategyDialogResult) {
      return result.strategy;
    }
    return null;
  }
}
