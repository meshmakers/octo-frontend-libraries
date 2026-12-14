import type { EntitySelectorConfig, EntitySelectorScopeHop, EntitySelectorScopeSource } from '../../models/meshboard.models';
import { DEFAULT_ENTITY_SELECTOR_FOLLOW_MESSAGES, isFollowerSelector, labelList } from '../../utils/entity-selector-follow';
import { hasScopeSource, resolveScopeSource } from '../../utils/entity-selector-scope-source';
import { DEFAULT_ENTITY_SELECTOR_SCOPE_PATH_MESSAGES, scopeHopsValidationError } from '../../utils/entity-selector-scope-path';
import { formatMeshBoardMessage } from '../../utils/meshboard-messages';
import { meshBoardCountText } from '../../texts/meshboard-texts';

/**
 * Translation area of the "List only entities inside" rules of the selector editor:
 * keys `MM.OCTO_MESHBOARD.ENTITY_SELECTOR_SCOPE_SOURCE.<member>`.
 */
export const ENTITY_SELECTOR_SCOPE_SOURCE_I18N_AREA = 'ENTITY_SELECTOR_SCOPE_SOURCE';
/** English defaults of the scope source texts (mirrored in i18n/en.json). */
export const DEFAULT_ENTITY_SELECTOR_SCOPE_SOURCE_MESSAGES = {
  dependentsOne: '{labels} lists only entities inside this selector',
  dependentsOther: '{labels} list only entities inside this selector',
  errorHasDependents: '{dependents}. A selector with dependents cannot list only entities inside another one.',
  errorUnknown: 'The selector \'{name}\' does not exist - pick another leader or none.',
  errorSelf: 'A selector cannot list only entities inside its own pick.',
  errorLeaderFollower: '{name} follows another selector - pick another leader or none.',
  errorLeaderDependent: '{name} lists only entities inside another selector - pick another leader or none.',
  errorNoHops: 'Add at least one hop from {source} to {target}.',
  errorPathInvalid: 'The path is not valid: {reason}.',
  errorLastHop: 'The last hop must end at {ckTypeId} (this selector\'s CK type).',
  summaryOne: 'Inside: {name} ({count} hop)',
  summaryOther: 'Inside: {name} ({count} hops)',
};

/** The scope source texts of one language. */
export type EntitySelectorScopeSourceTexts = typeof DEFAULT_ENTITY_SELECTOR_SCOPE_SOURCE_MESSAGES;

/**
 * Editor rules of the "List only entities inside" section of the selector
 * editor (AB#7917). Pure functions over the board's selectors; the runtime
 * rules stay in `utils/entity-selector-scope-source.ts` (AB#7915), which the
 * validation below delegates to.
 */

/** Label of a selector in editor texts: its label, else its id. */
export function selectorName(selector: EntitySelectorConfig | undefined, fallbackId = ''): string {
  return selector ? (selector.label || selector.id) : fallbackId;
}

/**
 * Selectors the edited selector may list "inside": other selectors that are
 * neither followers (AB#7722) nor dependent themselves (one level).
 */
export function scopeSourceLeaderOptions(
  selectors: readonly EntitySelectorConfig[],
  editedId: string
): EntitySelectorConfig[] {
  return selectors.filter(s => s.id !== editedId && !isFollowerSelector(s) && !hasScopeSource(s));
}

/** Selectors whose `scopeSource` names `selectorId` (valid or not). */
export function selectorsDependingOn(
  selectors: readonly EntitySelectorConfig[],
  selectorId: string
): EntitySelectorConfig[] {
  return selectorId ? selectors.filter(s => s.id !== selectorId && s.scopeSource?.selectorId === selectorId) : [];
}

/** "A lists" / "A and B list" — the dependents of a selector as the subject of a sentence. */
export function dependentsSentence(
  dependents: readonly EntitySelectorConfig[],
  texts: EntitySelectorScopeSourceTexts = DEFAULT_ENTITY_SELECTOR_SCOPE_SOURCE_MESSAGES,
  followTexts: typeof DEFAULT_ENTITY_SELECTOR_FOLLOW_MESSAGES = DEFAULT_ENTITY_SELECTOR_FOLLOW_MESSAGES
): string {
  return meshBoardCountText(texts, 'dependents', dependents.length, { labels: labelList(dependents, followTexts) });
}

/** The scope source to save: hop fields only, direction made explicit. */
export function scopeSourceToSave(selectorId: string, hops: readonly EntitySelectorScopeHop[]): EntitySelectorScopeSource {
  return {
    selectorId,
    path: hops.map(h => ({ roleId: h.roleId.trim(), direction: h.direction ?? 'in', targetCkTypeId: h.targetCkTypeId.trim() }))
  };
}

/**
 * Hops with the last hop's target type set to the selector's CK type — the
 * path always ends at the type the dependent picker lists. Returns the given
 * array itself when nothing changes: the path editor recognises its own
 * emission by reference and must not rebuild its rows (that would reset an
 * "Other role…" choice or a role being typed).
 */
export function lockLastHopTarget(hops: EntitySelectorScopeHop[], ckTypeId: string): EntitySelectorScopeHop[] {
  const last = hops[hops.length - 1];
  if (!last || !ckTypeId || last.targetCkTypeId === ckTypeId) return hops;
  return [...hops.slice(0, -1), { ...last, targetCkTypeId: ckTypeId }];
}

/**
 * Validation message of the edited selector's scope source, or `null` when it
 * can be saved. `edited` is the selector as the form would save it (its
 * `followsSelectorId` and `scopeSource` included); `selectors` are the board's
 * selectors (the stored version of the edited one is replaced). A follower has
 * no picker: its scope source is dropped on save, so it never blocks.
 */
export function scopeSourceValidationError(
  selectors: readonly EntitySelectorConfig[],
  edited: EntitySelectorConfig,
  texts: EntitySelectorScopeSourceTexts = DEFAULT_ENTITY_SELECTOR_SCOPE_SOURCE_MESSAGES,
  scopePathTexts: typeof DEFAULT_ENTITY_SELECTOR_SCOPE_PATH_MESSAGES = DEFAULT_ENTITY_SELECTOR_SCOPE_PATH_MESSAGES,
  followTexts: typeof DEFAULT_ENTITY_SELECTOR_FOLLOW_MESSAGES = DEFAULT_ENTITY_SELECTOR_FOLLOW_MESSAGES
): string | null {
  if (!edited.scopeSource || isFollowerSelector(edited)) return null;

  const dependents = selectorsDependingOn(selectors, edited.id);
  if (dependents.length > 0) {
    return formatMeshBoardMessage(texts.errorHasDependents, { dependents: dependentsSentence(dependents, texts, followTexts) });
  }

  const board = selectors.some(s => s.id === edited.id)
    ? selectors.map(s => (s.id === edited.id ? edited : s))
    : [...selectors, edited];
  const resolution = resolveScopeSource(board, edited);
  const leader = board.find(s => s.id === edited.scopeSource?.selectorId);
  const leaderName = selectorName(leader, edited.scopeSource.selectorId);
  if (resolution.kind === 'invalid') {
    switch (resolution.problem) {
      case 'unknown':
        return formatMeshBoardMessage(texts.errorUnknown, { name: leaderName });
      case 'self':
        return texts.errorSelf;
      case 'leaderFollower':
        return formatMeshBoardMessage(texts.errorLeaderFollower, { name: leaderName });
      case 'leaderDependent':
        return formatMeshBoardMessage(texts.errorLeaderDependent, { name: leaderName });
      case 'path': {
        const path = edited.scopeSource.path ?? [];
        if (path.length === 0) {
          return formatMeshBoardMessage(texts.errorNoHops, { source: leader?.ckTypeId || leaderName, target: edited.ckTypeId });
        }
        return scopeHopsValidationError(path, scopePathTexts) ?? formatMeshBoardMessage(texts.errorPathInvalid, { reason: resolution.reason });
      }
      case 'follower':
        return null;
    }
  }
  if (resolution.kind === 'source') {
    const last = resolution.hops[resolution.hops.length - 1];
    if (last && last.targetCkTypeId !== edited.ckTypeId) {
      return formatMeshBoardMessage(texts.errorLastHop, { ckTypeId: edited.ckTypeId });
    }
  }
  return null;
}

/** "Inside: Site (3 hops)" of a selector in the collapsed list, or '' when it is not dependent. */
export function scopeSourceSummary(
  selectors: readonly EntitySelectorConfig[],
  selector: EntitySelectorConfig,
  texts: EntitySelectorScopeSourceTexts = DEFAULT_ENTITY_SELECTOR_SCOPE_SOURCE_MESSAGES
): string {
  if (!selector.scopeSource || isFollowerSelector(selector)) return '';
  const leader = selectors.find(s => s.id === selector.scopeSource?.selectorId);
  const hops = Array.isArray(selector.scopeSource.path) ? selector.scopeSource.path.length : 0;
  return meshBoardCountText(texts, 'summary', hops, { name: selectorName(leader, selector.scopeSource.selectorId || '?') });
}

/**
 * True when the selector's scope source cannot be used or saved as it is (the
 * list marks it as an error) — the same rule as the editor validation.
 */
export function isInvalidScopeSource(selectors: readonly EntitySelectorConfig[], selector: EntitySelectorConfig): boolean {
  return !!selector.scopeSource && !isFollowerSelector(selector) && scopeSourceValidationError(selectors, selector) !== null;
}
