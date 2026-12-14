import { Signal } from '@angular/core';
import {
  DEFAULT_ENTITY_SELECT_DIALOG_MESSAGES,
  DEFAULT_ENTITY_SELECT_INPUT_MESSAGES,
  EntitySelectDialogMessages,
  EntitySelectInputMessages
} from '@meshmakers/shared-ui';
import { injectMeshBoardTexts } from './meshboard-texts';

/**
 * Translation area of the texts the MeshBoard passes to the shared-ui entity select input
 * (`messages`): keys `MM.OCTO_MESHBOARD.ENTITY_SELECT_INPUT.<member>`. The English defaults are
 * shared-ui's `DEFAULT_ENTITY_SELECT_INPUT_MESSAGES`; `{0}` is shared-ui's placeholder.
 */
export const ENTITY_SELECT_INPUT_I18N_AREA = 'ENTITY_SELECT_INPUT';
/**
 * Translation area of the texts the MeshBoard passes to the shared-ui entity select dialog
 * (`dialogMessages`: search box, buttons, pager): keys `MM.OCTO_MESHBOARD.ENTITY_SELECT_DIALOG.<member>`.
 * The English defaults are shared-ui's `DEFAULT_ENTITY_SELECT_DIALOG_MESSAGES`.
 */
export const ENTITY_SELECT_DIALOG_I18N_AREA = 'ENTITY_SELECT_DIALOG';

/** The entity select texts of a MeshBoard component, both following the host's language. */
export interface MeshBoardEntitySelectTexts {
  /** Bind to `[messages]` of `mm-entity-select-input`. */
  readonly input: Signal<EntitySelectInputMessages>;
  /** Bind to `[dialogMessages]` of `mm-entity-select-input` (the "Advanced Search" dialog). */
  readonly dialog: Signal<EntitySelectDialogMessages>;
}

/**
 * The texts of the shared-ui entity select input and its search dialog in the host's language
 * (injection context only). shared-ui has no translations of its own for them, so every MeshBoard
 * component that shows `mm-entity-select-input` binds both signals:
 *
 * ```html
 * <mm-entity-select-input [messages]="entitySelectTexts.input()" [dialogMessages]="entitySelectTexts.dialog()" …>
 * ```
 *
 * The input reads `dialogMessages` when it opens the dialog, so a dialog opened after a language
 * switch shows the new language.
 */
export function injectEntitySelectTexts(): MeshBoardEntitySelectTexts {
  return {
    input: injectMeshBoardTexts(ENTITY_SELECT_INPUT_I18N_AREA, DEFAULT_ENTITY_SELECT_INPUT_MESSAGES),
    dialog: injectMeshBoardTexts(ENTITY_SELECT_DIALOG_I18N_AREA, DEFAULT_ENTITY_SELECT_DIALOG_MESSAGES)
  };
}
