import { Injectable, inject } from '@angular/core';
import { WindowService, WindowRef, WindowCloseResult } from '@progress/kendo-angular-dialog';
import { firstValueFrom } from 'rxjs';
import { WindowStateService, injectMmT } from '@meshmakers/shared-ui';
import { octoUiTextKey } from '../texts/octo-ui-texts';
import { ATTRIBUTE_SELECTOR_I18N_AREA, DEFAULT_ATTRIBUTE_SELECTOR_MESSAGES } from '../attribute-selector-dialog/attribute-selector-dialog.messages';
import {
  AttributeSortSelectorDialogComponent,
  AttributeSortSelectorDialogData,
  AttributeSortSelectorDialogResult,
  AttributeSortItem
} from './attribute-sort-selector-dialog.component';
import { AttributeItem } from '@meshmakers/octo-services';

export interface AttributeSortSelectorResult {
  confirmed: boolean;
  selectedAttributes: AttributeSortItem[];
}

@Injectable()
export class AttributeSortSelectorDialogService {
  private readonly windowService = inject(WindowService);
  private readonly windowStateService = inject(WindowStateService);
  private readonly t = injectMmT();

  /**
   * Opens the attribute sort selector dialog
   * @param ckTypeId The CkType ID to fetch attributes for
   * @param selectedAttributes Optional array of pre-selected attributes with sort orders
   * @param dialogTitle Optional custom dialog title
   * @param includeNavigationProperties Optional flag to control navigation property inclusion
   * @param hideNavigationControls Optional flag to hide the navigation property controls
   * @returns Promise that resolves with the result containing selected attributes with sort orders and confirmation status
   */
  public async openAttributeSortSelector(
    ckTypeId: string,
    selectedAttributes?: AttributeSortItem[],
    dialogTitle?: string,
    includeNavigationProperties?: boolean,
    hideNavigationControls?: boolean,
    attributePaths?: string[],
    additionalAttributes?: AttributeItem[]
  ): Promise<AttributeSortSelectorResult> {
    const data: AttributeSortSelectorDialogData = {
      ckTypeId,
      selectedAttributes,
      dialogTitle,
      includeNavigationProperties,
      hideNavigationControls,
      attributePaths,
      additionalAttributes
    };

    const size = this.windowStateService.resolveWindowSize('attribute-sort-selector', { width: 1200, height: 750 });

    const windowRef: WindowRef = this.windowService.open({
      content: AttributeSortSelectorDialogComponent,
      width: size.width,
      height: size.height,
      minWidth: 1050,
      minHeight: 700,
      resizable: true,
      title: dialogTitle || this.t(octoUiTextKey(ATTRIBUTE_SELECTOR_I18N_AREA, 'sortDialogTitle'), null, DEFAULT_ATTRIBUTE_SELECTOR_MESSAGES.sortDialogTitle)
    });

    this.windowStateService.applyModalBehavior('attribute-sort-selector', windowRef);

    // Pass data to the component
    const contentRef = windowRef.content as { instance?: AttributeSortSelectorDialogComponent } | undefined;
    if (contentRef?.instance) {
      contentRef.instance.data = data;
    }

    try {
      const result = await firstValueFrom(windowRef.result);

      if (result instanceof WindowCloseResult) {
        return {
          confirmed: false,
          selectedAttributes: []
        };
      }

      if (result && typeof result === 'object' && 'selectedAttributes' in result) {
        const dialogResult = result as AttributeSortSelectorDialogResult;
        return {
          confirmed: true,
          selectedAttributes: dialogResult.selectedAttributes || []
        };
      } else {
        return {
          confirmed: false,
          selectedAttributes: []
        };
      }
    } catch {
      return {
        confirmed: false,
        selectedAttributes: []
      };
    }
  }
}
