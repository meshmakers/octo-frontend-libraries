import { Signal, computed } from '@angular/core';
import { injectMmT } from '@meshmakers/shared-ui';

/** UI strings for the tree navigation settings editor. */
export interface TreeNavigationSettingsMessages {
  title: string;
  description: string;
  /** Shown when System.UI < 2.2.0 (the CK type is not installed on the tenant). */
  notInstalled: string;
  columnSourceType: string;
  columnRole: string;
  columnDisplayName: string;
  columnSortIndex: string;
  columnVisible: string;
  columnGrouped: string;
  columnIcon: string;
  columnActions: string;
  visibleAuto: string;
  visibleShow: string;
  visibleHide: string;
  groupedAuto: string;
  groupedGroup: string;
  groupedFlatten: string;
  sourceTypeHint: string;
  roleHint: string;
  addRule: string;
  removeRule: string;
  save: string;
  /** Tooltip and accessible name of the icon-only reload button (AB#6216): says what is reloaded. */
  reload: string;
  export: string;
  import: string;
  empty: string;
  saveSuccess: string;
  saveError: string;
  loadError: string;
  exportNothing: string;
  exportError: string;
  importSuccess: string;
  importError: string;

  // --- Perspectives editor (AB#4263) ---
  perspectivesTitle: string;
  perspectivesDescription: string;
  columnKey: string;
  columnPerspectiveName: string;
  columnRootMode: string;
  columnRootType: string;
  columnPrimaryRole: string;
  columnPrimaryDirection: string;
  columnSecondaryRoles: string;
  rootModeSpatial: string;
  rootModeType: string;
  directionInbound: string;
  directionOutbound: string;
  secondaryRolesHint: string;
  addPerspective: string;
  perspectivesEmpty: string;
}

/**
 * English defaults, mirrored in `i18n/en.json` under `MM.OCTO_UI.TREE_NAVIGATION_SETTINGS.*`.
 * The editor shows them in the host language (`MM_TRANSLATE` / `MM_LANGUAGE`); the `messages`
 * input overrides single members.
 */
export const DEFAULT_TREE_NAVIGATION_SETTINGS_MESSAGES: TreeNavigationSettingsMessages = {
  title: 'Tree navigation',
  description:
    'Per-tenant overrides for the entity trees (repository browser and data-mappings). Rules are applied on top of auto-discovered associations. Without any rule a role is shown with its default name, grouped (except System/ParentChild which is flattened).',
  notInstalled:
    'The System.UI construction kit model (>= 2.2.0) is not installed on this tenant, so tree navigation cannot be configured yet.',
  columnSourceType: 'Source type',
  columnRole: 'Role id',
  columnDisplayName: 'Label',
  columnSortIndex: 'Order',
  columnVisible: 'Visibility',
  columnGrouped: 'Grouping',
  columnIcon: 'Icon',
  columnActions: '',
  visibleAuto: 'Auto',
  visibleShow: 'Show',
  visibleHide: 'Hide',
  groupedAuto: 'Auto',
  groupedGroup: 'Group',
  groupedFlatten: 'Flatten',
  sourceTypeHint: '* matches every type',
  roleHint: 'e.g. {example}',
  addRule: 'Add rule',
  removeRule: 'Remove',
  save: 'Save',
  reload: 'Reload tree navigation rules',
  export: 'Export',
  import: 'Import',
  empty: 'No rules yet — every association uses its defaults.',
  saveSuccess: 'Tree navigation configuration saved.',
  saveError: 'Failed to save the tree navigation configuration.',
  loadError: 'Failed to load the tree navigation configuration.',
  exportNothing: 'Save the configuration before exporting it.',
  exportError: 'Failed to export the tree navigation configuration.',
  importSuccess: 'Import completed successfully.',
  importError: 'Failed to import the tree navigation configuration.',
  perspectivesTitle: 'Tree perspectives',
  perspectivesDescription:
    'Switchable tree roots offered next to the built-in Spatial perspective. A Type perspective roots on all instances of a CK type and, at the root level, shows only its primary and secondary roles (deeper levels use auto-discovery).',
  columnKey: 'Key',
  columnPerspectiveName: 'Label',
  columnRootMode: 'Root',
  columnRootType: 'Root CK type',
  columnPrimaryRole: 'Primary role',
  columnPrimaryDirection: 'Direction',
  columnSecondaryRoles: 'Secondary roles',
  rootModeSpatial: 'Spatial',
  rootModeType: 'Type',
  directionInbound: 'Inbound',
  directionOutbound: 'Outbound',
  secondaryRolesHint: 'comma-separated role ids',
  addPerspective: 'Add perspective',
  perspectivesEmpty: 'No extra perspectives — only the built-in Spatial view.',
};

/** The role id shown in the `{example}` placeholder of `roleHint` (a technical id, never translated). */
export const TREE_NAVIGATION_ROLE_HINT_EXAMPLE = 'EnergyIQ/SpaceSensors';

/** Namespace of the editor's translation keys. */
export const TREE_NAVIGATION_SETTINGS_I18N_PREFIX = 'MM.OCTO_UI.TREE_NAVIGATION_SETTINGS';

/** The translation key of a member, e.g. `MM.OCTO_UI.TREE_NAVIGATION_SETTINGS.save`. */
export function treeNavigationSettingsMessageKey(member: keyof TreeNavigationSettingsMessages): string {
  return `${TREE_NAVIGATION_SETTINGS_I18N_PREFIX}.${member}`;
}

/**
 * The editor's texts as a signal (injection context only): a member of `overrides()` (the `messages`
 * input) wins, then the host translation (`MM_TRANSLATE`), then the English default. The signal reads
 * `MM_LANGUAGE`, so templates and option lists follow a language switch without a reload.
 */
export function injectTreeNavigationSettingsMessages(
  overrides: () => Partial<TreeNavigationSettingsMessages> | null | undefined,
): Signal<TreeNavigationSettingsMessages> {
  const t = injectMmT();
  return computed(() => {
    const out = { ...DEFAULT_TREE_NAVIGATION_SETTINGS_MESSAGES };
    for (const member of Object.keys(out) as (keyof TreeNavigationSettingsMessages)[]) {
      out[member] = t(treeNavigationSettingsMessageKey(member), null, DEFAULT_TREE_NAVIGATION_SETTINGS_MESSAGES[member]);
    }
    for (const [member, value] of Object.entries(overrides() ?? {})) {
      if (typeof value === 'string') {
        out[member as keyof TreeNavigationSettingsMessages] = value;
      }
    }
    out.roleHint = out.roleHint.replace('{example}', TREE_NAVIGATION_ROLE_HINT_EXAMPLE);
    return out;
  });
}
