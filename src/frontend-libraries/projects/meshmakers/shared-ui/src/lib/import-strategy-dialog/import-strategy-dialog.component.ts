import {Component, inject, Input, ChangeDetectionStrategy} from '@angular/core';
import {DialogActionsComponent, DialogContentBase, DialogRef} from '@progress/kendo-angular-dialog';
import {ButtonComponent} from '@progress/kendo-angular-buttons';
import {FormsModule} from '@angular/forms';
import {ImportStrategyDto} from '../models/importStrategyDto';
import { MmDialogActionsDirective } from '../dialog-actions/dialog-actions.directive';
import { DEFAULT_IMPORT_STRATEGY_DIALOG_MESSAGES, ImportStrategyDialogMessages } from './import-strategy-dialog.messages';

export class ImportStrategyDialogResult {
  constructor(public strategy: ImportStrategyDto) {}
}

@Component({
  selector: 'mm-import-strategy-dialog',
  imports: [
    MmDialogActionsDirective,
    DialogActionsComponent,
    ButtonComponent,
    FormsModule
  ],
  templateUrl: './import-strategy-dialog.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './import-strategy-dialog.component.css'
})
export class ImportStrategyDialogComponent extends DialogContentBase {
  private readonly dialogRef: DialogRef;

  /** The prompt above the options; empty shows `messages.selectStrategy`. */
  @Input() message = '';
  /** Option, description and button texts; members left out keep the English defaults. */
  @Input() messages: Partial<ImportStrategyDialogMessages> | null | undefined;

  /** The effective texts: {@link messages} over the English defaults. */
  protected get texts(): ImportStrategyDialogMessages {
    return { ...DEFAULT_IMPORT_STRATEGY_DIALOG_MESSAGES, ...definedMessages(this.messages) };
  }

  protected selectedStrategy: ImportStrategyDto;
  protected get ImportStrategyDto(): typeof ImportStrategyDto { return ImportStrategyDto; }

  constructor() {
    const dialogRef = inject(DialogRef);
    super(dialogRef);
    this.dialogRef = dialogRef;
    // Assigned here rather than as a field initialiser: a class field initialised from a
    // relative import reads `undefined` under the Vitest module runner, so the member access
    // would throw (see CLAUDE.md, "Vite/esbuild class-field snapshot").
    this.selectedStrategy = ImportStrategyDto.Upsert;
  }

  onImport(): void {
    this.dialogRef.close(new ImportStrategyDialogResult(this.selectedStrategy));
  }

  onCancel(): void {
    this.dialogRef.close(null);
  }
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
