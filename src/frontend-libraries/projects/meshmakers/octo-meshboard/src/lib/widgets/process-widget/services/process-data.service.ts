import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  ProcessDiagramConfig,
  ProcessDiagramRuntimeState,
  ProcessElement,
  ProcessConnection,
  ElementRuntimeData,
  ConnectionRuntimeData,
  ProcessDataBinding,
  Threshold,
  GetProcessDiagramDtoGQL,
  GetProcessDiagramsDtoGQL,
  CreateProcessDiagramDtoGQL,
  UpdateProcessDiagramDtoGQL
} from '@meshmakers/octo-process-diagrams';
import type { GetProcessDiagramsQueryVariablesDto } from '@meshmakers/octo-process-diagrams';
import { FieldFilterDto, SearchFilterTypesDto } from '@meshmakers/octo-services';
import { MeshBoardDataService } from '../../../services/meshboard-data.service';
import { MeshBoardVariableService } from '../../../services/meshboard-variable.service';
import { MeshBoardStateService } from '../../../services/meshboard-state.service';
import { emptyQueryExecutionResult } from '../../../utils/stream-data-scope';
import { QueryExecutorService, QueryExecutionResult, StreamDataExecutionArgs } from '../../../services/query-executor.service';
import { RuntimeEntityData, WidgetFilterConfig } from '../../../models/meshboard.models';
import { ProcessWidgetBinding, ProcessWidgetConfig } from '../process-widget-config.model';
import { legacyProcessBinding, processBindingConfigError, resolveProcessBindings } from '../process-widget-bindings';
import { formatMeshBoardMessage } from '../../../utils/meshboard-messages';
import { PagedReadIncompleteError } from '@meshmakers/shared-ui';

/** Translation area of the Process Widget data errors: keys `MM.OCTO_MESHBOARD.PROCESS_DATA_SERVICE.<member>`. */
export const PROCESS_DATA_SERVICE_I18N_AREA = 'PROCESS_DATA_SERVICE';
/** English defaults of the Process Widget data errors (mirrored in i18n/en.json). */
export const DEFAULT_PROCESS_DATA_SERVICE_MESSAGES = {
  diagramNotFound: 'Process diagram not found: {rtId}',
  createFailed: 'Failed to create process diagram',
  updateWithoutRtId: 'Cannot update diagram without rtId',
  updateFailed: 'Failed to update process diagram',
  unsupportedSourceType: 'Unsupported data source type: {type}',
  elementEntityBindingIncomplete: 'Runtime entity binding requires ckTypeId and rtId',
  entityNotFound: 'Entity not found: {rtId}',
  elementQueryBindingIncomplete: 'Persistent query binding requires queryRtId',
  entityBindingNeedsCkType: 'Runtime entity binding requires a CK Type ID',
  queryBindingNeedsQuery: 'Persistent query binding requires a Query rtId',
  unknownError: 'Unknown error',
  listIncomplete: 'The data could not be read completely',
};

/** The texts of the Process Widget data errors (English defaults, or the host language from the caller). */
export type ProcessDataServiceTexts = typeof DEFAULT_PROCESS_DATA_SERVICE_MESSAGES;

/** Code of a Process Widget data error: a member of {@link DEFAULT_PROCESS_DATA_SERVICE_MESSAGES}. */
export type ProcessDataErrorCode = keyof ProcessDataServiceTexts;

/** An error of the process data service; `message` is English, the UI formats `code` + `values` in its language. */
export class ProcessDataError extends Error {
  constructor(readonly code: ProcessDataErrorCode, readonly values: Readonly<Record<string, string>> = {}) {
    super(formatMeshBoardMessage(DEFAULT_PROCESS_DATA_SERVICE_MESSAGES[code], values));
    this.name = 'ProcessDataError';
  }
}

/**
 * What a binding error says, for a translated text: a data error by code, or an invalid binding
 * configuration (the widget re-validates the binding in its language).
 */
export type BoundDataErrorText =
  | { kind: 'data'; code: ProcessDataErrorCode; values: Readonly<Record<string, string>> }
  | { kind: 'bindingConfig' };

/** The translatable form of a binding load error; `undefined` for other errors (server messages). */
function boundDataErrorText(error: unknown, invalidConfig: boolean): BoundDataErrorText | undefined {
  if (invalidConfig) {
    return { kind: 'bindingConfig' };
  }
  if (error instanceof ProcessDataError) {
    return { kind: 'data', code: error.code, values: error.values };
  }
  if (error instanceof PagedReadIncompleteError) {
    // Its message is an English developer diagnostic; the badge shows the translated text (AB#6082 M8b).
    return { kind: 'data', code: 'listIncomplete', values: {} };
  }
  return error instanceof Error ? undefined : { kind: 'data', code: 'unknownError', values: {} };
}

/** The text of a data error code in the given language. */
export function processDataErrorMessage(
  code: ProcessDataErrorCode,
  values: Readonly<Record<string, string>> = {},
  texts: ProcessDataServiceTexts = DEFAULT_PROCESS_DATA_SERVICE_MESSAGES
): string {
  return formatMeshBoardMessage(texts[code], values);
}

/**
 * Process Data Service
 *
 * Handles data loading and transformation for the Process Widget.
 *
 * Responsibilities:
 * - Load process diagram configurations from backend
 * - Fetch runtime data for elements based on their data bindings
 * - Apply value transformations (thresholds, percentages, mappings)
 * - Manage refresh cycles
 *
 * Phase 1: Static data + one-time entity loading
 * Future: GraphQL subscriptions for real-time updates
 *
 * @example
 * ```typescript
 * const diagram = await dataService.loadDiagram('diagram-rtId');
 * const state = await dataService.loadRuntimeData(diagram);
 * ```
 */
/**
 * Summary item for process diagram list
 */
export interface ProcessDiagramSummary {
  rtId: string;
  name: string;
  description?: string | null;
  version: string;
  canvasWidth: number;
  canvasHeight: number;
}

/**
 * Query result row from a persistent query
 */
export interface QueryResultRow {
  rtId?: string;
  ckTypeId?: string;
  cells: Map<string, unknown>;
}

/**
 * Result of a persistent query execution
 */
export interface QueryResultData {
  columns: { attributePath: string; attributeValueType?: string }[];
  rows: QueryResultRow[];
  totalCount: number;
}

/**
 * Result of data binding for the Process Widget
 */
export interface BoundDataResult {
  /** Type of data binding that produced this result */
  type: 'entity' | 'query';

  /** Name of the binding that produced this result (AB#8023; `default` for the legacy fields). */
  bindingName?: string;

  /** Single entity data (when type is 'entity' and bindingRtId was specified) */
  entity?: RuntimeEntityData;

  /** Query result data (when type is 'query') */
  queryResult?: QueryResultData;

  /** Error message if data loading failed (English for the service's own errors; server messages as sent) */
  error?: string;

  /** Set when `error` is a known error the widget can show in the host language. */
  errorText?: BoundDataErrorText;

  /**
   * `true` while the bound entity-selector scope is still resolving (AB#7721): no query was
   * sent and there is no data yet; the widget stays in its loading state until the refresh that
   * follows the resolution.
   */
  pending?: boolean;

  /** Timestamp of the data load */
  loadedAt: Date;
}

/** Page size of the process diagram picker (the asset repository allows at most 1000 per page). */
export const PROCESS_DIAGRAM_LIST_PAGE_SIZE = 100;

/**
 * Variables of `getProcessDiagrams` for the diagram picker: one bounded page and the typed text as a
 * server-side "name contains" filter. The `type` is required: without it the asset repository runs a full-text
 * search, which returns the unfiltered list for process diagrams.
 */
export function processDiagramListVariables(searchText?: string | null): GetProcessDiagramsQueryVariablesDto {
  const text = searchText?.trim();
  return {
    first: PROCESS_DIAGRAM_LIST_PAGE_SIZE,
    searchFilter: text
      ? { type: SearchFilterTypesDto.AttributeFilterDto, attributePaths: ['name'], searchTerm: text }
      : undefined
  };
}

@Injectable()
export class ProcessDataService {

  private readonly dataService = inject(MeshBoardDataService);
  private readonly variableService = inject(MeshBoardVariableService);
  private readonly stateService = inject(MeshBoardStateService);
  private readonly getProcessDiagramGQL = inject(GetProcessDiagramDtoGQL);
  private readonly getProcessDiagramsGQL = inject(GetProcessDiagramsDtoGQL);
  private readonly createProcessDiagramGQL = inject(CreateProcessDiagramDtoGQL);
  private readonly updateProcessDiagramGQL = inject(UpdateProcessDiagramDtoGQL);
  private readonly queryExecutor = inject(QueryExecutorService);

  /**
   * Loads a list of available process diagrams from the backend
   *
   * @param searchText - Optional search text to filter diagrams
   * @returns List of process diagram summaries; rejects when the read fails
   */
  async loadDiagramList(searchText?: string): Promise<ProcessDiagramSummary[]> {
    const result = await firstValueFrom(this.getProcessDiagramsGQL.fetch({
      variables: processDiagramListVariables(searchText)
    }));

    const items = result.data?.runtime?.systemUIProcessDiagram?.items || [];
    return items
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .map(item => ({
        rtId: item.rtId,
        name: item.name,
        description: item.description,
        version: item.version,
        canvasWidth: item.canvasWidth,
        canvasHeight: item.canvasHeight
      }));
  }

  /**
   * Loads a process diagram configuration from the backend
   *
   * @param rtId - The runtime ID of the process diagram
   * @returns The process diagram configuration
   */
  async loadDiagram(rtId: string): Promise<ProcessDiagramConfig> {
    const result = await firstValueFrom(this.getProcessDiagramGQL.fetch({ variables: { rtId } }));

    const item = result.data?.runtime?.systemUIProcessDiagram?.items?.[0];
    if (!item) {
      throw new ProcessDataError('diagramNotFound', { rtId });
    }

    // Parse JSON fields
    const elements = this.parseJsonField<ProcessElement[]>(item.elements, []);
    const itemWithExtensions = item as unknown as {
      primitives?: string;
      symbolInstances?: string;
      transformProperties?: string;
      propertyBindings?: string;
      animations?: string;
    };
    const primitives = itemWithExtensions.primitives
      ? this.parseJsonField(itemWithExtensions.primitives, [])
      : undefined;
    const symbolInstances = itemWithExtensions.symbolInstances
      ? this.parseJsonField(itemWithExtensions.symbolInstances, [])
      : undefined;
    const connections = this.parseJsonField<ProcessConnection[]>(item.connections, []);
    const variables = item.variables ? this.parseJsonField(item.variables, []) : undefined;

    // Parse diagram-level property fields
    const transformProperties = itemWithExtensions.transformProperties
      ? this.parseJsonField(itemWithExtensions.transformProperties, [])
      : undefined;
    const propertyBindings = itemWithExtensions.propertyBindings
      ? this.parseJsonField(itemWithExtensions.propertyBindings, [])
      : undefined;
    const animations = itemWithExtensions.animations
      ? this.parseJsonField(itemWithExtensions.animations, [])
      : undefined;

    return {
      id: item.rtId,
      name: item.name,
      description: item.description ?? undefined,
      version: item.version,
      canvas: {
        width: item.canvasWidth,
        height: item.canvasHeight,
        backgroundColor: item.canvasBackgroundColor ?? undefined
      },
      elements,
      primitives,
      symbolInstances,
      connections,
      variables,
      transformProperties,
      propertyBindings,
      animations,
      refreshInterval: item.refreshInterval ?? undefined
    };
  }

  /**
   * Creates a new process diagram in the backend
   *
   * @param diagram - The process diagram configuration to create
   * @returns The created diagram with its new rtId
   */
  async createDiagram(diagram: ProcessDiagramConfig): Promise<ProcessDiagramConfig> {
    const input = this.toInputDto(diagram);

    const result = await firstValueFrom(this.createProcessDiagramGQL.mutate({
      variables: { entities: [input] }
    }));

    const created = result.data?.runtime?.systemUIProcessDiagrams?.create?.[0];
    if (!created) {
      throw new ProcessDataError('createFailed');
    }

    return {
      ...diagram,
      id: created.rtId
    };
  }

  /**
   * Updates an existing process diagram in the backend
   *
   * @param diagram - The process diagram configuration to update
   * @returns The updated diagram
   */
  async updateDiagram(diagram: ProcessDiagramConfig): Promise<ProcessDiagramConfig> {
    if (!diagram.id) {
      throw new ProcessDataError('updateWithoutRtId');
    }

    const input = {
      rtId: diagram.id,
      item: this.toInputDto(diagram)
    };

    const result = await firstValueFrom(this.updateProcessDiagramGQL.mutate({
      variables: { entities: [input] }
    }));

    const updated = result.data?.runtime?.systemUIProcessDiagrams?.update?.[0];
    if (!updated) {
      throw new ProcessDataError('updateFailed');
    }

    return diagram;
  }

  /**
   * Saves a process diagram (creates new or updates existing)
   *
   * @param diagram - The process diagram configuration to save
   * @param isNew - Whether this is a new diagram (default: false)
   * @returns The saved diagram
   */
  async saveDiagram(diagram: ProcessDiagramConfig, isNew = false): Promise<ProcessDiagramConfig> {
    if (isNew || !diagram.id) {
      return this.createDiagram(diagram);
    }
    return this.updateDiagram(diagram);
  }

  /**
   * Converts a ProcessDiagramConfig to the GraphQL input DTO format
   */
  private toInputDto(diagram: ProcessDiagramConfig): {
    name: string;
    description?: string;
    version: string;
    canvasWidth: number;
    canvasHeight: number;
    canvasBackgroundColor?: string;
    elements: string;
    primitives?: string;
    symbolInstances?: string;
    connections: string;
    variables?: string;
    refreshInterval?: number;
  } {
    // Debug: Log primitives being saved
    if (diagram.primitives && diagram.primitives.length > 0) {
      console.log('[ProcessDataService] Saving primitives:', diagram.primitives.length, 'items');
      console.log('[ProcessDataService] Primitive types:', diagram.primitives.map(p => p.type));
    }

    const primitivesJson = diagram.primitives && diagram.primitives.length > 0
      ? JSON.stringify(diagram.primitives)
      : undefined;

    return {
      name: diagram.name,
      description: diagram.description,
      version: diagram.version,
      canvasWidth: diagram.canvas.width,
      canvasHeight: diagram.canvas.height,
      canvasBackgroundColor: diagram.canvas.backgroundColor,
      elements: JSON.stringify(diagram.elements),
      primitives: primitivesJson,
      symbolInstances: diagram.symbolInstances ? JSON.stringify(diagram.symbolInstances) : undefined,
      connections: JSON.stringify(diagram.connections),
      variables: diagram.variables ? JSON.stringify(diagram.variables) : undefined,
      refreshInterval: diagram.refreshInterval
    };
  }

  /**
   * Parses a JSON string field with error handling
   */
  private parseJsonField<T>(json: string, defaultValue: T): T {
    try {
      return JSON.parse(json) as T;
    } catch (error) {
      console.error('Error parsing JSON field:', error);
      return defaultValue;
    }
  }

  /**
   * Loads runtime data for all elements and connections in a diagram
   *
   * @param diagram - The process diagram configuration
   * @returns Runtime state with element and connection data
   */
  async loadRuntimeData(diagram: ProcessDiagramConfig): Promise<ProcessDiagramRuntimeState> {
    const state: ProcessDiagramRuntimeState = {
      elements: new Map(),
      connections: new Map(),
      isLoading: false,
      lastRefresh: new Date()
    };

    // Load data for all elements with data bindings
    for (const element of diagram.elements) {
      if (element.dataBinding) {
        const data = await this.loadElementData(element);
        state.elements.set(element.id, data);
      }
    }

    // Load data for connections with data-driven animations
    for (const connection of diagram.connections) {
      if (connection.animation?.dataBinding) {
        const data = await this.loadConnectionData(connection);
        state.connections.set(connection.id, data);
      }
    }

    return state;
  }

  /**
   * Loads data for a single element
   */
  private async loadElementData(element: ProcessElement): Promise<ElementRuntimeData> {
    const binding = element.dataBinding!;
    const now = new Date();

    try {
      const value = await this.fetchValue(binding);
      const displayValue = this.formatDisplayValue(value, binding);
      const computedColor = this.computeColorFromThresholds(value, binding);

      return {
        elementId: element.id,
        value,
        displayValue,
        computedColor,
        animationActive: this.shouldAnimationBeActive(value, binding),
        lastUpdated: now
      };
    } catch (error) {
      console.error(`Error loading data for element ${element.id}:`, error);
      return {
        elementId: element.id,
        value: undefined,
        displayValue: '--',
        lastUpdated: now,
        error: error instanceof Error ? error.message : DEFAULT_PROCESS_DATA_SERVICE_MESSAGES.unknownError
      };
    }
  }

  /**
   * Loads data for a connection
   */
  private async loadConnectionData(connection: ProcessConnection): Promise<ConnectionRuntimeData> {
    const binding = connection.animation?.dataBinding;
    const now = new Date();

    if (!binding) {
      return {
        connectionId: connection.id,
        flowActive: connection.animation?.activeWhen === 'always',
        lastUpdated: now
      };
    }

    try {
      const value = await this.fetchValue(binding);
      const flowActive = this.shouldAnimationBeActive(value, binding);
      const flowRate = typeof value === 'number' ? value : undefined;

      return {
        connectionId: connection.id,
        flowActive,
        flowRate,
        lastUpdated: now
      };
    } catch (error) {
      console.error(`Error loading data for connection ${connection.id}:`, error);
      return {
        connectionId: connection.id,
        flowActive: false,
        lastUpdated: now,
        error: error instanceof Error ? error.message : DEFAULT_PROCESS_DATA_SERVICE_MESSAGES.unknownError
      };
    }
  }

  /**
   * Fetches a value based on the data binding configuration
   */
  private async fetchValue(binding: ProcessDataBinding): Promise<unknown> {
    switch (binding.sourceType) {
      case 'static':
        return binding.sourceConfig.staticValue;

      case 'runtimeEntity':
        return this.fetchRuntimeEntityValue(binding);

      case 'persistentQuery':
        return this.fetchPersistentQueryValue(binding);

      default:
        throw new ProcessDataError('unsupportedSourceType', { type: String(binding.sourceType) });
    }
  }

  /**
   * Fetches a value from a runtime entity
   */
  private async fetchRuntimeEntityValue(binding: ProcessDataBinding): Promise<unknown> {
    const { ckTypeId, rtId } = binding.sourceConfig;

    if (!ckTypeId || !rtId) {
      throw new ProcessDataError('elementEntityBindingIncomplete');
    }

    // Resolve variables in rtId (e.g., ${selectedTank})
    const resolvedRtId = this.resolveVariables(rtId);

    // Use MeshBoardDataService to fetch entity
    const entity = await firstValueFrom(
      this.dataService.fetchEntityWithAssociations(resolvedRtId, ckTypeId)
    );

    if (!entity) {
      throw new ProcessDataError('entityNotFound', { rtId: resolvedRtId });
    }

    // Extract attribute value
    return this.extractAttributeValue(entity, binding.attributePath);
  }

  /**
   * Fetches a value from a persistent query
   */
  private async fetchPersistentQueryValue(binding: ProcessDataBinding): Promise<unknown> {
    const { queryRtId } = binding.sourceConfig;

    if (!queryRtId) {
      throw new ProcessDataError('elementQueryBindingIncomplete');
    }

    // AB#7582: while the embedding host's period is invalid, a stream-data query
    // bound to the time filter is not sent (it would read the whole archive); the
    // binding gets no value. Runtime queries are unaffected.
    if (this.stateService.isStreamDataBlockedByHostTimeRange()
      && await this.queryExecutor.resolveFamily(queryRtId) === 'streamData') {
      return undefined;
    }

    // Execute via the unified executor (family resolved lazily). The active time
    // filter is applied by default for stream-data queries; runtime queries
    // ignore it. The element binding has no asset-scope, so no rtIds override.
    const result = await firstValueFrom(
      this.queryExecutor.execute(undefined, queryRtId, {
        first: 1,
        streamDataArgs: this.stateService.resolveStreamDataTimeArgs()
      })
    );

    // Extract the bound column from the first row.
    const firstRow = result.rows[0];
    if (!firstRow) {
      return undefined;
    }
    const cell = firstRow.cells.find(c => c.attributePath === binding.attributePath);
    return cell?.value;
  }

  /**
   * Resolves variable references in a string
   * Supports ${variableName} syntax
   */
  private resolveVariables(input: string): string {
    const variables = this.stateService.getVariables();
    return this.variableService.resolveVariables(input, variables);
  }

  /**
   * Extracts an attribute value from an entity by path
   * Supports nested paths like "properties.temperature"
   */
  private extractAttributeValue(entity: { attributes?: { attributeName: string; value: unknown }[] }, path: string): unknown {
    if (!entity.attributes) return undefined;

    // Handle nested paths
    const parts = path.split('.');

    // First, try to find a direct attribute match
    const attr = entity.attributes.find(a => a.attributeName === path);
    if (attr) return attr.value;

    // Try to find by first part and navigate
    if (parts.length > 1) {
      const rootAttr = entity.attributes.find(a => a.attributeName === parts[0]);
      if (rootAttr && typeof rootAttr.value === 'object' && rootAttr.value !== null) {
        let value: unknown = rootAttr.value;
        for (let i = 1; i < parts.length; i++) {
          if (typeof value === 'object' && value !== null && parts[i] in (value as Record<string, unknown>)) {
            value = (value as Record<string, unknown>)[parts[i]];
          } else {
            return undefined;
          }
        }
        return value;
      }
    }

    return undefined;
  }

  /**
   * Formats a value for display based on transform configuration
   */
  private formatDisplayValue(value: unknown, binding: ProcessDataBinding): string {
    if (value === undefined || value === null) {
      return '--';
    }

    const transform = binding.transform;
    if (!transform) {
      return String(value);
    }

    const prefix = transform.prefix ?? '';
    const suffix = transform.suffix ?? '';
    const decimals = transform.decimals ?? 0;

    if (typeof value === 'number') {
      let displayValue = value;

      // Apply percentage transformation
      if (transform.type === 'percentage' && transform.min !== undefined && transform.max !== undefined) {
        const range = transform.max - transform.min;
        displayValue = ((value - transform.min) / range) * 100;
      }

      return `${prefix}${displayValue.toFixed(decimals)}${suffix}`;
    }

    // Check for value mappings
    if (transform.mappings) {
      const mapping = transform.mappings.find(m => m.input === value);
      if (mapping) {
        return `${prefix}${mapping.output}${suffix}`;
      }
    }

    return `${prefix}${value}${suffix}`;
  }

  /**
   * Computes color based on threshold configuration
   */
  private computeColorFromThresholds(value: unknown, binding: ProcessDataBinding): string | undefined {
    const thresholds = binding.transform?.thresholds;
    if (!thresholds || thresholds.length === 0) {
      return undefined;
    }

    if (typeof value !== 'number') {
      return undefined;
    }

    // Sort thresholds by value
    const sortedThresholds = [...thresholds].sort((a, b) => a.value - b.value);

    // Find the applicable threshold
    let applicableThreshold: Threshold | undefined;
    for (const threshold of sortedThresholds) {
      if (value >= threshold.value) {
        applicableThreshold = threshold;
      } else {
        break;
      }
    }

    return applicableThreshold?.color;
  }

  /**
   * Determines if animation should be active based on value
   */
  private shouldAnimationBeActive(value: unknown, _binding: ProcessDataBinding): boolean {
    // No activeWhen condition means always active
    // This is handled at a higher level for connections

    if (value === undefined || value === null) {
      return false;
    }

    if (typeof value === 'boolean') {
      return value;
    }

    if (typeof value === 'number') {
      return value > 0;
    }

    if (typeof value === 'string') {
      const lowerValue = value.toLowerCase();
      return lowerValue === 'true' || lowerValue === 'on' || lowerValue === 'active' || lowerValue === 'running';
    }

    return false;
  }

  // ============================================================================
  // Widget Data Binding Methods
  // ============================================================================

  /**
   * Loads data based on the widget's legacy single-binding configuration —
   * the implicit binding named `default` (see {@link legacyProcessBinding}).
   *
   * @param config - The process widget configuration with data binding settings
   * @returns BoundDataResult containing the loaded data, or null if no binding configured
   */
  async loadBoundData(config: ProcessWidgetConfig): Promise<BoundDataResult | null> {
    const binding = legacyProcessBinding(config);
    return binding ? this.loadBinding(binding) : null;
  }

  /**
   * Loads every binding of the widget in parallel (AB#8023): the named
   * `bindings`, or the implicit legacy binding `default`. One result per
   * binding name (first binding wins on a duplicate name). A failing binding
   * yields a result with `error`, a binding whose selector scope is still
   * resolving a result with `pending` — neither blocks the others.
   */
  async loadBindings(config: ProcessWidgetConfig): Promise<Map<string, BoundDataResult>> {
    const bindings = resolveProcessBindings(config);
    const results = await Promise.all(bindings.map(binding => this.loadBinding(binding)));
    const byName = new Map<string, BoundDataResult>();
    bindings.forEach((binding, index) => {
      if (!byName.has(binding.name)) {
        byName.set(binding.name, results[index]);
      }
    });
    return byName;
  }

  /**
   * Loads one binding. Never throws: errors are returned as `error` result.
   */
  async loadBinding(binding: ProcessWidgetBinding): Promise<BoundDataResult> {
    const type: BoundDataResult['type'] = binding.mode === 'runtimeEntity' ? 'entity' : 'query';
    let invalidConfig = false;
    try {
      const configError = processBindingConfigError(binding);
      if (configError) {
        invalidConfig = true;
        throw new Error(configError);
      }
      const result = binding.mode === 'runtimeEntity'
        ? await this.loadBoundRuntimeEntityData(binding)
        : await this.loadBoundQueryData(binding);
      return { ...result, bindingName: binding.name };
    } catch (error) {
      console.error(`[ProcessDataService] Error loading binding '${binding.name}':`, error);
      return {
        type,
        bindingName: binding.name,
        error: error instanceof Error ? error.message : DEFAULT_PROCESS_DATA_SERVICE_MESSAGES.unknownError,
        errorText: boundDataErrorText(error, invalidConfig),
        loadedAt: new Date()
      };
    }
  }

  /**
   * Loads data from a runtime entity binding. A fixed `rtId` (variables
   * resolved) wins; without one the current entity of the bound selector is
   * loaded (AB#8023): the first rtId of its resolved scope. A pending scope
   * gives a `pending` result, an empty scope or a selector without pick no
   * entity (no value, never the previous one).
   */
  private async loadBoundRuntimeEntityData(binding: ProcessWidgetBinding): Promise<BoundDataResult> {
    let rtId: string | undefined;
    if (binding.rtId) {
      // Resolve variables in rtId (e.g., ${selectedEntity})
      rtId = this.resolveVariables(binding.rtId);
    } else {
      const scope = this.stateService.resolveEntitySelectorScope(binding.entitySelectorId);
      if (scope.kind === 'pending') {
        return { type: 'entity', pending: true, loadedAt: new Date() };
      }
      if (scope.kind !== 'scoped') {
        return { type: 'entity', loadedAt: new Date() };
      }
      rtId = scope.rtIds[0];
    }

    const ckTypeId = binding.ckTypeId ?? this.selectorCkTypeId(binding.entitySelectorId);
    if (!ckTypeId) {
      throw new ProcessDataError('entityBindingNeedsCkType');
    }

    // Fetch the entity
    const entity = await firstValueFrom(
      this.dataService.fetchEntityWithAssociations(rtId, ckTypeId)
    );

    if (!entity) {
      throw new ProcessDataError('entityNotFound', { rtId });
    }

    return {
      type: 'entity',
      entity,
      loadedAt: new Date()
    };
  }

  /**
   * CK type of the entity a selector's scope consists of — known only for a
   * selector without `childScope` (its scope is the picked entity itself).
   */
  private selectorCkTypeId(selectorId?: string): string | undefined {
    if (!selectorId) {
      return undefined;
    }
    const selector = this.stateService.getConfig().entitySelectors?.find(s => s.id === selectorId);
    return selector && !selector.childScope ? selector.ckTypeId : undefined;
  }

  /**
   * Loads data from a persistent query binding
   */
  private async loadBoundQueryData(binding: ProcessWidgetBinding): Promise<BoundDataResult> {
    const { queryRtId, filters, queryFamily } = binding;

    if (!queryRtId) {
      throw new ProcessDataError('queryBindingNeedsQuery');
    }

    // Entity-selector scope (AB#7721): NO query is sent while the scope is pending
    // or empty — never the persisted (unscoped) scope. Pending → a `pending` result
    // (the widget stays loading; a refresh follows once the scope resolves);
    // empty → no rows.
    const scope = this.stateService.resolveStreamDataScope(binding.entitySelectorId, queryFamily, binding.ignoreTimeFilter);
    if (scope.kind === 'pending') {
      return { type: 'query', pending: true, loadedAt: new Date() };
    }
    if (scope.kind === 'empty') {
      return {
        type: 'query',
        queryResult: this.mapExecutionResult(emptyQueryExecutionResult(queryFamily)),
        loadedAt: new Date()
      };
    }

    // Convert widget filters to GraphQL format with variable resolution
    const fieldFilters = this.convertFiltersToDto(filters);

    // Execute via the unified executor — it routes runtime vs stream-data from
    // the persisted family (or a one-time lookup when absent). Stream-data
    // queries additionally consume the time-filter / asset-scope overrides built
    // below; runtime queries ignore `streamDataArgs`.
    const result = await firstValueFrom(
      this.queryExecutor.execute(queryFamily, queryRtId, {
        first: 1000, // Reasonable limit for process diagram data
        fieldFilter: fieldFilters,
        streamDataArgs: this.buildBindingStreamDataArgs(binding),
        // Runtime queries: `rtId IN` field filter (AB#7725); stream data: arg.rtIds.
        scopeRtIds: scope.kind === 'scoped' ? scope.rtIds : undefined
      })
    );

    return {
      type: 'query',
      queryResult: this.mapExecutionResult(result),
      loadedAt: new Date()
    };
  }

  /**
   * Builds the stream-data overrides (time range + asset scope) for the bound
   * persistent query from the active MeshBoard time filter and entity selector.
   * Returns `undefined` when neither override applies (e.g. runtime query, no
   * time filter, opted out). Runtime queries ignore the result.
   */
  private buildBindingStreamDataArgs(binding: ProcessWidgetBinding): StreamDataExecutionArgs | undefined {
    const timeArgs = binding.timeShift
      ? this.stateService.resolveStreamDataTimeArgs(binding.ignoreTimeFilter, binding.timeShift)
      : this.stateService.resolveStreamDataTimeArgs(binding.ignoreTimeFilter);
    const rtIds = this.stateService.resolveStreamDataRtIds(binding.entitySelectorId);

    if (!timeArgs && !rtIds) {
      return undefined;
    }

    return { ...timeArgs, rtIds };
  }

  /**
   * Maps a unified {@link QueryExecutionResult} (runtime or stream-data) to the
   * Process Widget's {@link QueryResultData} shape used by column mappings.
   */
  private mapExecutionResult(result: QueryExecutionResult): QueryResultData {
    const columns = result.columns.map(col => ({
      attributePath: col.attributePath ?? '',
      attributeValueType: col.attributeValueType ?? undefined
    }));

    const rows: QueryResultRow[] = result.rows.map(row => {
      const cells = new Map<string, unknown>();
      for (const cell of row.cells) {
        if (cell.attributePath) {
          cells.set(cell.attributePath, cell.value);
        }
      }
      return {
        rtId: row.rtId ?? undefined,
        ckTypeId: row.ckTypeId ?? undefined,
        cells
      };
    });

    return {
      columns,
      rows,
      totalCount: result.totalCount
    };
  }

  /**
   * Converts widget filter configuration to GraphQL FieldFilterDto format.
   * Resolves MeshBoard variables in filter values before conversion.
   */
  private convertFiltersToDto(filters?: WidgetFilterConfig[]): FieldFilterDto[] | undefined {
    const variables = this.stateService.getVariables();
    return this.variableService.convertToFieldFilterDto(filters, variables);
  }
}
