import type { WidgetFilterConfig } from '../../models/meshboard.models';
import type { QueryFamily } from '../../utils/query-family';
import { normalizeTimeShift } from '../../utils/time-shift';
import {
  DEFAULT_PROCESS_BINDING_NAME,
  DiagramPropertyMapping,
  ProcessWidgetBinding,
  ProcessWidgetConfig
} from './process-widget-config.model';
import { processAggregateIssue } from './process-value-aggregation';
import { formatMeshBoardMessage } from '../../utils/meshboard-messages';

/** Translation area of the Process Widget binding validation: keys `MM.OCTO_MESHBOARD.PROCESS_WIDGET_BINDINGS.<member>`. */
export const PROCESS_WIDGET_BINDINGS_I18N_AREA = 'PROCESS_WIDGET_BINDINGS';
/** English defaults of the Process Widget binding validation texts (mirrored in i18n/en.json). */
export const DEFAULT_PROCESS_WIDGET_BINDINGS_MESSAGES = {
  entityBindingNeedsRtId: 'Runtime entity binding needs an rtId or an entity selector',
  entityBindingNeedsCkType: 'Runtime entity binding needs a CK type',
  queryBindingNeedsQuery: 'Persistent query binding needs a query rtId',
  unknownBindingMode: 'Unknown binding mode \'{mode}\'',
  bindingWithoutName: 'A binding has no name',
  duplicateBindingName: 'Duplicate binding name \'{name}\'',
  selectorNotOnBoard: 'Entity selector \'{selector}\' does not exist on the board',
  mappingUnknownBinding: 'Mapping of \'{property}\' refers to unknown binding \'{name}\'',
  mappingAggregateIssue: 'Mapping of \'{property}\': {issue}; the first row is used',
  aggregateNeedsColumn: 'Aggregate \'{aggregate}\' needs a column mapping; an attribute mapping reads one entity',
  aggregateUnknown: 'Unknown aggregate \'{aggregate}\'',
  aggregateNeedsQuery: 'Aggregate \'{aggregate}\' needs a persistent query binding; a runtime entity binding loads one entity',
  aggregateNeedsNumber: 'Aggregate \'{aggregate}\' needs a number property, not \'{type}\'',
};

/** The texts of the binding validation (English defaults, or the host language from the caller). */
export type ProcessWidgetBindingsTexts = typeof DEFAULT_PROCESS_WIDGET_BINDINGS_MESSAGES;

/**
 * Helpers for the named data bindings of the Process Widget (AB#8023):
 * reading the legacy single-binding fields as one implicit binding, choosing
 * the binding of a mapping, validating a config and (de)serializing bindings.
 */

/** A problem found by {@link validateProcessWidgetBindings}. */
export interface ProcessBindingIssue {
  /** Binding the issue belongs to, if any. */
  bindingName?: string;
  /** Property of a mapping the issue belongs to, if any. */
  propertyId?: string;
  /** User-readable description, in the language of the texts passed to the validation (default English). */
  message: string;
}

/**
 * The legacy single-binding fields read as one binding named
 * {@link DEFAULT_PROCESS_BINDING_NAME}, or `undefined` when the legacy mode is
 * absent or `'none'`.
 */
export function legacyProcessBinding(config: ProcessWidgetConfig): ProcessWidgetBinding | undefined {
  const mode = config.dataBindingMode;
  if (!mode || mode === 'none') {
    return undefined;
  }
  return {
    name: DEFAULT_PROCESS_BINDING_NAME,
    mode,
    ckTypeId: config.bindingCkTypeId,
    rtId: config.bindingRtId,
    queryRtId: config.bindingQueryRtId,
    queryName: config.bindingQueryName,
    queryFamily: config.bindingQueryFamily,
    ignoreTimeFilter: config.bindingIgnoreTimeFilter,
    entitySelectorId: config.bindingEntitySelectorId,
    filters: config.bindingFilters
  };
}

/** `true` when the config uses the named `bindings` list instead of the legacy fields. */
export function hasNamedProcessBindings(config: ProcessWidgetConfig): boolean {
  return Array.isArray(config.bindings) && config.bindings.length > 0;
}

/**
 * The bindings the widget loads: the named `bindings` when present, otherwise
 * the implicit legacy binding (or none).
 */
export function resolveProcessBindings(config: ProcessWidgetConfig): ProcessWidgetBinding[] {
  if (hasNamedProcessBindings(config)) {
    return config.bindings!;
  }
  const legacy = legacyProcessBinding(config);
  return legacy ? [legacy] : [];
}

/** The binding name a mapping reads from (`default` when absent). */
export function mappingBindingName(mapping: DiagramPropertyMapping): string {
  return mapping.bindingName || DEFAULT_PROCESS_BINDING_NAME;
}

/**
 * The config problem of a single binding, or `undefined` when it can load.
 * A runtime-entity binding needs a CK type (or a selector to take it from) and
 * an rtId or an entity selector; a query binding needs a query rtId.
 */
export function processBindingConfigError(
  binding: ProcessWidgetBinding,
  texts: ProcessWidgetBindingsTexts = DEFAULT_PROCESS_WIDGET_BINDINGS_MESSAGES
): string | undefined {
  if (binding.mode === 'runtimeEntity') {
    if (!binding.rtId && !binding.entitySelectorId) {
      return texts.entityBindingNeedsRtId;
    }
    if (!binding.ckTypeId && !binding.entitySelectorId) {
      return texts.entityBindingNeedsCkType;
    }
    return undefined;
  }
  if (binding.mode === 'persistentQuery') {
    return binding.queryRtId ? undefined : texts.queryBindingNeedsQuery;
  }
  return formatMeshBoardMessage(texts.unknownBindingMode, { mode: String((binding as { mode?: unknown }).mode) });
}

/**
 * Validates the bindings and mappings of a Process Widget config (AB#8023):
 * empty or duplicate binding names, bindings that cannot load (see
 * {@link processBindingConfigError}), selectors that do not exist on the board
 * (only checked when `knownSelectorIds` is given), and mappings that refer to an
 * unknown binding. A legacy config is validated like its implicit binding; a
 * config without any binding has no issues.
 *
 * Aggregates (AB#8024): an unknown aggregate, or one other than `first` on a
 * runtime-entity binding, an `attribute` mapping or — when `propertyTypes` is
 * given — a non-`number` property, is reported; the widget then reads the
 * first row.
 *
 * @param propertyTypes Type per diagram property id (`transformProperties`), when the diagram is known.
 * @param texts Texts of the messages (default English; a component passes its translated table).
 */
export function validateProcessWidgetBindings(
  config: ProcessWidgetConfig,
  knownSelectorIds?: readonly string[],
  propertyTypes?: ReadonlyMap<string, string>,
  texts: ProcessWidgetBindingsTexts = DEFAULT_PROCESS_WIDGET_BINDINGS_MESSAGES
): ProcessBindingIssue[] {
  const issues: ProcessBindingIssue[] = [];
  const bindings = resolveProcessBindings(config);
  const names = new Set<string>();

  for (const binding of bindings) {
    if (!binding.name || !binding.name.trim()) {
      issues.push({ message: texts.bindingWithoutName });
      continue;
    }
    if (names.has(binding.name)) {
      issues.push({ bindingName: binding.name, message: formatMeshBoardMessage(texts.duplicateBindingName, { name: binding.name }) });
    }
    names.add(binding.name);

    const error = processBindingConfigError(binding, texts);
    if (error) {
      issues.push({ bindingName: binding.name, message: error });
    }
    if (binding.entitySelectorId && knownSelectorIds && !knownSelectorIds.includes(binding.entitySelectorId)) {
      issues.push({
        bindingName: binding.name,
        message: formatMeshBoardMessage(texts.selectorNotOnBoard, { selector: binding.entitySelectorId })
      });
    }
  }

  // Only report unknown names when the widget has bindings at all — a widget
  // without data binding keeps stale mappings silently, as before.
  if (bindings.length > 0) {
    for (const mapping of config.propertyMappings ?? []) {
      const name = mappingBindingName(mapping);
      if (!names.has(name)) {
        issues.push({
          bindingName: name,
          propertyId: mapping.propertyId,
          message: formatMeshBoardMessage(texts.mappingUnknownBinding, { property: mapping.propertyId, name })
        });
      }
      const aggregateIssue = mappingAggregateIssue(mapping, bindings.find(b => b.name === name), propertyTypes, texts);
      if (aggregateIssue) {
        issues.push({
          bindingName: name,
          propertyId: mapping.propertyId,
          message: formatMeshBoardMessage(texts.mappingAggregateIssue, { property: mapping.propertyId, issue: aggregateIssue })
        });
      }
    }
  }

  return issues;
}

/**
 * Why a mapping's `aggregate` cannot apply (AB#8024), or `undefined`. Besides
 * {@link processAggregateIssue} an `attribute` mapping cannot aggregate: it
 * reads one entity.
 */
export function mappingAggregateIssue(
  mapping: DiagramPropertyMapping,
  binding: ProcessWidgetBinding | undefined,
  propertyTypes?: ReadonlyMap<string, string>,
  texts: ProcessWidgetBindingsTexts = DEFAULT_PROCESS_WIDGET_BINDINGS_MESSAGES
): string | undefined {
  const issue = processAggregateIssue(mapping.aggregate, propertyTypes?.get(mapping.propertyId), binding?.mode, texts);
  if (issue) {
    return issue;
  }
  if (mapping.aggregate && mapping.aggregate !== 'first' && mapping.sourceType === 'attribute') {
    return formatMeshBoardMessage(texts.aggregateNeedsColumn, { aggregate: mapping.aggregate });
  }
  return undefined;
}

/**
 * Reads persisted `bindings` (JSON/YAML seed) into typed bindings. Entries that
 * are not objects or have an unknown mode are dropped; returns `undefined` when
 * nothing usable is left, so a config without bindings stays without the key.
 */
export function parsePersistedProcessBindings(raw: unknown): ProcessWidgetBinding[] | undefined {
  if (!Array.isArray(raw)) {
    return undefined;
  }
  const bindings: ProcessWidgetBinding[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') {
      continue;
    }
    const e = entry as Record<string, unknown>;
    if (e['mode'] !== 'runtimeEntity' && e['mode'] !== 'persistentQuery') {
      console.warn('[ProcessWidget] Ignoring binding with unknown mode:', e['name'], e['mode']);
      continue;
    }
    bindings.push(compactBinding({
      name: typeof e['name'] === 'string' ? e['name'] : '',
      mode: e['mode'],
      ckTypeId: e['ckTypeId'] as string | undefined,
      rtId: e['rtId'] as string | undefined,
      queryRtId: e['queryRtId'] as string | undefined,
      queryName: e['queryName'] as string | undefined,
      queryFamily: e['queryFamily'] as QueryFamily | undefined,
      ignoreTimeFilter: e['ignoreTimeFilter'] as boolean | undefined,
      timeShift: normalizeTimeShift(e['timeShift']),
      entitySelectorId: e['entitySelectorId'] as string | undefined,
      filters: e['filters'] as WidgetFilterConfig[] | undefined
    }));
  }
  return bindings.length > 0 ? bindings : undefined;
}

/**
 * Serializes bindings for persistence: only set keys are written
 * (`ignoreTimeFilter` only when `true`, `filters` only when non-empty).
 */
export function toPersistedProcessBindings(bindings: readonly ProcessWidgetBinding[]): ProcessWidgetBinding[] {
  return bindings.map(compactBinding);
}

function compactBinding(binding: ProcessWidgetBinding): ProcessWidgetBinding {
  const timeShift = normalizeTimeShift(binding.timeShift);
  return {
    name: binding.name,
    mode: binding.mode,
    ...(binding.ckTypeId && { ckTypeId: binding.ckTypeId }),
    ...(binding.rtId && { rtId: binding.rtId }),
    ...(binding.queryRtId && { queryRtId: binding.queryRtId }),
    ...(binding.queryName && { queryName: binding.queryName }),
    ...(binding.queryFamily && { queryFamily: binding.queryFamily }),
    ...(binding.ignoreTimeFilter === true && { ignoreTimeFilter: true }),
    ...(timeShift && { timeShift }),
    ...(binding.entitySelectorId && { entitySelectorId: binding.entitySelectorId }),
    ...(binding.filters && binding.filters.length > 0 && { filters: binding.filters })
  };
}
