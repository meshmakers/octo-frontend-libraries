import { Injectable, inject } from '@angular/core';
import { WindowService, WindowCloseResult } from '@progress/kendo-angular-dialog';
import { firstValueFrom } from 'rxjs';
import { CkTypeSelectorItem } from '@meshmakers/octo-services';
import { WindowStateService, injectMmT } from '@meshmakers/shared-ui';
import { translateOctoUiTexts } from '../texts/octo-ui-texts';
import {
  CkTypeSelectorDialogComponent,
  CkTypeSelectorDialogData,
  CkTypeSelectorDialogResult
} from './ck-type-selector-dialog.component';
import {
  CkTypeSelectorDialogMessages,
  DEFAULT_CK_TYPE_SELECTOR_DIALOG_MESSAGES,
  CK_TYPE_SELECTOR_DIALOG_I18N_AREA,
} from './ck-type-selector-dialog.messages';

export interface CkTypeSelectorResult {
  confirmed: boolean;
  selectedCkType: CkTypeSelectorItem | null;
}

@Injectable()
export class CkTypeSelectorDialogService {
  private readonly windowService = inject(WindowService);
  private readonly windowStateService = inject(WindowStateService);
  private readonly t = injectMmT();

  public defaultMessages: Partial<CkTypeSelectorDialogMessages> | undefined;

  public async openCkTypeSelector(options: {
    selectedCkTypeId?: string;
    ckModelIds?: string[];
    dialogTitle?: string;
    allowAbstract?: boolean;
    derivedFromRtCkTypeId?: string;
    excludedCkModels?: readonly string[];
    messages?: Partial<CkTypeSelectorDialogMessages>;
  } = {}): Promise<CkTypeSelectorResult> {
    const effectiveMessages: Partial<CkTypeSelectorDialogMessages> | undefined =
      options.messages ?? this.defaultMessages;
    const data: CkTypeSelectorDialogData = {
      selectedCkTypeId: options.selectedCkTypeId,
      ckModelIds: options.ckModelIds,
      dialogTitle: options.dialogTitle,
      allowAbstract: options.allowAbstract,
      derivedFromRtCkTypeId: options.derivedFromRtCkTypeId,
      excludedCkModels: options.excludedCkModels,
      ...(effectiveMessages ? { messages: effectiveMessages } : {}),
    };

    const size = this.windowStateService.resolveWindowSize('ck-type-selector', { width: 900, height: 650 });
    // Host messages win, then the host's translation, then the English defaults.
    const translated = translateOctoUiTexts(this.t, CK_TYPE_SELECTOR_DIALOG_I18N_AREA, DEFAULT_CK_TYPE_SELECTOR_DIALOG_MESSAGES);
    const defaultTitle = effectiveMessages?.defaultDialogTitle ?? translated.defaultDialogTitle;

    // Forward titlebar tooltips through WindowSettings.messages — Kendo's
    // Window reads them on open. <kendo-window-messages> in projected content
    // is out of reach for its ContentChild query.
    const windowMessages = {
      closeTitle: effectiveMessages?.closeTitle ?? translated.closeTitle,
      minimizeTitle: effectiveMessages?.minimizeTitle ?? translated.minimizeTitle,
      maximizeTitle: effectiveMessages?.maximizeTitle ?? translated.maximizeTitle,
      restoreTitle: effectiveMessages?.restoreTitle ?? translated.restoreTitle,
    };

    const windowRef = this.windowService.open({
      content: CkTypeSelectorDialogComponent,
      width: size.width,
      height: size.height,
      minWidth: 750,
      minHeight: 550,
      resizable: true,
      title: options.dialogTitle || defaultTitle,
      messages: windowMessages,
    });

    this.windowStateService.applyModalBehavior('ck-type-selector', windowRef);

    // Pass data to the component
    const contentRef = windowRef.content as { instance?: CkTypeSelectorDialogComponent } | undefined;
    if (contentRef?.instance) {
      contentRef.instance.data = data;
    }

    try {
      const result = await firstValueFrom(windowRef.result);

      if (result instanceof WindowCloseResult) {
        return {
          confirmed: false,
          selectedCkType: null
        };
      }

      if (result && typeof result === 'object' && 'selectedCkType' in result) {
        const dialogResult = result as CkTypeSelectorDialogResult;
        return {
          confirmed: true,
          selectedCkType: dialogResult.selectedCkType
        };
      } else {
        return {
          confirmed: false,
          selectedCkType: null
        };
      }
    } catch {
      return {
        confirmed: false,
        selectedCkType: null
      };
    }
  }
}
