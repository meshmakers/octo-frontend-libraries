import { InjectionToken, Signal, computed, inject, isSignal } from '@angular/core';
import { injectMmT } from '@meshmakers/shared-ui';
import { translateMeshBoardTexts } from '../texts/meshboard-texts';
import { injectMeshBoardFormatLocale } from '../utils/meshboard-language';

/**
 * Translatable texts of the cockpit widgets (AB#5622): "Attention list", the KPI tiles
 * ("Adapter status", "CK model state", "Pipeline executions 24 h", and for the system cockpit
 * "Tenants", "Blueprint updates", "Services healthy", "Version") and "Recent items".
 *
 * The widgets are created by the MeshBoard, so a host translates them through
 * {@link COCKPIT_WIDGET_MESSAGES} (or `provideCockpitWidgetHost({ messages })`); a widget used on
 * its own also takes a `messages` input, which wins over the token. Both accept a
 * `Partial<CockpitWidgetMessages>`; members that are missing, `undefined` or `null` keep the
 * English default from {@link DEFAULT_COCKPIT_WIDGET_MESSAGES}. Members added later will be
 * optional, so a complete object written for this version keeps compiling.
 *
 * Placeholders in braces (`{count}`) are filled with {@link formatCockpitMessage}. The built-in
 * attention checks take their names, descriptions and findings from here too; a host's own
 * providers bring their own (translated) titles and texts. Without a host layer the texts come
 * from the library translation (`MM.OCTO_MESHBOARD.COCKPIT_WIDGETS.*`), see
 * {@link injectCockpitWidgetMessages}.
 */
export interface CockpitWidgetMessages {
  /** BCP 47 locale for numbers on the tiles and the finding count badge. Default: "en-US" */
  numberLocale: string;

  // --- Shared ---
  /** Viewers without builder roles, instead of role requirements. Default: "Not available" */
  notAvailable: string;
  /** Default: "Loading…" */
  loading: string;
  /** Default: "No tenant selected." */
  noTenant: string;

  // --- Attention list ---
  /** Severity chip. Default: "Error" */
  severityError: string;
  /** Severity chip. Default: "Warning" */
  severityWarning: string;
  /** Severity chip. Default: "Info" */
  severityInfo: string;
  /** Default: "Checking…" */
  attentionChecking: string;
  /** Builders when no check is visible for them. Default: "No health checks are available for your role." */
  attentionNoChecksForRole: string;
  /** Chip of the empty state. Default: "All clear" */
  attentionAllClear: string;
  /** Text of the empty state. Default: "Nothing needs attention." */
  attentionNothingNeedsAttention: string;
  /** Accessible name of the finding list. Default: "Needs attention" */
  attentionListLabel: string;
  /** Explain button. Default: "✦ Explain" */
  attentionExplain: string;
  /** `{count}` = findings not shown. Default: "and {count} more" */
  attentionMore: string;
  /** Accessible name of a finding's count badge; `{count}` = formatted count. Default: "Count: {count}" */
  attentionCountLabel: string;
  /** Default: "The health checks could not be loaded." */
  attentionLoadFailed: string;

  // --- Attention finding "Failed pipeline executions" (optional members, added later) ---
  /** Title; the count is the finding's badge. Default: "Failed pipeline executions in the last 24 h" */
  attentionFailedExecutionsTitle?: string;
  /** `{failed}`, `{total}` formatted counts, `{ratio}` formatted percentage. Default: "{failed} of {total} executions failed ({ratio}). The Data Flows list shows which pipelines fail, their execution history the errors." */
  attentionFailedExecutionsText?: string;
  /** Appended to the text after a capped read. Default: "Counted over the first {read} of {total} data flows." */
  attentionFailedExecutionsTruncated?: string;
  /** Link chip. Default: "Open data flows" */
  attentionFailedExecutionsLink?: string;
  /** "✦ Explain" prefill; `{count}` = formatted failed count. Default: "Why did {count} pipeline executions fail in the last 24 hours?" */
  attentionFailedExecutionsExplain?: string;

  // --- KPI tiles (shared) ---
  /** A tile whose query failed. Default: "The figure could not be loaded." */
  kpiLoadFailed: string;
  /** Builders without the role / model of the adapter and execution tiles. */
  kpiNeedsCommunication: string;
  /** Builders without the role of the CK model tile. Default: "Needs the AdminPanelManagement role." */
  kpiNeedsAdminPanel: string;

  // --- Adapter status ---
  /** Default: "Adapters online" */
  kpiAdaptersLabel: string;
  /** Default: "{count} hibernated" */
  kpiAdaptersHibernated: string;
  /** Default: "{count} edge / local" */
  kpiAdaptersEdgeLocal: string;
  /** Default: "{count} not deployed" */
  kpiAdaptersNotDeployed: string;
  /** Capped read. Default: "based on the first {read} of {total} adapters" */
  kpiAdaptersTruncated: string;
  /** Default: "No adapters" */
  kpiAdaptersNone: string;
  /** Default: "None deployed" */
  kpiAdaptersNoneDeployed: string;
  /** `{count}` may carry a "≥ " prefix. Default: "{count} offline" */
  kpiAdaptersOffline: string;
  /** Default: "All online" */
  kpiAdaptersAllOnline: string;

  // --- Pipeline executions 24 h ---
  /** Default: "Pipeline executions 24 h" */
  kpiExecutionsLabel: string;
  /** Default: "No executions in the last 24 hours" */
  kpiExecutionsNone: string;
  /** Default: "{count} succeeded" */
  kpiExecutionsSucceeded: string;
  /** Capped read. Default: "based on the first {read} of {total} data flows" */
  kpiExecutionsTruncated: string;
  /** Default: "Idle" */
  kpiExecutionsIdle: string;
  /** `{count}` may carry a "≥ " prefix. Default: "{count} failed" */
  kpiExecutionsFailed: string;
  /** Default: "No failures" */
  kpiExecutionsNoFailures: string;
  /** Accessible sparkline summary. Default: "Executions per hour over the last 24 hours, peak {peak}; {total} executions, {failed} failed" */
  kpiExecutionsSparkline: string;

  // --- CK model state ---
  /** Default: "CK models available" */
  kpiCkModelsLabel: string;
  /** Default: "{count} importing" */
  kpiCkModelsImporting: string;
  /** Names of failed models with a rest. Default: "{names} and {count} more" */
  kpiCkModelsMoreNames: string;
  /** Default: "No models" */
  kpiCkModelsNone: string;
  /** Default: "{count} ResolveFailed" */
  kpiCkModelsResolveFailed: string;
  /** Default: "Importing" */
  kpiCkModelsImportingStatus: string;
  /** Default: "All available" */
  kpiCkModelsAllAvailable: string;

  // --- System cockpit (AB#5558; optional members, added later) ---
  /** Builders without the role of the tenant tile. Default: "Needs the TenantManagement role." */
  kpiNeedsTenantManagement?: string;
  /** Default: "Tenants" */
  kpiTenantsLabel?: string;
  /** Status chip with child tenants. Default: "Registered" */
  kpiTenantsRegistered?: string;
  /** Status chip without child tenants. Default: "No child tenants" */
  kpiTenantsNone?: string;
  /** Default: "Blueprint updates" */
  kpiBlueprintsLabel?: string;
  /** Default: "Up to date" */
  kpiBlueprintsUpToDate?: string;
  /** Default: "{count} available" */
  kpiBlueprintsAvailable?: string;
  /** Default: "No blueprints installed" */
  kpiBlueprintsNone?: string;
  /** Default: "{count} installed" */
  kpiBlueprintsInstalled?: string;
  /** Service-managed blueprints whose newer version their service has not applied yet. Default: "{count} service-managed pending" */
  kpiBlueprintsServiceManaged?: string;
  /** Capped catalog read. Default: "based on the first {read} of {total} catalog entries" */
  kpiBlueprintsTruncated?: string;
  /**
   * Shown instead of `loading` once the catalog scan of the "Blueprint updates" tile takes longer
   * than {@link COCKPIT_KPI_SLOW_LOADING_MS}. Default: "Scanning catalogs…"
   */
  kpiBlueprintsScanning?: string;
  /** Default: "Services healthy" */
  kpiServicesLabel?: string;
  /** Default: "All healthy" */
  kpiServicesAllHealthy?: string;
  /** Default: "{count} unhealthy" */
  kpiServicesUnhealthy?: string;
  /** Default: "{count} degraded" */
  kpiServicesDegraded?: string;
  /** Default: "degraded" */
  serviceStateDegraded?: string;
  /** Default: "unhealthy" */
  serviceStateUnhealthy?: string;
  /** Health endpoint without answer. Default: "not reachable" */
  serviceStateUnknown?: string;
  /** Default: "Version" */
  kpiVersionLabel?: string;
  /** Default: "No version information" */
  kpiVersionNone?: string;
  /** Finding title; `{name}` service, `{state}` one of the serviceState* texts. Default: "{name} service is {state}" */
  attentionServiceTitle?: string;
  /** Default: "Its health check reports a problem. The health details list the failing checks." */
  attentionServiceText?: string;
  /** Default: "Its health endpoint does not answer. Features that use the service may fail." */
  attentionServiceUnreachableText?: string;
  /** Default: "Open health details" */
  attentionServiceLink?: string;
  /** Default: "Why is the {name} service {state}?" */
  attentionServiceExplain?: string;
  /** Title; the count is the finding's badge. Default: "Blueprint updates available" */
  attentionBlueprintUpdatesTitle?: string;
  /** `{list}` = "Name 1.0.0 → 1.1.0, …". Default: "{list}. Updates are applied on the Blueprints page." */
  attentionBlueprintUpdatesText?: string;
  /** Default: "Service-managed: {list} — applied by the owning service when it starts." */
  attentionBlueprintUpdatesServiceManaged?: string;
  /** Default: "Open blueprints" */
  attentionBlueprintUpdatesLink?: string;

  // --- Built-in attention checks: names, descriptions and findings (optional members, added later) ---
  /** Joins the last name of a name list: "a, b and c". Default: "{names} and {last}" */
  nameListLast?: string;
  /** Check name in the config dialog. Default: "Adapters in error or offline" */
  attentionAdaptersLabel?: string;
  /** Check description in the config dialog. Default: "Failed deployments or configurations, and adapters offline for more than 10 minutes. Viewers with CommunicationManagement." */
  attentionAdaptersDescription?: string;
  /** `{count}` may carry a "≥ " prefix. Default: "{count} adapter in error" */
  attentionAdaptersErrorTitleOne?: string;
  /** `{count}` may carry a "≥ " prefix. Default: "{count} adapters in error" */
  attentionAdaptersErrorTitleOther?: string;
  /** `{names}` = name list. Default: "{names}: the deployment or configuration failed. The adapter detail shows the last error." */
  attentionAdaptersErrorText?: string;
  /** "✦ Explain" prefill. Default: "Why is the adapter "{name}" in error?" */
  attentionAdaptersErrorExplainOne?: string;
  /** "✦ Explain" prefill. Default: "Why are {count} adapters in error?" */
  attentionAdaptersErrorExplainOther?: string;
  /** `{count}` may carry a "≥ " prefix. Default: "{count} adapter offline" */
  attentionAdaptersOfflineTitleOne?: string;
  /** `{count}` may carry a "≥ " prefix. Default: "{count} adapters offline" */
  attentionAdaptersOfflineTitleOther?: string;
  /** `{names}` = name list, `{minutes}` = grace time. Default: "{names}: expected to run, but not online for more than {minutes} minutes." */
  attentionAdaptersOfflineText?: string;
  /** "✦ Explain" prefill. Default: "Why is the adapter "{name}" offline?" */
  attentionAdaptersOfflineExplainOne?: string;
  /** "✦ Explain" prefill. Default: "Why are {count} adapters offline?" */
  attentionAdaptersOfflineExplainOther?: string;
  /** Link chip. Default: "Open adapter" */
  attentionAdaptersOpenOne?: string;
  /** Link chip. Default: "All adapters" */
  attentionAdaptersAll?: string;
  /** Link chip. Default: "Open adapters" */
  attentionAdaptersOpen?: string;
  /** Check name in the config dialog. Default: "Deployment sites not registered" */
  attentionSitesLabel?: string;
  /** Check description in the config dialog. Default: "Deployment sites without a connected Communication Operator. Viewers with CommunicationManagement." */
  attentionSitesDescription?: string;
  /** One site. Default: "Deployment site "{name}" is not registered" */
  attentionSiteTitle?: string;
  /** One site. Default: "No operator is connected. Adapters and applications on this deployment site are not rolled out." */
  attentionSiteText?: string;
  /** Link chip. Default: "Open deployment site" */
  attentionSiteOpen?: string;
  /** Link chip. Default: "All deployment sites" */
  attentionSitesAll?: string;
  /** "✦ Explain" prefill. Default: "Why is the deployment site "{name}" not registered?" */
  attentionSiteExplain?: string;
  /** Several sites. Default: "{count} deployment site not registered" */
  attentionSitesTitleOne?: string;
  /** Several sites. Default: "{count} deployment sites not registered" */
  attentionSitesTitleOther?: string;
  /** `{names}` = name list. Default: "{names}: no operator is connected, their adapters and applications are not rolled out." */
  attentionSitesText?: string;
  /** Link chip. Default: "Open deployment sites" */
  attentionSitesOpen?: string;
  /** "✦ Explain" label. Default: "{count} deployment sites not registered" */
  attentionSitesExplainLabel?: string;
  /** "✦ Explain" prefill. Default: "Why are {count} deployment sites not registered?" */
  attentionSitesExplain?: string;
  /** Check name in the config dialog. Default: "Features enabled but not installed" */
  attentionFeaturesLabel?: string;
  /** Check description in the config dialog. Default: "Reporting, AI Services or Stream Data enabled for the tenant without the service. Viewers with TenantManagement." */
  attentionFeaturesDescription?: string;
  /** `{list}` = feature names. Default: "{list} enabled, but not installed" */
  attentionFeaturesTitle?: string;
  /** Finding text. Default: "The tenant cannot be deleted or detached while a capability is enabled whose service is not installed." */
  attentionFeaturesText?: string;
  /** Link chip. Default: "Open tenant settings" */
  attentionFeaturesLink?: string;
  /** Check name in the config dialog. Default: "CK models in ResolveFailed" */
  attentionCkModelsLabel?: string;
  /** Check description in the config dialog. Default: "Construction Kit models whose types are not served. Viewers with AdminPanelManagement." */
  attentionCkModelsDescription?: string;
  /** Finding title. Default: "{count} CK model in ResolveFailed" */
  attentionCkModelsTitleOne?: string;
  /** Finding title. Default: "{count} CK models in ResolveFailed" */
  attentionCkModelsTitleOther?: string;
  /** `{names}` = name list. Default: "{names}. The data is intact, but the types are not served until the dependencies resolve." */
  attentionCkModelsText?: string;
  /** Link chip. Default: "Open Model Libraries" */
  attentionCkModelsLink?: string;
  /** "✦ Explain" prefill. Default: "Why is {count} CK model in ResolveFailed?" */
  attentionCkModelsExplainOne?: string;
  /** "✦ Explain" prefill. Default: "Why are {count} CK models in ResolveFailed?" */
  attentionCkModelsExplainOther?: string;
  /** Check name in the config dialog. Default: "Failed pipeline executions" */
  attentionFailedExecutionsLabel?: string;
  /** Check description in the config dialog. Default: "Pipeline executions that failed in the last 24 hours, above a threshold. Viewers with CommunicationManagement." */
  attentionFailedExecutionsDescription?: string;
  /** Check name in the config dialog. Default: "Platform services with problems" */
  attentionServicesLabel?: string;
  /** Check description in the config dialog. Default: "Identity, Asset Repository, Bot or Communication Controller not healthy. System tenant only." */
  attentionServicesDescription?: string;
  /** Check name in the config dialog. Default: "Blueprint updates available" */
  attentionBlueprintUpdatesLabel?: string;
  /** Check description in the config dialog. Default: "Installed blueprints with a newer version in the catalogs. System tenant, viewers with AdminPanelManagement." */
  attentionBlueprintUpdatesDescription?: string;

  // --- Recent items ---
  /** Default: "Recently opened items could not be read." */
  recentLoadFailed: string;
  /** Accessible name of the list when the widget has no title. Default: "Recently opened" */
  recentListLabel: string;
  /** Default: "Nothing opened yet. Pages, entities and boards you open appear here." */
  recentEmpty: string;
  /** After the shortcut key. Default: "shows the same list" */
  recentPaletteHint: string;
  /** Tooltip of the palette hint. Default: "Open the command palette" */
  recentPaletteTitle: string;
  /** Shortcut label when the source names none. Default: "Ctrl K" */
  recentPaletteShortcut: string;
  /** Default: "just now" */
  recentJustNow: string;
  /** Default: "{count} min ago" */
  recentMinutesAgo: string;
  /** Default: "{count} h ago" */
  recentHoursAgo: string;
  /** Default: "yesterday" */
  recentYesterday: string;
  /** Default: "{count} days ago" */
  recentDaysAgo: string;
}

/** English defaults — today's texts. Complete: every member (optional ones too) has a value. */
export const DEFAULT_COCKPIT_WIDGET_MESSAGES: Readonly<Required<CockpitWidgetMessages>> = {
  numberLocale: 'en-US',
  notAvailable: 'Not available',
  loading: 'Loading…',
  noTenant: 'No tenant selected.',
  severityError: 'Error',
  severityWarning: 'Warning',
  severityInfo: 'Info',
  attentionChecking: 'Checking…',
  attentionNoChecksForRole: 'No health checks are available for your role.',
  attentionAllClear: 'All clear',
  attentionNothingNeedsAttention: 'Nothing needs attention.',
  attentionListLabel: 'Needs attention',
  attentionExplain: '✦ Explain',
  attentionMore: 'and {count} more',
  attentionCountLabel: 'Count: {count}',
  attentionLoadFailed: 'The health checks could not be loaded.',
  attentionFailedExecutionsTitle: 'Failed pipeline executions in the last 24 h',
  attentionFailedExecutionsText: '{failed} of {total} executions failed ({ratio}). The Data Flows list shows which pipelines fail, their execution history the errors.',
  attentionFailedExecutionsTruncated: 'Counted over the first {read} of {total} data flows.',
  attentionFailedExecutionsLink: 'Open data flows',
  attentionFailedExecutionsExplain: 'Why did {count} pipeline executions fail in the last 24 hours?',
  kpiLoadFailed: 'The figure could not be loaded.',
  kpiNeedsCommunication: 'Needs the CommunicationManagement role and the System.Communication model.',
  kpiNeedsAdminPanel: 'Needs the AdminPanelManagement role.',
  kpiAdaptersLabel: 'Adapters online',
  kpiAdaptersHibernated: '{count} hibernated',
  kpiAdaptersEdgeLocal: '{count} edge / local',
  kpiAdaptersNotDeployed: '{count} not deployed',
  kpiAdaptersTruncated: 'based on the first {read} of {total} adapters',
  kpiAdaptersNone: 'No adapters',
  kpiAdaptersNoneDeployed: 'None deployed',
  kpiAdaptersOffline: '{count} offline',
  kpiAdaptersAllOnline: 'All online',
  kpiExecutionsLabel: 'Pipeline executions 24 h',
  kpiExecutionsNone: 'No executions in the last 24 hours',
  kpiExecutionsSucceeded: '{count} succeeded',
  kpiExecutionsTruncated: 'based on the first {read} of {total} data flows',
  kpiExecutionsIdle: 'Idle',
  kpiExecutionsFailed: '{count} failed',
  kpiExecutionsNoFailures: 'No failures',
  kpiExecutionsSparkline: 'Executions per hour over the last 24 hours, peak {peak}; {total} executions, {failed} failed',
  kpiCkModelsLabel: 'CK models available',
  kpiCkModelsImporting: '{count} importing',
  kpiCkModelsMoreNames: '{names} and {count} more',
  kpiCkModelsNone: 'No models',
  kpiCkModelsResolveFailed: '{count} ResolveFailed',
  kpiCkModelsImportingStatus: 'Importing',
  kpiCkModelsAllAvailable: 'All available',
  kpiNeedsTenantManagement: 'Needs the TenantManagement role.',
  kpiTenantsLabel: 'Tenants',
  kpiTenantsRegistered: 'Registered',
  kpiTenantsNone: 'No child tenants',
  kpiBlueprintsLabel: 'Blueprint updates',
  kpiBlueprintsUpToDate: 'Up to date',
  kpiBlueprintsAvailable: '{count} available',
  kpiBlueprintsNone: 'No blueprints installed',
  kpiBlueprintsInstalled: '{count} installed',
  kpiBlueprintsServiceManaged: '{count} service-managed pending',
  kpiBlueprintsTruncated: 'based on the first {read} of {total} catalog entries',
  kpiBlueprintsScanning: 'Scanning catalogs…',
  kpiServicesLabel: 'Services healthy',
  kpiServicesAllHealthy: 'All healthy',
  kpiServicesUnhealthy: '{count} unhealthy',
  kpiServicesDegraded: '{count} degraded',
  serviceStateDegraded: 'degraded',
  serviceStateUnhealthy: 'unhealthy',
  serviceStateUnknown: 'not reachable',
  kpiVersionLabel: 'Version',
  kpiVersionNone: 'No version information',
  attentionServiceTitle: '{name} service is {state}',
  attentionServiceText: 'Its health check reports a problem. The health details list the failing checks.',
  attentionServiceUnreachableText: 'Its health endpoint does not answer. Features that use the service may fail.',
  attentionServiceLink: 'Open health details',
  attentionServiceExplain: 'Why is the {name} service {state}?',
  attentionBlueprintUpdatesTitle: 'Blueprint updates available',
  attentionBlueprintUpdatesText: '{list}. Updates are applied on the Blueprints page.',
  attentionBlueprintUpdatesServiceManaged: 'Service-managed: {list} — applied by the owning service when it starts.',
  attentionBlueprintUpdatesLink: 'Open blueprints',
  nameListLast: '{names} and {last}',
  attentionAdaptersLabel: 'Adapters in error or offline',
  attentionAdaptersDescription: 'Failed deployments or configurations, and adapters offline for more than 10 minutes. Viewers with CommunicationManagement.',
  attentionAdaptersErrorTitleOne: '{count} adapter in error',
  attentionAdaptersErrorTitleOther: '{count} adapters in error',
  attentionAdaptersErrorText: '{names}: the deployment or configuration failed. The adapter detail shows the last error.',
  attentionAdaptersErrorExplainOne: 'Why is the adapter "{name}" in error?',
  attentionAdaptersErrorExplainOther: 'Why are {count} adapters in error?',
  attentionAdaptersOfflineTitleOne: '{count} adapter offline',
  attentionAdaptersOfflineTitleOther: '{count} adapters offline',
  attentionAdaptersOfflineText: '{names}: expected to run, but not online for more than {minutes} minutes.',
  attentionAdaptersOfflineExplainOne: 'Why is the adapter "{name}" offline?',
  attentionAdaptersOfflineExplainOther: 'Why are {count} adapters offline?',
  attentionAdaptersOpenOne: 'Open adapter',
  attentionAdaptersAll: 'All adapters',
  attentionAdaptersOpen: 'Open adapters',
  attentionSitesLabel: 'Deployment sites not registered',
  attentionSitesDescription: 'Deployment sites without a connected Communication Operator. Viewers with CommunicationManagement.',
  attentionSiteTitle: 'Deployment site "{name}" is not registered',
  attentionSiteText: 'No operator is connected. Adapters and applications on this deployment site are not rolled out.',
  attentionSiteOpen: 'Open deployment site',
  attentionSitesAll: 'All deployment sites',
  attentionSiteExplain: 'Why is the deployment site "{name}" not registered?',
  attentionSitesTitleOne: '{count} deployment site not registered',
  attentionSitesTitleOther: '{count} deployment sites not registered',
  attentionSitesText: '{names}: no operator is connected, their adapters and applications are not rolled out.',
  attentionSitesOpen: 'Open deployment sites',
  attentionSitesExplainLabel: '{count} deployment sites not registered',
  attentionSitesExplain: 'Why are {count} deployment sites not registered?',
  attentionFeaturesLabel: 'Features enabled but not installed',
  attentionFeaturesDescription: 'Reporting, AI Services or Stream Data enabled for the tenant without the service. Viewers with TenantManagement.',
  attentionFeaturesTitle: '{list} enabled, but not installed',
  attentionFeaturesText: 'The tenant cannot be deleted or detached while a capability is enabled whose service is not installed.',
  attentionFeaturesLink: 'Open tenant settings',
  attentionCkModelsLabel: 'CK models in ResolveFailed',
  attentionCkModelsDescription: 'Construction Kit models whose types are not served. Viewers with AdminPanelManagement.',
  attentionCkModelsTitleOne: '{count} CK model in ResolveFailed',
  attentionCkModelsTitleOther: '{count} CK models in ResolveFailed',
  attentionCkModelsText: '{names}. The data is intact, but the types are not served until the dependencies resolve.',
  attentionCkModelsLink: 'Open Model Libraries',
  attentionCkModelsExplainOne: 'Why is {count} CK model in ResolveFailed?',
  attentionCkModelsExplainOther: 'Why are {count} CK models in ResolveFailed?',
  attentionFailedExecutionsLabel: 'Failed pipeline executions',
  attentionFailedExecutionsDescription: 'Pipeline executions that failed in the last 24 hours, above a threshold. Viewers with CommunicationManagement.',
  attentionServicesLabel: 'Platform services with problems',
  attentionServicesDescription: 'Identity, Asset Repository, Bot or Communication Controller not healthy. System tenant only.',
  attentionBlueprintUpdatesLabel: 'Blueprint updates available',
  attentionBlueprintUpdatesDescription: 'Installed blueprints with a newer version in the catalogs. System tenant, viewers with AdminPanelManagement.',
  recentLoadFailed: 'Recently opened items could not be read.',
  recentListLabel: 'Recently opened',
  recentEmpty: 'Nothing opened yet. Pages, entities and boards you open appear here.',
  recentPaletteHint: 'shows the same list',
  recentPaletteTitle: 'Open the command palette',
  recentPaletteShortcut: 'Ctrl K',
  recentJustNow: 'just now',
  recentMinutesAgo: '{count} min ago',
  recentHoursAgo: '{count} h ago',
  recentYesterday: 'yesterday',
  recentDaysAgo: '{count} days ago'
};

/**
 * What a host provides on {@link COCKPIT_WIDGET_MESSAGES}: a fixed object, or a signal for apps
 * that switch the language at runtime (the widgets follow it).
 */
export type CockpitWidgetMessagesSource = Partial<CockpitWidgetMessages> | Signal<Partial<CockpitWidgetMessages> | null | undefined>;

/** Optional: the host's translations of the cockpit widget texts (English without it). */
export const COCKPIT_WIDGET_MESSAGES = new InjectionToken<CockpitWidgetMessagesSource>('COCKPIT_WIDGET_MESSAGES');

/**
 * Merges messages over {@link DEFAULT_COCKPIT_WIDGET_MESSAGES}; missing, `undefined` and `null`
 * members keep their default, so a widget never renders an empty label.
 */
export function resolveCockpitWidgetMessages(...layers: (Partial<CockpitWidgetMessages> | null | undefined)[]): Required<CockpitWidgetMessages> {
  const resolved: Required<CockpitWidgetMessages> = { ...DEFAULT_COCKPIT_WIDGET_MESSAGES };
  for (const layer of layers) {
    if (!layer) {
      continue;
    }
    for (const key of Object.keys(layer) as (keyof CockpitWidgetMessages)[]) {
      const value = layer[key];
      if (value !== undefined && value !== null) {
        resolved[key] = value;
      }
    }
  }
  return resolved;
}

/** Fills `{name}` placeholders; unknown placeholders stay as they are. */
export function formatCockpitMessage(template: string, params: Record<string, string | number> = {}): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) => name in params ? String(params[name]) : match);
}

/** Reads {@link COCKPIT_WIDGET_MESSAGES} (fixed or signal) as the current host layer. */
export function readCockpitMessagesSource(source: CockpitWidgetMessagesSource | null | undefined): Partial<CockpitWidgetMessages> | null {
  if (!source) {
    return null;
  }
  return isSignal(source) ? source() ?? null : source;
}

/** Translation area of the cockpit widget texts: keys `MM.OCTO_MESHBOARD.COCKPIT_WIDGETS.<member>`. */
export const COCKPIT_WIDGET_MESSAGES_I18N_AREA = 'COCKPIT_WIDGETS';

/** The text members of {@link DEFAULT_COCKPIT_WIDGET_MESSAGES} (all but `numberLocale`, which is no text). */
export const DEFAULT_COCKPIT_WIDGET_TEXTS = Object.fromEntries(
  Object.entries(DEFAULT_COCKPIT_WIDGET_MESSAGES).filter(([member]) => member !== 'numberLocale')
) as Readonly<Omit<Required<CockpitWidgetMessages>, 'numberLocale'>>;

/**
 * The resolved messages of a widget or provider. Order per member: the widget's own `messages`
 * input, then the host token {@link COCKPIT_WIDGET_MESSAGES}, then the library translation
 * (`MM.OCTO_MESHBOARD.COCKPIT_WIDGETS.*` through `MM_TRANSLATE`), then the English default.
 * `numberLocale` follows `MM_FORMAT_LOCALE`, else `MESHBOARD_LANGUAGE`, unless the host or input sets it (AB#11195). Reads the
 * language signals, so a switch relabels without a reload. Call in an injection context.
 */
export function injectCockpitWidgetMessages(input?: () => Partial<CockpitWidgetMessages> | null | undefined): Signal<Required<CockpitWidgetMessages>> {
  const source = inject(COCKPIT_WIDGET_MESSAGES, { optional: true });
  const t = injectMmT();
  const language = injectMeshBoardFormatLocale();
  return computed(() => {
    const lang = language();
    return resolveCockpitWidgetMessages(
      translateMeshBoardTexts(t, COCKPIT_WIDGET_MESSAGES_I18N_AREA, DEFAULT_COCKPIT_WIDGET_TEXTS),
      lang ? { numberLocale: lang } : null,
      readCockpitMessagesSource(source),
      input?.()
    );
  });
}
