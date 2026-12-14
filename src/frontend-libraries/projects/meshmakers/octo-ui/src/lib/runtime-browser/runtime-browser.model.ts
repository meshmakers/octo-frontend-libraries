import { MmTranslate, injectMmT } from '@meshmakers/shared-ui';
import type { ListViewMessages } from '@meshmakers/shared-ui';
import type { CkTypeSelectorInputMessages } from '../ck-type-selector-input/ck-type-selector-input.messages';
import type { PropertyGridMessages } from '../property-grid/property-grid.messages';

/**
 * Translatable messages for the RuntimeBrowser components.
 * Pass translated strings to override the English defaults.
 */
export interface RuntimeBrowserMessages {
  /**
   * Messages forwarded to the embedded ck-type-selector-input
   * (rendered by the create-editor flow).
   */
  ckTypeSelectorInput?: Partial<CkTypeSelectorInputMessages>;

  /**
   * Messages forwarded to the embedded property-grid
   * (attributes tab in entity detail view).
   */
  propertyGrid?: Partial<PropertyGridMessages>;

  /**
   * Messages forwarded to the embedded list-view
   * (associations tab in entity detail view: column headers, pager,
   * Excel/PDF/Refresh tooltips).
   */
  listView?: Partial<ListViewMessages>;

  /** Header label for record card in attributes-group. Default: "Record" */
  recordLabel?: string;

  /** Back button on the standalone entity-detail page. Default: "Back" */
  back?: string;

  /** Hint above a RECORD_ARRAY tabstrip in attributes-group. */
  recordArrayHint?: string;
  /** Hint above an optional RECORD section in attributes-group. */
  recordHint?: string;
  /** "Add" button for RECORD_ARRAY items. Default: "Add" */
  addRecord?: string;
  /** "Remove" button for RECORD_ARRAY items. Default: "Remove" */
  removeRecord?: string;
  /** "Load" button for optional RECORD. Default: "Load" */
  loadRecord?: string;
  /** "Unload" button for optional RECORD. Default: "Unload" */
  unloadRecord?: string;
  /** Hint for GEO longitude input. */
  longitudeHint?: string;
  /** Hint for GEO latitude input. */
  latitudeHint?: string;
  /** Hint under a write-only secret field in the edit form (AB#5542). */
  secretWriteOnlyHint?: string;
  /** Warning when an edited field could not be saved because its value is not fully loaded (secret inside, AB#5542). */
  recordWithSecretNotSaved?: string;

  /**
   * Drag-and-drop messages for the binary attribute drop zone
   * (forwarded to <kendo-fileselect-messages>).
   */
  dragDrop?: {
    /** Drop-zone hint label. Default: 'Drop files here to upload' */
    dropZone?: string;
    /** Error shown when a file exceeds the size limit. Default: 'File size too large.' */
    errorFileTooBig?: string;
    /** Error shown when the file extension is not allowed. Default: 'File type not allowed.' */
    errorInvalidType?: string;
    /** Error shown when file upload fails. Default: 'File failed to upload.' */
    errorUploadFailed?: string;
  };

  /**
   * Labels/tooltips for the binary reference (file picker) editor,
   * shown when a BINARY attribute is restored from stored base64 data.
   */
  binaryReference?: {
    /** Inline label text. Default: 'Preview (restored from stored data)' */
    label?: string;
    /** Tooltip on the label span. Default: 'Content and size are from stored data. File name is a placeholder because the original name is not stored.' */
    tooltip?: string;
  };

  /**
   * Labels/tooltips for the reference preview component,
   * shown when a BINARY_LINKED attribute is a synthetic reference file.
   */
  referencePreview?: {
    /** Inline label text. Default: 'Preview (reference file)' */
    label?: string;
    /** Tooltip on the label span. Default: 'Shows metadata of an existing file in the system; content is not loaded. Replace with a file to change.' */
    tooltip?: string;
  };

  /**
   * Generic error messages emitted by mm-attribute-field.
   */
  attributeField?: {
    /** Validation error shown below a field when it is invalid and dirty/touched. Default: 'This field is required or invalid.' */
    errorMessage?: string;
  };

  title: string;
  /** @deprecated No longer rendered since the page uses `mm-page` (AB#5526). */
  badgeLabel: string;
  /** @deprecated No longer rendered since the page uses `mm-page` (AB#5526). */
  titlePrefix: string;
  /** @deprecated No longer rendered — the LCARS "READY" footer was removed (AB#5526). */
  ready: string;
  selectItem: string;
  noPropertiesAvailable: string;
  constructionKitModel: string;
  constructionKitModels: string;
  fullName: string;
  semanticName: string;
  modelName: string;
  version: string;
  state: string;
  selectTypeFromTree: string;
  browseModelsAndTypes: string;
  type: string;
  abstract: string;
  final: string;
  base: string;
  runtimeEntities: string;
  runtimeId: string;
  typeId: string;
  entityIdentifier: string;
  wellKnownName: string;
  entityInformation: string;
  loadingEntityDetails: string;
  retry: string;
  attributes: string;
  associations: string;
  direction: string;
  role: string;
  relatedType: string;
  relatedEntity: string;
  all: string;
  inbound: string;
  outbound: string;
  allRoles: string;
  allTypes: string;
  entityId: string;
  viewDetails: string;
  copyToClipboard: string;
  copyEntityIdentifierToClipboard: string;
  goToEntity: string;
  refresh: string;
  create: string;
  edit: string;
  delete: string;
  /** Danger confirmation of the toolbar Delete (AB#5579); `{name}` = entity name. Missing = English default. */
  confirmDeleteEntityTitle?: string;
  /** What the toolbar Delete loses. */
  confirmDeleteEntityConsequence?: string;
  /** Confirming button of the toolbar Delete (verb + object). */
  confirmDeleteEntityConfirmText?: string;
  createEntity: string;
  updateEntity: string;
  name: string;
  runtimeCkTypeId: string;
  targetLocation: string;
  rootLevel: string;
  entityType: string;
  selectType: string;
  selectTypePrompt: string;
  /** Heading of the required relations of the new entity in the create form. Missing = English default. */
  requiredRelations?: string;
  /** Label of the target location when Create was opened for a related entity. */
  relatedTo?: string;
  /** Placeholder of a required relation picker; `{type}` = target type name. */
  requiredRelationPlaceholder?: string;
  /** Message under an empty required relation; `{relation}` = relation name. */
  requiredRelationMissing?: string;
  /** Line above Save while required relations are empty; `{relations}` = their names. */
  missingRequiredRelations?: string;
  /** Shown while the required relations of the chosen type load. */
  requiredRelationsLoading?: string;
  /** Shown when the required relations of the chosen type cannot be loaded (Save stays disabled). */
  requiredRelationsLoadFailed?: string;
  /** Shown when no entity of a relation's target type exists; `{type}` = target type name. */
  noRelationCandidates?: string;
  /** Shown when the candidate list of a relation was cut; `{count}` shown, `{total}` existing. */
  relationCandidatesTruncated?: string;
  /** Shown when the candidates of a relation cannot be loaded. */
  relationCandidatesLoadFailed?: string;
  /** Action of the entity detail page that opens Create in relation to the shown entity. */
  addRelatedEntity?: string;
  /** Shown in Create for a related entity when no type can be related to it. */
  noRelatedTypes?: string;
  /** Shown when the types that can be related to an entity cannot be loaded. */
  relatedTypesLoadFailed?: string;
  save: string;
  cancel: string;
  longitude: string;
  latitude: string;
  resetToInitialValue: string;
  attributesFor: string;
  couldNotLoadEntityDetails: string;
  failedToLoadEntityDetails: string;
  entityNotFound?: string;
  entityIdInvalidFormat?: string;
  copiedToClipboard: string;
  failedToCopyToClipboard: string;
  downloadNotAvailable: string;
  failedToLoadDownloadInfo: string;
  missingRequiredIdentifiers: string;
  failedToCreateEntity: string;
  failedToUpdateEntity: string;
  goToEntityTitle: string;
  goToEntityPrompt: string;
  go: string;
  created: string;
  modified: string;
  dataMapping: string;
  mappingTarget: string;
  mappingSourceAttributePath: string;
  mappingTargetAttributePath: string;
  mappingExpression: string;
  mappingExpressionHint: string;
  selectTargetEntity: string;
  removeMapping: string;
  saveMapping: string;
  noMappingConfigured: string;
  mappingSaved: string;
  mappingRemoved: string;
  failedToSaveMapping: string;
  failedToLoadMapping: string;

  /** Toast text emitted when user tries to move a tree item INTO the root. */
  treeMoveToRootUnsupported?: string;
  /** Toast text emitted when user tries to drop a tree item directly ON the root node. */
  treeMoveOnRootUnsupported?: string;

  /** Card header prefix for each mapping card: "MAPPING N". Default: "MAPPING" */
  mappingHeader?: string;
  /** Tooltip / accessible name of a mapping card's remove button (AB#5579). */
  mappingRemove?: string;
  /** Label for the source data point row. Default: "Source Data Point" */
  mappingSourceDataPoint?: string;
  /** Label for the "Add Mapping" toolbar button. Default: "+ Add Mapping" */
  mappingAddMapping?: string;
  /** Label for the "Save All Mappings" button. Default: "Save All Mappings" */
  mappingSaveAll?: string;
  /** Placeholder shown when a target entity or attribute is not configured. Default: "(not set)" */
  mappingNotSet?: string;
  /** Label for the "Select..." / "Change..." picker buttons. Default: "Select..." */
  mappingSelect?: string;
  /** Empty-state hint shown when no mappings exist. Default: "No data point mappings configured yet." */
  mappingNoneConfigured?: string;

  /** Label before the tree perspective switcher (AB#4263). Default: "Perspective" */
  perspective?: string;

  /** Heading of the empty state of a type without entities. Default: "No entities of this type yet" */
  noEntitiesOfType?: string;
  /** Text below that heading. Default: "Entities of this type appear here once they are created." */
  noEntitiesOfTypeText?: string;
  /** Text of the root node of the models in the tree. Default: "CK Models" */
  ckModelsRoot?: string;
  /**
   * Entry at the end of the tree roots when more exist (AB#8909); `{loaded}` and `{total}` are
   * replaced by the counts. Default: "Load more ({loaded} of {total})"
   */
  treeLoadMore?: string;
  /** Text of that entry while the next page loads. Default: "Loading…" */
  treeLoading?: string;
  /** Entry that replaces tree roots that failed to load; selecting it retries. Default: "Could not load the entries. Select to retry." */
  treeLoadError?: string;
  /** Name of the built-in tree perspective in the perspective switcher. Default: "Spatial" */
  spatialPerspective?: string;
  /** Tooltip of the undo button of a changed attribute field. Default: "Undo change" */
  undoChange?: string;
  /** Tooltip of the navigate button of a mapping target. Default: "Navigate to entity" */
  navigateToEntity?: string;
  /** Title of the danger confirmation before a mapping is deleted; `{name}` = mapping name. Default: "Delete mapping {name}?" */
  deleteMappingConfirmTitle?: string;
  /** Consequence text of that confirmation. Default: "The data point mapping is erased. This cannot be undone." */
  deleteMappingConsequence?: string;
  /** Confirm button of that confirmation. Default: "Delete mapping" */
  deleteMappingConfirm?: string;
  /** Title of the entity selector that picks a mapping target. Default: "Select Mapping Target Entity" */
  selectMappingTargetTitle?: string;
}

/**
 * Default English messages for the RuntimeBrowser components.
 */
export const DEFAULT_RUNTIME_BROWSER_MESSAGES: RuntimeBrowserMessages = {
  recordLabel: 'Record',
  back: 'Back',
  recordArrayHint:
    'Add records to this array. Remove to delete the selected record. Empty arrays are not saved.',
  recordHint:
    'Load attributes to edit this optional record. Unload to remove all data and clear validation.',
  addRecord: 'Add',
  removeRecord: 'Remove',
  loadRecord: 'Load',
  unloadRecord: 'Unload',
  longitudeHint:
    'The longitude of the point on the Earth surface (-180 to 180 degrees).',
  latitudeHint:
    'The latitude of the point on the Earth surface (-90 to 90 degrees).',
  secretWriteOnlyHint: 'Write-only. The stored value is never shown; leave empty to keep it.',
  recordWithSecretNotSaved:
    'Some changed fields contain secret values that are never loaded here; those changes were not saved.',
  title: 'Runtime Browser',
  badgeLabel: 'Entities & Data',
  titlePrefix: 'REPOSITORY',
  ready: 'READY',
  selectItem: 'Select an item from the tree to view its details',
  noPropertiesAvailable: 'No properties available for this entity',
  constructionKitModel: 'Construction Kit Model',
  constructionKitModels: 'Construction Kit Models',
  fullName: 'Full Name',
  semanticName: 'Semantic Name',
  modelName: 'Model Name',
  version: 'Version',
  state: 'State',
  selectTypeFromTree: 'Select a type from the tree to view its details.',
  browseModelsAndTypes:
    'Browse available construction kit models and their types.',
  type: 'Type',
  abstract: 'Abstract',
  final: 'Final',
  base: 'Base',
  runtimeEntities: 'Runtime Entities',
  runtimeId: 'Runtime ID',
  typeId: 'Type ID',
  entityIdentifier: 'Entity Identifier',
  wellKnownName: 'Well Known Name',
  entityInformation: 'Entity Information',
  loadingEntityDetails: 'Loading entity details...',
  retry: 'Retry',
  attributes: 'Attributes',
  associations: 'Associations',
  direction: 'Direction',
  role: 'Role',
  relatedType: 'Related Type',
  relatedEntity: 'Related Entity',
  all: 'All',
  inbound: 'Inbound',
  outbound: 'Outbound',
  allRoles: 'All roles',
  allTypes: 'All types',
  entityId: 'Entity ID',
  viewDetails: 'View Details',
  copyToClipboard: 'Copy to clipboard',
  copyEntityIdentifierToClipboard: 'Copy entity identifier to clipboard',
  goToEntity: 'Goto Entity',
  refresh: 'Refresh',
  create: 'Create',
  edit: 'Edit',
  delete: 'Delete',
  confirmDeleteEntityTitle: 'Delete {name}?',
  confirmDeleteEntityConsequence: 'The entity and all its child entities are erased. This cannot be undone.',
  confirmDeleteEntityConfirmText: 'Delete entity',
  createEntity: 'Create Entity',
  updateEntity: 'Update Entity',
  name: 'Name',
  runtimeCkTypeId: 'Runtime CK Type ID',
  targetLocation: 'Target Location',
  rootLevel: 'Root Level',
  entityType: 'Entity Type',
  selectType: 'Select Type...',
  selectTypePrompt:
    'Please select an Entity Type to configure attributes.',
  requiredRelations: 'Required relations',
  relatedTo: 'Related to',
  requiredRelationPlaceholder: 'Select {type}...',
  requiredRelationMissing: 'Select the {relation}. It is required.',
  missingRequiredRelations: 'Required relations missing: {relations}',
  requiredRelationsLoading: 'Loading the relations of this type...',
  requiredRelationsLoadFailed:
    'The relations of this type could not be loaded, so the entity cannot be created. Choose the type again to retry.',
  noRelationCandidates: 'No {type} exists yet. Create one first.',
  relationCandidatesTruncated: 'Showing the first {count} of {total}.',
  relationCandidatesLoadFailed: 'The entities for this relation could not be loaded.',
  addRelatedEntity: 'Add related entity',
  noRelatedTypes: 'No entity type can be related to this entity.',
  relatedTypesLoadFailed: 'The entity types that can be related to this entity could not be loaded.',
  save: 'Save',
  cancel: 'Cancel',
  longitude: 'Longitude (X)',
  latitude: 'Latitude (Y)',
  resetToInitialValue: 'Reset to initial value',
  attributesFor: 'Attributes for',
  couldNotLoadEntityDetails: 'Could not load entity details',
  failedToLoadEntityDetails: 'Failed to load entity details',
  entityNotFound: 'Entity not found',
  entityIdInvalidFormat: 'Invalid entity ID format',
  copiedToClipboard: 'copied to clipboard',
  failedToCopyToClipboard: 'Failed to copy to clipboard',
  downloadNotAvailable: 'Download not available for this file',
  failedToLoadDownloadInfo: 'Failed to download the file',
  missingRequiredIdentifiers:
    'Missing required identifiers to create an entity.',
  failedToCreateEntity: 'Failed to create entity. Please try again.',
  failedToUpdateEntity: 'Failed to update entity. Please try again.',
  goToEntityTitle: 'Go to Entity',
  goToEntityPrompt: 'Enter entity identifier in format "ckTypeId@rtId":',
  go: 'Go',
  created: 'Created',
  modified: 'Modified',
  dataMapping: 'Data Mapping',
  mappingTarget: 'Target Entity',
  mappingSourceAttributePath: 'Source Attribute Path',
  mappingTargetAttributePath: 'Target Attribute Path',
  mappingExpression: 'Expression',
  mappingExpressionHint: 'Variable: value. Functions: abs(), min(), max(), round(). Ternary: value > 0 ? value : 0',
  selectTargetEntity: 'Select Target Entity...',
  removeMapping: 'Remove Mapping',
  saveMapping: 'Save Mapping',
  noMappingConfigured: 'No data mapping configured. Select a target entity to map this data point.',
  mappingSaved: 'Data mapping saved successfully',
  mappingRemoved: 'Data mapping removed',
  failedToSaveMapping: 'Failed to save data mapping',
  failedToLoadMapping: 'Failed to load data mapping',
  treeMoveToRootUnsupported: 'Moving item to the root of the tree is not supported',
  treeMoveOnRootUnsupported: 'Moving item on the root of the tree is not supported',
  mappingHeader: 'MAPPING',
  mappingRemove: 'Remove mapping',
  mappingSourceDataPoint: 'Source Data Point',
  mappingAddMapping: '+ Add Mapping',
  mappingSaveAll: 'Save All Mappings',
  mappingNotSet: '(not set)',
  mappingSelect: 'Select...',
  mappingNoneConfigured: 'No data point mappings configured yet.',
  perspective: 'Perspective',
  noEntitiesOfType: 'No entities of this type yet',
  noEntitiesOfTypeText: 'Entities of this type appear here once they are created.',
  ckModelsRoot: 'CK Models',
  treeLoadMore: 'Load more ({loaded} of {total})',
  treeLoading: 'Loading…',
  treeLoadError: 'Could not load the entries. Select to retry.',
  spatialPerspective: 'Spatial',
  undoChange: 'Undo change',
  navigateToEntity: 'Navigate to entity',
  deleteMappingConfirmTitle: 'Delete mapping {name}?',
  deleteMappingConsequence: 'The data point mapping is erased. This cannot be undone.',
  deleteMappingConfirm: 'Delete mapping',
  selectMappingTargetTitle: 'Select Mapping Target Entity',
  dragDrop: {
    dropZone: 'Drop files here to upload',
    errorFileTooBig: 'File size too large.',
    errorInvalidType: 'File type not allowed.',
    errorUploadFailed: 'File failed to upload.',
  },
  binaryReference: {
    label: 'Preview (restored from stored data)',
    tooltip: 'Content and size are from stored data. File name is a placeholder because the original name is not stored.',
  },
  referencePreview: {
    label: 'Preview (reference file)',
    tooltip: 'Shows metadata of an existing file in the system; content is not loaded. Replace with a file to change.',
  },
  attributeField: {
    errorMessage: 'This field is required or invalid.',
  },
};

/**
 * The nested text groups of {@link RuntimeBrowserMessages} the runtime browser translates itself
 * (key `MM.OCTO_UI.RUNTIME_BROWSER.<group>.<member>`). `propertyGrid` and `listView` are not among
 * them: they are the messages of other components, which translate their own texts.
 */
export const RUNTIME_BROWSER_TEXT_GROUPS = ['dragDrop', 'binaryReference', 'referencePreview', 'attributeField'] as const;

/** A nested text group of {@link RuntimeBrowserMessages}, see {@link RUNTIME_BROWSER_TEXT_GROUPS}. */
export type RuntimeBrowserTextGroup = (typeof RUNTIME_BROWSER_TEXT_GROUPS)[number];

/** Prefix of the translation keys of {@link RuntimeBrowserMessages} in `octo-ui/i18n/*.json`. */
export const RUNTIME_BROWSER_I18N_PREFIX = 'MM.OCTO_UI.RUNTIME_BROWSER';

/** The text members of {@link DEFAULT_RUNTIME_BROWSER_MESSAGES} (the nested message objects excluded). */
export type RuntimeBrowserTextMember = {
  [K in keyof RuntimeBrowserMessages]-?: NonNullable<RuntimeBrowserMessages[K]> extends string ? K : never;
}[keyof RuntimeBrowserMessages];

/** The translation key of a text member, e.g. `MM.OCTO_UI.RUNTIME_BROWSER.back`. */
export function runtimeBrowserMessageKey(member: RuntimeBrowserTextMember): string {
  return `${RUNTIME_BROWSER_I18N_PREFIX}.${member}`;
}

/** The translation key of a member of a nested text group, e.g. `MM.OCTO_UI.RUNTIME_BROWSER.dragDrop.dropZone`. */
export function runtimeBrowserGroupMessageKey(group: RuntimeBrowserTextGroup, member: string): string {
  return `${RUNTIME_BROWSER_I18N_PREFIX}.${group}.${member}`;
}

/**
 * The runtime browser texts in the host's language: every text member of
 * {@link DEFAULT_RUNTIME_BROWSER_MESSAGES}, and every member of its nested text groups
 * ({@link RUNTIME_BROWSER_TEXT_GROUPS}), is looked up through the shared-ui translation hook
 * (`MM_TRANSLATE`); a member the host does not translate keeps its English default. Placeholders
 * keep the `{name}` form the components fill in.
 */
export function translateRuntimeBrowserMessages(t: MmTranslate): RuntimeBrowserMessages {
  const out: Record<string, unknown> = {};
  for (const [member, value] of Object.entries(DEFAULT_RUNTIME_BROWSER_MESSAGES)) {
    if (typeof value === 'string') {
      out[member] = t(runtimeBrowserMessageKey(member as RuntimeBrowserTextMember), null, value);
    }
  }
  for (const group of RUNTIME_BROWSER_TEXT_GROUPS) {
    const defaults = (DEFAULT_RUNTIME_BROWSER_MESSAGES[group] ?? {}) as Record<string, string>;
    out[group] = Object.fromEntries(
      Object.entries(defaults).map(([member, text]) => [member, t(runtimeBrowserGroupMessageKey(group, member), null, text)]),
    );
  }
  return { ...DEFAULT_RUNTIME_BROWSER_MESSAGES, ...out } as RuntimeBrowserMessages;
}

/**
 * A resolver for the runtime browser components (injection context only): host overrides
 * (`messages` input, `RUNTIME_BROWSER_MESSAGES`) win, then the host's translation (`MM_TRANSLATE`),
 * then the English defaults. It reads `MM_LANGUAGE`, so a `computed()` around it follows a
 * language switch without a reload. An override of a nested text group
 * ({@link RUNTIME_BROWSER_TEXT_GROUPS}) is merged member by member, so a host that overrides one
 * member keeps the translation of the others.
 */
export function injectRuntimeBrowserMessages(): (overrides?: Partial<RuntimeBrowserMessages> | null) => RuntimeBrowserMessages {
  const t = injectMmT();
  return (overrides) => {
    const defined: Record<string, unknown> = overrides
      ? Object.fromEntries(Object.entries(overrides).filter(([, v]) => v !== undefined))
      : {};
    const translated = translateRuntimeBrowserMessages(t);
    for (const group of RUNTIME_BROWSER_TEXT_GROUPS) {
      const override = defined[group];
      if (override && typeof override === 'object') {
        const members = Object.fromEntries(Object.entries(override).filter(([, v]) => v !== undefined));
        defined[group] = { ...translated[group], ...members };
      }
    }
    return { ...translated, ...defined } as RuntimeBrowserMessages;
  };
}
