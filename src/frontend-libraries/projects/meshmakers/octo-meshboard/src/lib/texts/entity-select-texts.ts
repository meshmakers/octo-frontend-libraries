import { Signal, computed } from '@angular/core';
import {
  DEFAULT_ENTITY_SELECT_DIALOG_MESSAGES,
  DEFAULT_ENTITY_SELECT_INPUT_MESSAGES,
  EntitySelectDialogMessages,
  EntitySelectInputMessages
} from '@meshmakers/shared-ui';
import { injectMeshBoardTexts, meshBoardCountText } from './meshboard-texts';

/**
 * Translation area of the texts the MeshBoard passes to the shared-ui entity select input
 * (`messages`): keys `MM.OCTO_MESHBOARD.ENTITY_SELECT_INPUT.<member>`. The English defaults are
 * shared-ui's `DEFAULT_ENTITY_SELECT_INPUT_MESSAGES`; `{0}` is shared-ui's placeholder.
 * `minCharactersHint` is replaced by the counted texts of {@link ENTITY_SEARCH_I18N_AREA}.
 */
export const ENTITY_SELECT_INPUT_I18N_AREA = 'ENTITY_SELECT_INPUT';
/**
 * Translation area of the texts the MeshBoard passes to the shared-ui entity select dialog
 * (`dialogMessages`: search box, buttons, pager): keys `MM.OCTO_MESHBOARD.ENTITY_SELECT_DIALOG.<member>`.
 * The English defaults are shared-ui's `DEFAULT_ENTITY_SELECT_DIALOG_MESSAGES`.
 */
export const ENTITY_SELECT_DIALOG_I18N_AREA = 'ENTITY_SELECT_DIALOG';
/**
 * Translation area of the MeshBoard's own entity search texts that need a plural form shared-ui does
 * not have: keys `MM.OCTO_MESHBOARD.ENTITY_SEARCH.<member>`. `minCharactersHintOne` / `minCharactersHintOther`
 * replace shared-ui's `minCharactersHint` ("Type at least {0} characters"), picked by
 * {@link meshBoardCountText} for the input's minimum search length.
 */
export const ENTITY_SEARCH_I18N_AREA = 'ENTITY_SEARCH';
/** English defaults of the entity search texts (mirrored in i18n/en.json). */
export const DEFAULT_ENTITY_SEARCH_MESSAGES = {
  minCharactersHintOne: 'Type at least {count} character to search...',
  minCharactersHintOther: 'Type at least {count} characters to search...',
};

/** shared-ui's default `minSearchLength` of `mm-entity-select-input`. */
const SHARED_UI_MIN_SEARCH_LENGTH = 3;

/** The entity select texts of a MeshBoard component, both following the host's language. */
export interface MeshBoardEntitySelectTexts {
  /**
   * Bind to `[messages]` of `mm-entity-select-input`. Its `minCharactersHint` is already counted for
   * the minimum search length passed to {@link injectEntitySelectTexts} (singular for 1).
   */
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
 *
 * @param minSearchLength the `[minSearchLength]` the component binds on the input (shared-ui's
 *   default 3 when it binds none); the "type at least …" hint is counted for it.
 */
export function injectEntitySelectTexts(minSearchLength = SHARED_UI_MIN_SEARCH_LENGTH): MeshBoardEntitySelectTexts {
  const input = injectMeshBoardTexts(ENTITY_SELECT_INPUT_I18N_AREA, DEFAULT_ENTITY_SELECT_INPUT_MESSAGES);
  const search = injectMeshBoardTexts(ENTITY_SEARCH_I18N_AREA, DEFAULT_ENTITY_SEARCH_MESSAGES);
  return {
    input: computed(() => ({
      ...input(),
      minCharactersHint: meshBoardCountText(search(), 'minCharactersHint', minSearchLength)
    })),
    dialog: injectMeshBoardTexts(ENTITY_SELECT_DIALOG_I18N_AREA, DEFAULT_ENTITY_SELECT_DIALOG_MESSAGES)
  };
}
