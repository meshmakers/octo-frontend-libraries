/**
 * UI strings of `mm-entity-selector-dialog`. Translation keys:
 * `MM.OCTO_UI.ENTITY_SELECTOR.<member>` (`octo-ui/i18n/*.json`); a member the host does not
 * translate keeps the English default.
 */
export interface EntitySelectorMessages {
  dialogTitle: string;
  nameLabel: string;
  typeLabel: string;
  rtIdLabel: string;
  selectHint: string;
  cancel: string;
  select: string;
}

export const DEFAULT_ENTITY_SELECTOR_MESSAGES: EntitySelectorMessages = {
  dialogTitle: 'Select Target Entity',
  nameLabel: 'Name:',
  typeLabel: 'Type:',
  rtIdLabel: 'RtId:',
  selectHint: 'Select an entity from the tree above.',
  cancel: 'Cancel',
  select: 'Select',
};

/** Translation area of {@link EntitySelectorMessages}. */
export const ENTITY_SELECTOR_I18N_AREA = 'ENTITY_SELECTOR';
