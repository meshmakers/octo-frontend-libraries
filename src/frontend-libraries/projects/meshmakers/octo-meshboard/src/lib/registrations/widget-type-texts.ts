import { formatMeshBoardMessage } from '../utils/meshboard-messages';

/**
 * Translation area of the widget type names: keys `MM.OCTO_MESHBOARD.WIDGET_TYPES.<member>`.
 * Members per built-in widget type id: `<type>Label` (name), `<type>Description` (add-widget dialog),
 * `<type>ConfigTitle` (title of its configuration window), cockpit KPI types also `<type>ConfigHint`.
 */
export const WIDGET_TYPES_I18N_AREA = 'WIDGET_TYPES';

/** English defaults of the widget type names and descriptions (mirrored in i18n/en.json). */
export const DEFAULT_WIDGET_TYPES_MESSAGES = {
  defaultDescription: 'Widget for displaying data',
  configTitleFallback: '{label} Configuration',
  entityCardLabel: 'Entity Card',
  entityCardDescription: 'Display a single entity with its attributes in a card layout',
  entityCardConfigTitle: 'Entity Configuration',
  kpiLabel: 'KPI',
  kpiDescription: 'Display a single key performance indicator or metric',
  kpiConfigTitle: 'KPI Configuration',
  entityWithAssociationsLabel: 'Entity with Associations',
  entityWithAssociationsDescription: 'Display an entity with its associated relationships',
  entityWithAssociationsConfigTitle: 'Associations Configuration',
  tableLabel: 'Table',
  tableDescription: 'Display multiple entities in a table with sorting and filtering',
  tableConfigTitle: 'Table Configuration',
  gaugeLabel: 'Gauge',
  gaugeDescription: 'Visualize a numeric value as a gauge (arc, circular, linear, or radial)',
  gaugeConfigTitle: 'Gauge Configuration',
  pieChartLabel: 'Pie Chart',
  pieChartDescription: 'Display data distribution as a pie or donut chart',
  pieChartConfigTitle: 'Pie Chart Configuration',
  barChartLabel: 'Bar Chart',
  barChartDescription: 'Display data as vertical or horizontal bars',
  barChartConfigTitle: 'Bar Chart Configuration',
  lineChartLabel: 'Line Chart',
  lineChartDescription: 'Display time-series data as a multi-series line chart with optional multiple Y-axes',
  lineChartConfigTitle: 'Line Chart Configuration',
  statsGridLabel: 'Stats Grid',
  statsGridDescription: 'Display multiple KPIs in a grid layout',
  statsGridConfigTitle: 'Stats Grid Configuration',
  statusIndicatorLabel: 'Status Indicator',
  statusIndicatorDescription: 'Display a boolean status with visual indicator',
  statusIndicatorConfigTitle: 'Status Indicator Configuration',
  serviceHealthLabel: 'Service Health',
  serviceHealthDescription: 'Display service health status with pulse animation',
  serviceHealthConfigTitle: 'Service Health Configuration',
  widgetGroupLabel: 'Widget Group',
  widgetGroupDescription: 'Display a repeating group of child widgets from a query or CK type',
  widgetGroupConfigTitle: 'Widget Group Configuration',
  markdownLabel: 'Markdown',
  markdownDescription: 'Display formatted text content with Markdown syntax',
  markdownConfigTitle: 'Markdown Widget Configuration',
  heatmapLabel: 'Heatmap',
  heatmapDescription: 'Visualize data density or availability over time as a heatmap grid',
  heatmapConfigTitle: 'Heatmap Configuration',
  statusListLabel: 'Status List',
  statusListDescription: 'Display a list of entities with a colored status per row',
  statusListConfigTitle: 'Status List Configuration',
  summaryCardLabel: 'Summary Card',
  summaryCardDescription: 'Summarize values of several entities in one card (count, sum, average, minimum, maximum)',
  summaryCardConfigTitle: 'Summary Card Configuration',
  alertBannerLabel: 'Alert Banner',
  alertBannerDescription: 'Show active alerts as a banner',
  alertBannerConfigTitle: 'Alert Banner Configuration',
  alertListLabel: 'Alert List',
  alertListDescription: 'List active alerts with severity, source and time',
  alertListConfigTitle: 'Alert List Configuration',
  aiInsightsLabel: 'AI Insights',
  aiInsightsDescription: 'Let AI summarize and explain the data of the MeshBoard',
  aiInsightsConfigTitle: 'AI Insights Configuration',
  processLabel: 'Process Diagram',
  processDescription: 'Display and interact with process diagrams and HMI graphics',
  processConfigTitle: 'Process Diagram Configuration',
  attentionListLabel: 'Attention List',
  attentionListDescription: 'Health findings (CK models, pools, adapters, features, …) — each only for viewers who may act on it',
  attentionListConfigTitle: 'Attention List Configuration',
  adapterStatusLabel: 'Adapter Status',
  adapterStatusDescription: 'Adapters online of the adapters expected to run',
  adapterStatusConfigTitle: 'Adapter Status Configuration',
  adapterStatusConfigHint: 'Adapters online of the adapters expected to run — the same rule as the Integration overview. Needs CommunicationManagement.',
  ckModelStateLabel: 'CK Model State',
  ckModelStateDescription: 'Construction Kit models available, ResolveFailed as error',
  ckModelStateConfigTitle: 'CK Model State Configuration',
  ckModelStateConfigHint: 'Construction Kit models available of all installed models; ResolveFailed is shown as an error. Needs AdminPanelManagement.',
  pipelineExecutionsLabel: 'Pipeline Executions 24 h',
  pipelineExecutionsDescription: 'Pipeline executions in the last 24 hours with failures and an hourly sparkline',
  pipelineExecutionsConfigTitle: 'Pipeline Executions 24 h Configuration',
  pipelineExecutionsConfigHint: 'Pipeline executions of all data flows in the last 24 hours with failures and an hourly sparkline — the same counting as the Data Flows list. Needs CommunicationManagement.',
  tenantCountLabel: 'Tenants',
  tenantCountDescription: 'Child tenants of this tenant (system cockpit)',
  tenantCountConfigTitle: 'Tenants Configuration',
  tenantCountConfigHint: 'Child tenants of this tenant — on the system tenant every tenant of the installation. Needs TenantManagement.',
  blueprintUpdatesLabel: 'Blueprint Updates',
  blueprintUpdatesDescription: 'Installed blueprints with a newer catalog version',
  blueprintUpdatesConfigTitle: 'Blueprint Updates Configuration',
  blueprintUpdatesConfigHint: 'Installed blueprints with a newer catalog version; service-managed ones are named separately. Needs AdminPanelManagement.',
  servicesHealthLabel: 'Services Healthy',
  servicesHealthDescription: 'Platform services whose health check reports Healthy',
  servicesHealthConfigTitle: 'Services Healthy Configuration',
  servicesHealthConfigHint: 'Platform services (Identity, Asset Repository, Bot, Communication Controller) whose health check reports Healthy.',
  versionInfoLabel: 'Version',
  versionInfoDescription: 'Versions the host application knows',
  versionInfoConfigTitle: 'Version Configuration',
  versionInfoConfigHint: 'The versions the host application knows, e.g. its own build.',
  recentItemsLabel: 'Recent Items',
  recentItemsDescription: 'Pages, entities and boards the viewer opened recently — personal, from the host application',
  recentItemsConfigTitle: 'Recent Items Configuration',
};

/** The widget type texts of one language (same members as the English defaults). */
export type WidgetTypeTexts = typeof DEFAULT_WIDGET_TYPES_MESSAGES;

/** A member of the widget type texts, or undefined when the table has no such member. */
function member(texts: WidgetTypeTexts, key: string): string | undefined {
  const value = (texts as Record<string, unknown>)[key];
  return typeof value === 'string' ? value : undefined;
}

/**
 * A registration text in the current language. A built-in type whose registration still carries the
 * library's English text is translated; a host's own type (unknown id) or a host that registered its
 * own text for a built-in id keeps its text unchanged.
 */
function translatedRegistrationText(texts: WidgetTypeTexts, key: string, registered: string): string {
  const english = member(DEFAULT_WIDGET_TYPES_MESSAGES, key);
  return english !== undefined && english === registered ? (member(texts, key) ?? registered) : registered;
}

/** The name of a widget type in the current language (see {@link translatedRegistrationText}). */
export function widgetTypeLabel(texts: WidgetTypeTexts, type: string, registeredLabel: string): string {
  return translatedRegistrationText(texts, `${type}Label`, registeredLabel);
}

/** The add-widget dialog description of a widget type; unknown types get the generic description. */
export function widgetTypeDescription(texts: WidgetTypeTexts, type: string): string {
  return member(texts, `${type}Description`) ?? texts.defaultDescription;
}

/** The title of a widget type's configuration window in the current language. */
export function widgetConfigDialogTitle(
  texts: WidgetTypeTexts,
  registration: { type: string; label: string; configDialogTitle?: string },
): string {
  if (registration.configDialogTitle !== undefined) {
    return translatedRegistrationText(texts, `${registration.type}ConfigTitle`, registration.configDialogTitle);
  }
  return formatMeshBoardMessage(texts.configTitleFallback, {
    label: widgetTypeLabel(texts, registration.type, registration.label),
  });
}

/** The configuration hint of a cockpit KPI widget type in the current language. */
export function widgetConfigHint(texts: WidgetTypeTexts, type: string): string | undefined {
  return member(texts, `${type}ConfigHint`);
}
