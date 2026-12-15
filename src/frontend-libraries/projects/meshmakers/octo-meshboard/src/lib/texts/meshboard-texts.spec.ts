import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DEFAULT_ENTITY_SELECT_DIALOG_MESSAGES, DEFAULT_ENTITY_SELECT_INPUT_MESSAGES, MM_LANGUAGE, MM_TRANSLATE, lookupMmTable } from '@meshmakers/shared-ui';
import EN from '../../../i18n/en.json';
import DE from '../../../i18n/de.json';
// AREAS-IMPORTS:begin (generated)
import { COCKPIT_WIDGET_MESSAGES_I18N_AREA, DEFAULT_COCKPIT_WIDGET_TEXTS } from '../cockpit/cockpit-messages';
import { ATTENTION_LIST_CONFIG_I18N_AREA, DEFAULT_ATTENTION_LIST_CONFIG_MESSAGES } from '../cockpit/widgets/attention-list-config-dialog.component';
import { COCKPIT_KPI_CONFIG_I18N_AREA, DEFAULT_COCKPIT_KPI_CONFIG_MESSAGES } from '../cockpit/widgets/cockpit-kpi-config-dialog.component';
import { DEFAULT_RECENT_ITEMS_CONFIG_MESSAGES, RECENT_ITEMS_CONFIG_I18N_AREA } from '../cockpit/widgets/recent-items-config-dialog.component';
import { DEFAULT_ENTITY_SELECTOR_EDITOR_MESSAGES, ENTITY_SELECTOR_EDITOR_I18N_AREA } from '../components/entity-selector-editor/entity-selector-editor.component';
import { DEFAULT_ENTITY_SELECTOR_SCOPE_SOURCE_MESSAGES, ENTITY_SELECTOR_SCOPE_SOURCE_I18N_AREA } from '../components/entity-selector-editor/entity-selector-scope-source-editor';
import { DEFAULT_ENTITY_SELECTOR_SCOPE_PATH_EDITOR_MESSAGES, ENTITY_SELECTOR_SCOPE_PATH_EDITOR_I18N_AREA } from '../components/entity-selector-scope-path-editor/entity-selector-scope-path-editor.component';
import { DEFAULT_ENTITY_SELECTOR_SCOPE_PICKER_MESSAGES, ENTITY_SELECTOR_SCOPE_PICKER_I18N_AREA } from '../components/entity-selector-scope-picker/entity-selector-scope-picker.component';
import { DEFAULT_ENTITY_SELECTOR_TOOLBAR_MESSAGES, ENTITY_SELECTOR_TOOLBAR_I18N_AREA } from '../components/entity-selector-toolbar/entity-selector-toolbar.component';
import { DEFAULT_FORMULA_FIELD_MESSAGES, FORMULA_FIELD_I18N_AREA } from '../components/formula-field/formula-field.component';
import { DEFAULT_MESHBOARD_EMPTY_STATE_MESSAGES, MESHBOARD_EMPTY_STATE_I18N_AREA } from '../components/meshboard-empty-state/meshboard-empty-state.component';
import { DEFAULT_PERSISTENT_QUERY_CELL_EDITOR_MESSAGES, PERSISTENT_QUERY_CELL_EDITOR_I18N_AREA } from '../components/persistent-query-cell-editor/persistent-query-cell-editor.component';
import { DEFAULT_PERSISTENT_QUERY_DATA_SOURCES_MESSAGES, PERSISTENT_QUERY_DATA_SOURCES_I18N_AREA } from '../components/query-selector/persistent-query-data-sources';
import { DEFAULT_QUERY_SELECTOR_MESSAGES, QUERY_SELECTOR_I18N_AREA } from '../components/query-selector/query-selector.component';
import { DEFAULT_RUNTIME_ENTITY_SELECTOR_MESSAGES, RUNTIME_ENTITY_SELECTOR_I18N_AREA } from '../components/runtime-entity-selector/runtime-entity-selector.component';
import { DEFAULT_SD_TIME_FILTER_TOGGLE_MESSAGES, SD_TIME_FILTER_TOGGLE_I18N_AREA } from '../components/sd-time-filter-toggle/sd-time-filter-toggle.component';
import { DEFAULT_SD_TIME_SHIFT_EDITOR_MESSAGES, SD_TIME_SHIFT_EDITOR_I18N_AREA } from '../components/sd-time-shift-editor/sd-time-shift-editor.component';
import { DEFAULT_VALUE_LABELS_EDITOR_MESSAGES, VALUE_LABELS_EDITOR_I18N_AREA } from '../components/value-labels-editor/value-labels-editor.component';
import { DEFAULT_VARIABLES_EDITOR_MESSAGES, VARIABLES_EDITOR_I18N_AREA } from '../components/variables-editor/variables-editor.component';
import { DEFAULT_WIDGET_NOT_CONFIGURED_MESSAGES, WIDGET_NOT_CONFIGURED_I18N_AREA } from '../components/widget-not-configured/widget-not-configured.component';
import { DEFAULT_MESHBOARD_VIEW_MESSAGES, MESHBOARD_VIEW_I18N_AREA } from '../containers/meshboard-view/meshboard-view.component';
import { ADD_WIDGET_DIALOG_I18N_AREA, DEFAULT_ADD_WIDGET_DIALOG_MESSAGES } from '../dialogs/add-widget-dialog/add-widget-dialog.component';
import { DEFAULT_EDIT_WIDGET_DIALOG_MESSAGES, EDIT_WIDGET_DIALOG_I18N_AREA } from '../dialogs/edit-widget-dialog/edit-widget-dialog.component';
import { DEFAULT_MESHBOARD_MANAGER_MESSAGES, MESHBOARD_MANAGER_I18N_AREA } from '../dialogs/meshboard-manager-dialog/meshboard-manager-dialog.component';
import { DEFAULT_MESHBOARD_SETTINGS_MESSAGES, MESHBOARD_SETTINGS_I18N_AREA } from '../dialogs/meshboard-settings-dialog/meshboard-settings-dialog.component';
import { DEFAULT_WIDGET_TYPES_MESSAGES, WIDGET_TYPES_I18N_AREA } from '../registrations/widget-type-texts';
import { DEFAULT_ENTITY_SELECTOR_FILTER_MESSAGES, ENTITY_SELECTOR_FILTER_I18N_AREA } from '../utils/entity-selector-filter';
import { DEFAULT_ENTITY_SELECTOR_FOLLOW_MESSAGES, ENTITY_SELECTOR_FOLLOW_I18N_AREA } from '../utils/entity-selector-follow';
import { DEFAULT_ENTITY_SELECTOR_SCOPE_PATH_MESSAGES, ENTITY_SELECTOR_SCOPE_PATH_I18N_AREA } from '../utils/entity-selector-scope-path';
import { DEFAULT_ENTITY_SELECTOR_PICKER_SCOPE_MESSAGES, ENTITY_SELECTOR_PICKER_SCOPE_I18N_AREA } from '../utils/entity-selector-scope-source';
import { DEFAULT_MESHBOARD_FORMULA_MESSAGES, MESHBOARD_FORMULA_I18N_AREA } from '../utils/meshboard-formula';
import { DEFAULT_MESHBOARD_MESSAGES, MESHBOARD_MESSAGES, MESHBOARD_MESSAGES_I18N_AREA, injectMeshBoardMessages } from '../utils/meshboard-messages';
import { DEFAULT_RUNTIME_ENTITY_DIALOG_COLUMNS_MESSAGES, RUNTIME_ENTITY_DIALOG_COLUMNS_I18N_AREA } from '../utils/runtime-entity-data-sources';
import { AI_INSIGHTS_CONFIG_I18N_AREA, DEFAULT_AI_INSIGHTS_CONFIG_MESSAGES } from '../widgets/ai-insights-widget/ai-insights-config-dialog.component';
import { AI_INSIGHTS_WIDGET_I18N_AREA, DEFAULT_AI_INSIGHTS_WIDGET_MESSAGES } from '../widgets/ai-insights-widget/ai-insights-widget.component';
import { AI_INSIGHTS_I18N_AREA, AI_INSIGHTS_PROMPT_I18N_AREA, DEFAULT_AI_INSIGHTS_MESSAGES, DEFAULT_AI_INSIGHTS_PROMPT_MESSAGES } from '../widgets/ai-insights-widget/ai-insights.service';
import { ALERT_BANNER_CONFIG_I18N_AREA, DEFAULT_ALERT_BANNER_CONFIG_MESSAGES } from '../widgets/alert-banner-widget/alert-banner-config-dialog.component';
import { ALERT_BANNER_WIDGET_I18N_AREA, DEFAULT_ALERT_BANNER_WIDGET_MESSAGES } from '../widgets/alert-banner-widget/alert-banner-widget.component';
import { ALERT_LIST_CONFIG_I18N_AREA, DEFAULT_ALERT_LIST_CONFIG_MESSAGES } from '../widgets/alert-list-widget/alert-list-config-dialog.component';
import { ALERT_LIST_WIDGET_I18N_AREA, DEFAULT_ALERT_LIST_WIDGET_MESSAGES } from '../widgets/alert-list-widget/alert-list-widget.component';
import { BAR_CHART_CONFIG_I18N_AREA, DEFAULT_BAR_CHART_CONFIG_MESSAGES } from '../widgets/bar-chart-widget/bar-chart-config-dialog.component';
import { BAR_CHART_WIDGET_I18N_AREA, DEFAULT_BAR_CHART_WIDGET_MESSAGES } from '../widgets/bar-chart-widget/bar-chart-widget.component';
import { ASSOCIATIONS_CONFIG_I18N_AREA, DEFAULT_ASSOCIATIONS_CONFIG_MESSAGES } from '../widgets/entity-associations-widget/associations-config-dialog.component';
import { DEFAULT_ENTITY_ASSOCIATIONS_WIDGET_MESSAGES, ENTITY_ASSOCIATIONS_WIDGET_I18N_AREA } from '../widgets/entity-associations-widget/entity-associations-widget.component';
import { DEFAULT_ENTITY_DETAIL_DIALOG_MESSAGES, ENTITY_DETAIL_DIALOG_I18N_AREA } from '../widgets/entity-associations-widget/entity-detail-dialog.component';
import { DEFAULT_ENTITY_CARD_CONFIG_MESSAGES, ENTITY_CARD_CONFIG_I18N_AREA } from '../widgets/entity-card-widget/entity-card-config-dialog.component';
import { DEFAULT_ENTITY_CARD_WIDGET_MESSAGES, ENTITY_CARD_WIDGET_I18N_AREA } from '../widgets/entity-card-widget/entity-card-widget.component';
import { DEFAULT_GAUGE_CONFIG_MESSAGES, GAUGE_CONFIG_I18N_AREA } from '../widgets/gauge-widget/gauge-config-dialog.component';
import { DEFAULT_GAUGE_WIDGET_MESSAGES, GAUGE_WIDGET_I18N_AREA } from '../widgets/gauge-widget/gauge-widget.component';
import { DEFAULT_HEATMAP_TIME_WINDOW_MESSAGES, HEATMAP_TIME_WINDOW_I18N_AREA } from '../widgets/heatmap-widget/heatmap-buckets';
import { DEFAULT_HEATMAP_CONFIG_MESSAGES, HEATMAP_CONFIG_I18N_AREA } from '../widgets/heatmap-widget/heatmap-config-dialog.component';
import { DEFAULT_HEATMAP_WIDGET_MESSAGES, HEATMAP_WIDGET_I18N_AREA } from '../widgets/heatmap-widget/heatmap-widget.component';
import { DEFAULT_KPI_CONFIG_MESSAGES, KPI_CONFIG_I18N_AREA } from '../widgets/kpi-widget/kpi-config-dialog.component';
import { DEFAULT_KPI_WIDGET_MESSAGES, KPI_WIDGET_I18N_AREA } from '../widgets/kpi-widget/kpi-widget.component';
import { DEFAULT_LINE_CHART_CONFIG_MESSAGES, LINE_CHART_CONFIG_I18N_AREA } from '../widgets/line-chart-widget/line-chart-config-dialog.component';
import { DEFAULT_LINE_CHART_SERIES_ERRORS_MESSAGES, DEFAULT_LINE_CHART_SERIES_HINTS_MESSAGES, LINE_CHART_SERIES_ERRORS_I18N_AREA, LINE_CHART_SERIES_HINTS_I18N_AREA } from '../widgets/line-chart-widget/line-chart-multi-source';
import { DEFAULT_LINE_CHART_SERIES_EDITOR_MESSAGES, LINE_CHART_SERIES_EDITOR_I18N_AREA } from '../widgets/line-chart-widget/line-chart-series-editor.component';
import { DEFAULT_LINE_CHART_WIDGET_MESSAGES, LINE_CHART_WIDGET_I18N_AREA } from '../widgets/line-chart-widget/line-chart-widget.component';
import { DEFAULT_MARKDOWN_CONFIG_MESSAGES, MARKDOWN_CONFIG_I18N_AREA } from '../widgets/markdown-widget/markdown-config-dialog.component';
import { DEFAULT_MARKDOWN_WIDGET_MESSAGES, MARKDOWN_WIDGET_I18N_AREA } from '../widgets/markdown-widget/markdown-widget.component';
import { DEFAULT_PIE_CHART_CONFIG_MESSAGES, PIE_CHART_CONFIG_I18N_AREA } from '../widgets/pie-chart-widget/pie-chart-config-dialog.component';
import { DEFAULT_PIE_CHART_WIDGET_MESSAGES, PIE_CHART_WIDGET_I18N_AREA } from '../widgets/pie-chart-widget/pie-chart-widget.component';
import { DEFAULT_PROCESS_BINDING_CARDS_MESSAGES, PROCESS_BINDING_CARDS_I18N_AREA } from '../widgets/process-widget/process-binding-cards.component';
import { DEFAULT_PROCESS_BINDING_EDITOR_MESSAGES, PROCESS_BINDING_EDITOR_I18N_AREA } from '../widgets/process-widget/process-binding-editor';
import { DEFAULT_PROCESS_CONFIG_MESSAGES, PROCESS_CONFIG_I18N_AREA } from '../widgets/process-widget/process-config-dialog.component';
import { DEFAULT_PROCESS_DIAGRAM_VALIDATION_MESSAGES, PROCESS_DIAGRAM_VALIDATION_I18N_AREA } from '../widgets/process-widget/process-diagram-validation';
import { DEFAULT_PROCESS_VALUE_AGGREGATION_MESSAGES, PROCESS_VALUE_AGGREGATION_I18N_AREA } from '../widgets/process-widget/process-value-aggregation';
import { DEFAULT_PROCESS_WIDGET_BINDINGS_MESSAGES, PROCESS_WIDGET_BINDINGS_I18N_AREA } from '../widgets/process-widget/process-widget-bindings';
import { DEFAULT_PROCESS_WIDGET_MESSAGES, PROCESS_WIDGET_I18N_AREA } from '../widgets/process-widget/process-widget.component';
import { DEFAULT_PROCESS_DATA_SERVICE_MESSAGES, PROCESS_DATA_SERVICE_I18N_AREA } from '../widgets/process-widget/services/process-data.service';
import { DEFAULT_SERVICE_HEALTH_CONFIG_MESSAGES, SERVICE_HEALTH_CONFIG_I18N_AREA } from '../widgets/service-health-widget/service-health-config-dialog.component';
import { DEFAULT_SERVICE_HEALTH_WIDGET_MESSAGES, SERVICE_HEALTH_WIDGET_I18N_AREA } from '../widgets/service-health-widget/service-health-widget.component';
import { DEFAULT_STATS_GRID_CONFIG_MESSAGES, STATS_GRID_CONFIG_I18N_AREA } from '../widgets/stats-grid-widget/stats-grid-config-dialog.component';
import { DEFAULT_STATS_GRID_WIDGET_MESSAGES, STATS_GRID_WIDGET_I18N_AREA } from '../widgets/stats-grid-widget/stats-grid-widget.component';
import { DEFAULT_STATUS_INDICATOR_CONFIG_MESSAGES, STATUS_INDICATOR_CONFIG_I18N_AREA } from '../widgets/status-indicator-widget/status-indicator-config-dialog.component';
import { DEFAULT_STATUS_INDICATOR_WIDGET_MESSAGES, STATUS_INDICATOR_WIDGET_I18N_AREA } from '../widgets/status-indicator-widget/status-indicator-widget.component';
import { DEFAULT_STATUS_LIST_CONFIG_MESSAGES, STATUS_LIST_CONFIG_I18N_AREA } from '../widgets/status-list-widget/status-list-config-dialog.component';
import { DEFAULT_STATUS_LIST_WIDGET_MESSAGES, STATUS_LIST_WIDGET_I18N_AREA } from '../widgets/status-list-widget/status-list-widget.component';
import { DEFAULT_SUMMARY_CARD_CONFIG_MESSAGES, SUMMARY_CARD_CONFIG_I18N_AREA } from '../widgets/summary-card-widget/summary-card-config-dialog.component';
import { DEFAULT_SUMMARY_CARD_WIDGET_MESSAGES, SUMMARY_CARD_WIDGET_I18N_AREA } from '../widgets/summary-card-widget/summary-card-widget.component';
import { DEFAULT_TABLE_CONFIG_MESSAGES, TABLE_CONFIG_I18N_AREA } from '../widgets/table-widget/table-config-dialog.component';
import { DEFAULT_WIDGET_GROUP_CONFIG_MESSAGES, WIDGET_GROUP_CONFIG_I18N_AREA } from '../widgets/widget-group/widget-group-config-dialog.component';
import { DEFAULT_WIDGET_GROUP_MESSAGES, WIDGET_GROUP_I18N_AREA } from '../widgets/widget-group/widget-group.component';
import { DEFAULT_ENTITY_SEARCH_MESSAGES, ENTITY_SEARCH_I18N_AREA, ENTITY_SELECT_DIALOG_I18N_AREA, ENTITY_SELECT_INPUT_I18N_AREA } from './entity-select-texts';
// AREAS-IMPORTS:end
import { injectMeshBoardTexts, meshBoardCountText, meshBoardTextKey, meshBoardTextParts } from './meshboard-texts';

/**
 * Every text area of octo-meshboard with its English defaults. A new area is added here, so the spec
 * checks that `i18n/en.json` mirrors its defaults and `i18n/de.json` translates every key.
 */
const AREAS: [string, object][] = [
  // AREAS:begin (generated)
  [ADD_WIDGET_DIALOG_I18N_AREA, DEFAULT_ADD_WIDGET_DIALOG_MESSAGES],
  [AI_INSIGHTS_I18N_AREA, DEFAULT_AI_INSIGHTS_MESSAGES],
  [AI_INSIGHTS_CONFIG_I18N_AREA, DEFAULT_AI_INSIGHTS_CONFIG_MESSAGES],
  [AI_INSIGHTS_PROMPT_I18N_AREA, DEFAULT_AI_INSIGHTS_PROMPT_MESSAGES],
  [AI_INSIGHTS_WIDGET_I18N_AREA, DEFAULT_AI_INSIGHTS_WIDGET_MESSAGES],
  [ALERT_BANNER_CONFIG_I18N_AREA, DEFAULT_ALERT_BANNER_CONFIG_MESSAGES],
  [ALERT_BANNER_WIDGET_I18N_AREA, DEFAULT_ALERT_BANNER_WIDGET_MESSAGES],
  [ALERT_LIST_CONFIG_I18N_AREA, DEFAULT_ALERT_LIST_CONFIG_MESSAGES],
  [ALERT_LIST_WIDGET_I18N_AREA, DEFAULT_ALERT_LIST_WIDGET_MESSAGES],
  [ASSOCIATIONS_CONFIG_I18N_AREA, DEFAULT_ASSOCIATIONS_CONFIG_MESSAGES],
  [ATTENTION_LIST_CONFIG_I18N_AREA, DEFAULT_ATTENTION_LIST_CONFIG_MESSAGES],
  [BAR_CHART_CONFIG_I18N_AREA, DEFAULT_BAR_CHART_CONFIG_MESSAGES],
  [BAR_CHART_WIDGET_I18N_AREA, DEFAULT_BAR_CHART_WIDGET_MESSAGES],
  [COCKPIT_KPI_CONFIG_I18N_AREA, DEFAULT_COCKPIT_KPI_CONFIG_MESSAGES],
  [COCKPIT_WIDGET_MESSAGES_I18N_AREA, DEFAULT_COCKPIT_WIDGET_TEXTS],
  [EDIT_WIDGET_DIALOG_I18N_AREA, DEFAULT_EDIT_WIDGET_DIALOG_MESSAGES],
  [ENTITY_ASSOCIATIONS_WIDGET_I18N_AREA, DEFAULT_ENTITY_ASSOCIATIONS_WIDGET_MESSAGES],
  [ENTITY_CARD_CONFIG_I18N_AREA, DEFAULT_ENTITY_CARD_CONFIG_MESSAGES],
  [ENTITY_CARD_WIDGET_I18N_AREA, DEFAULT_ENTITY_CARD_WIDGET_MESSAGES],
  [ENTITY_DETAIL_DIALOG_I18N_AREA, DEFAULT_ENTITY_DETAIL_DIALOG_MESSAGES],
  [ENTITY_SEARCH_I18N_AREA, DEFAULT_ENTITY_SEARCH_MESSAGES],
  [ENTITY_SELECT_DIALOG_I18N_AREA, DEFAULT_ENTITY_SELECT_DIALOG_MESSAGES],
  [ENTITY_SELECT_INPUT_I18N_AREA, DEFAULT_ENTITY_SELECT_INPUT_MESSAGES],
  [ENTITY_SELECTOR_EDITOR_I18N_AREA, DEFAULT_ENTITY_SELECTOR_EDITOR_MESSAGES],
  [ENTITY_SELECTOR_FILTER_I18N_AREA, DEFAULT_ENTITY_SELECTOR_FILTER_MESSAGES],
  [ENTITY_SELECTOR_FOLLOW_I18N_AREA, DEFAULT_ENTITY_SELECTOR_FOLLOW_MESSAGES],
  [ENTITY_SELECTOR_PICKER_SCOPE_I18N_AREA, DEFAULT_ENTITY_SELECTOR_PICKER_SCOPE_MESSAGES],
  [ENTITY_SELECTOR_SCOPE_PATH_I18N_AREA, DEFAULT_ENTITY_SELECTOR_SCOPE_PATH_MESSAGES],
  [ENTITY_SELECTOR_SCOPE_PATH_EDITOR_I18N_AREA, DEFAULT_ENTITY_SELECTOR_SCOPE_PATH_EDITOR_MESSAGES],
  [ENTITY_SELECTOR_SCOPE_PICKER_I18N_AREA, DEFAULT_ENTITY_SELECTOR_SCOPE_PICKER_MESSAGES],
  [ENTITY_SELECTOR_SCOPE_SOURCE_I18N_AREA, DEFAULT_ENTITY_SELECTOR_SCOPE_SOURCE_MESSAGES],
  [ENTITY_SELECTOR_TOOLBAR_I18N_AREA, DEFAULT_ENTITY_SELECTOR_TOOLBAR_MESSAGES],
  [FORMULA_FIELD_I18N_AREA, DEFAULT_FORMULA_FIELD_MESSAGES],
  [GAUGE_CONFIG_I18N_AREA, DEFAULT_GAUGE_CONFIG_MESSAGES],
  [GAUGE_WIDGET_I18N_AREA, DEFAULT_GAUGE_WIDGET_MESSAGES],
  [HEATMAP_CONFIG_I18N_AREA, DEFAULT_HEATMAP_CONFIG_MESSAGES],
  [HEATMAP_TIME_WINDOW_I18N_AREA, DEFAULT_HEATMAP_TIME_WINDOW_MESSAGES],
  [HEATMAP_WIDGET_I18N_AREA, DEFAULT_HEATMAP_WIDGET_MESSAGES],
  [KPI_CONFIG_I18N_AREA, DEFAULT_KPI_CONFIG_MESSAGES],
  [KPI_WIDGET_I18N_AREA, DEFAULT_KPI_WIDGET_MESSAGES],
  [LINE_CHART_CONFIG_I18N_AREA, DEFAULT_LINE_CHART_CONFIG_MESSAGES],
  [LINE_CHART_SERIES_EDITOR_I18N_AREA, DEFAULT_LINE_CHART_SERIES_EDITOR_MESSAGES],
  [LINE_CHART_SERIES_ERRORS_I18N_AREA, DEFAULT_LINE_CHART_SERIES_ERRORS_MESSAGES],
  [LINE_CHART_SERIES_HINTS_I18N_AREA, DEFAULT_LINE_CHART_SERIES_HINTS_MESSAGES],
  [LINE_CHART_WIDGET_I18N_AREA, DEFAULT_LINE_CHART_WIDGET_MESSAGES],
  [MARKDOWN_CONFIG_I18N_AREA, DEFAULT_MARKDOWN_CONFIG_MESSAGES],
  [MARKDOWN_WIDGET_I18N_AREA, DEFAULT_MARKDOWN_WIDGET_MESSAGES],
  [MESHBOARD_EMPTY_STATE_I18N_AREA, DEFAULT_MESHBOARD_EMPTY_STATE_MESSAGES],
  [MESHBOARD_FORMULA_I18N_AREA, DEFAULT_MESHBOARD_FORMULA_MESSAGES],
  [MESHBOARD_MANAGER_I18N_AREA, DEFAULT_MESHBOARD_MANAGER_MESSAGES],
  [MESHBOARD_SETTINGS_I18N_AREA, DEFAULT_MESHBOARD_SETTINGS_MESSAGES],
  [MESHBOARD_VIEW_I18N_AREA, DEFAULT_MESHBOARD_VIEW_MESSAGES],
  [MESHBOARD_MESSAGES_I18N_AREA, DEFAULT_MESHBOARD_MESSAGES],
  [PERSISTENT_QUERY_CELL_EDITOR_I18N_AREA, DEFAULT_PERSISTENT_QUERY_CELL_EDITOR_MESSAGES],
  [PERSISTENT_QUERY_DATA_SOURCES_I18N_AREA, DEFAULT_PERSISTENT_QUERY_DATA_SOURCES_MESSAGES],
  [PIE_CHART_CONFIG_I18N_AREA, DEFAULT_PIE_CHART_CONFIG_MESSAGES],
  [PIE_CHART_WIDGET_I18N_AREA, DEFAULT_PIE_CHART_WIDGET_MESSAGES],
  [PROCESS_BINDING_CARDS_I18N_AREA, DEFAULT_PROCESS_BINDING_CARDS_MESSAGES],
  [PROCESS_BINDING_EDITOR_I18N_AREA, DEFAULT_PROCESS_BINDING_EDITOR_MESSAGES],
  [PROCESS_CONFIG_I18N_AREA, DEFAULT_PROCESS_CONFIG_MESSAGES],
  [PROCESS_DATA_SERVICE_I18N_AREA, DEFAULT_PROCESS_DATA_SERVICE_MESSAGES],
  [PROCESS_DIAGRAM_VALIDATION_I18N_AREA, DEFAULT_PROCESS_DIAGRAM_VALIDATION_MESSAGES],
  [PROCESS_VALUE_AGGREGATION_I18N_AREA, DEFAULT_PROCESS_VALUE_AGGREGATION_MESSAGES],
  [PROCESS_WIDGET_I18N_AREA, DEFAULT_PROCESS_WIDGET_MESSAGES],
  [PROCESS_WIDGET_BINDINGS_I18N_AREA, DEFAULT_PROCESS_WIDGET_BINDINGS_MESSAGES],
  [QUERY_SELECTOR_I18N_AREA, DEFAULT_QUERY_SELECTOR_MESSAGES],
  [RECENT_ITEMS_CONFIG_I18N_AREA, DEFAULT_RECENT_ITEMS_CONFIG_MESSAGES],
  [RUNTIME_ENTITY_DIALOG_COLUMNS_I18N_AREA, DEFAULT_RUNTIME_ENTITY_DIALOG_COLUMNS_MESSAGES],
  [RUNTIME_ENTITY_SELECTOR_I18N_AREA, DEFAULT_RUNTIME_ENTITY_SELECTOR_MESSAGES],
  [SD_TIME_FILTER_TOGGLE_I18N_AREA, DEFAULT_SD_TIME_FILTER_TOGGLE_MESSAGES],
  [SD_TIME_SHIFT_EDITOR_I18N_AREA, DEFAULT_SD_TIME_SHIFT_EDITOR_MESSAGES],
  [SERVICE_HEALTH_CONFIG_I18N_AREA, DEFAULT_SERVICE_HEALTH_CONFIG_MESSAGES],
  [SERVICE_HEALTH_WIDGET_I18N_AREA, DEFAULT_SERVICE_HEALTH_WIDGET_MESSAGES],
  [STATS_GRID_CONFIG_I18N_AREA, DEFAULT_STATS_GRID_CONFIG_MESSAGES],
  [STATS_GRID_WIDGET_I18N_AREA, DEFAULT_STATS_GRID_WIDGET_MESSAGES],
  [STATUS_INDICATOR_CONFIG_I18N_AREA, DEFAULT_STATUS_INDICATOR_CONFIG_MESSAGES],
  [STATUS_INDICATOR_WIDGET_I18N_AREA, DEFAULT_STATUS_INDICATOR_WIDGET_MESSAGES],
  [STATUS_LIST_CONFIG_I18N_AREA, DEFAULT_STATUS_LIST_CONFIG_MESSAGES],
  [STATUS_LIST_WIDGET_I18N_AREA, DEFAULT_STATUS_LIST_WIDGET_MESSAGES],
  [SUMMARY_CARD_CONFIG_I18N_AREA, DEFAULT_SUMMARY_CARD_CONFIG_MESSAGES],
  [SUMMARY_CARD_WIDGET_I18N_AREA, DEFAULT_SUMMARY_CARD_WIDGET_MESSAGES],
  [TABLE_CONFIG_I18N_AREA, DEFAULT_TABLE_CONFIG_MESSAGES],
  [VALUE_LABELS_EDITOR_I18N_AREA, DEFAULT_VALUE_LABELS_EDITOR_MESSAGES],
  [VARIABLES_EDITOR_I18N_AREA, DEFAULT_VARIABLES_EDITOR_MESSAGES],
  [WIDGET_GROUP_I18N_AREA, DEFAULT_WIDGET_GROUP_MESSAGES],
  [WIDGET_GROUP_CONFIG_I18N_AREA, DEFAULT_WIDGET_GROUP_CONFIG_MESSAGES],
  [WIDGET_NOT_CONFIGURED_I18N_AREA, DEFAULT_WIDGET_NOT_CONFIGURED_MESSAGES],
  [WIDGET_TYPES_I18N_AREA, DEFAULT_WIDGET_TYPES_MESSAGES],
  // AREAS:end
];

function lookupArea(table: object, area: string): Record<string, unknown> {
  const root = (table as { MM: { OCTO_MESHBOARD: Record<string, Record<string, unknown>> } }).MM.OCTO_MESHBOARD;
  return root[area] ?? {};
}

describe('octo-meshboard texts (AB#6166)', () => {
  it('en.json mirrors every default of every area, de.json translates every key', () => {
    for (const [area, defaults] of AREAS) {
      expect(Object.keys(lookupArea(EN, area)).sort(), area).toEqual(Object.keys(defaults).sort());
      for (const [member, text] of Object.entries(defaults)) {
        const key = meshBoardTextKey(area, member);
        expect(lookupMmTable(EN, key), key).toBe(text);
        expect(lookupMmTable(DE, key), key).toBeTruthy();
      }
    }
  });

  it('every area of en.json is registered here', () => {
    const registered = AREAS.map(([area]) => area).sort();
    expect(Object.keys((EN as { MM: { OCTO_MESHBOARD: object } }).MM.OCTO_MESHBOARD).sort()).toEqual(registered);
  });

  it('without a host translation the English defaults are unchanged', () => {
    TestBed.configureTestingModule({});
    const texts = TestBed.runInInjectionContext(() => injectMeshBoardTexts(MESHBOARD_MESSAGES_I18N_AREA, DEFAULT_MESHBOARD_MESSAGES));
    expect(texts()).toEqual(DEFAULT_MESHBOARD_MESSAGES);
    const messages = TestBed.runInInjectionContext(() => injectMeshBoardMessages());
    expect(messages().loadingMeshBoard).toBe('Loading MeshBoard...');
  });

  it('host messages > host translation > default, and a language switch is picked up', () => {
    const language = signal('en');
    TestBed.configureTestingModule({
      providers: [
        { provide: MM_LANGUAGE, useValue: language.asReadonly() },
        { provide: MM_TRANSLATE, useValue: (key: string) => (language() === 'de' ? lookupMmTable(DE, key) : undefined) },
        // Another host (e.g. an app with its own MESHBOARD_MESSAGES) keeps its override.
        { provide: MESHBOARD_MESSAGES, useValue: { refreshAllWidgets: 'Reload board' } },
      ],
    });
    const messages = TestBed.runInInjectionContext(() => injectMeshBoardMessages());

    expect(messages().loadingMeshBoard).toBe('Loading MeshBoard...');
    expect(messages().refreshAllWidgets).toBe('Reload board');
    language.set('de');
    expect(messages().loadingMeshBoard).toBe('MeshBoard wird geladen...');
    expect(messages().noDataAvailable).toBe('Keine Daten verfügbar');
    expect(messages().refreshAllWidgets).toBe('Reload board');
  });

  it('counted texts pick One / Other and fill {count}', () => {
    const texts = { itemsOne: '{count} item in {name}', itemsOther: '{count} items in {name}' };
    expect(meshBoardCountText(texts, 'items', 1, { name: 'A' })).toBe('1 item in A');
    expect(meshBoardCountText(texts, 'items', 3, { name: 'A' })).toBe('3 items in A');
  });
});

describe('meshBoardTextParts (whole sentences with embedded markup)', () => {
  it('splits at the slot placeholders and keeps the text around them', () => {
    expect(meshBoardTextParts('Go to the {link} page', ['link'])).toEqual([
      { text: 'Go to the ' }, { text: '', slot: 'link' }, { text: ' page' }
    ]);
  });

  it('keeps the translator\'s word order (slot first or last)', () => {
    expect(meshBoardTextParts('Gehen Sie zur Seite {link}', ['link'])).toEqual([
      { text: 'Gehen Sie zur Seite ' }, { text: '', slot: 'link' }
    ]);
    expect(meshBoardTextParts('{value} = raw value. Examples: {example1}, {example2}.', ['value', 'example1', 'example2']))
      .toEqual([
        { text: '', slot: 'value' }, { text: ' = raw value. Examples: ' }, { text: '', slot: 'example1' },
        { text: ', ' }, { text: '', slot: 'example2' }, { text: '.' }
      ]);
  });

  it('fills the other placeholders from the values and does not re-read placeholders inside a value', () => {
    expect(meshBoardTextParts('Path from {leader} ({leaderType}) to {selector}', ['leaderType'], { leader: 'Site {x}', selector: 'Room' }))
      .toEqual([{ text: 'Path from Site {x} (' }, { text: '', slot: 'leaderType' }, { text: ') to Room' }]);
  });

  it('keeps an unknown placeholder as written and gives a sentence without placeholders as one part', () => {
    expect(meshBoardTextParts('A {b} c', [])).toEqual([{ text: 'A {b} c' }]);
    expect(meshBoardTextParts('Plain', ['x'])).toEqual([{ text: 'Plain' }]);
  });

  it('every key changed from a split sentence to one message keeps its slots in English and German', () => {
    const slotsOf = (text: string): string[] => [...text.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort();
    const en = EN.MM.OCTO_MESHBOARD;
    const de = DE.MM.OCTO_MESHBOARD;
    const pairs: [string, string][] = [
      [en.VARIABLES_EDITOR.usageText, de.VARIABLES_EDITOR.usageText],
      [en.LINE_CHART_CONFIG.aggregationHint, de.LINE_CHART_CONFIG.aggregationHint],
      [en.ENTITY_SELECTOR_EDITOR.scopePath, de.ENTITY_SELECTOR_EDITOR.scopePath],
      [en.MESHBOARD_VIEW.notFoundStepPage, de.MESHBOARD_VIEW.notFoundStepPage],
      [en.MESHBOARD_VIEW.selectHint, de.MESHBOARD_VIEW.selectHint],
      [en.KPI_CONFIG.staticValueHint, de.KPI_CONFIG.staticValueHint],
      [en.PROCESS_CONFIG.expressionRawValue, de.PROCESS_CONFIG.expressionRawValue],
    ];
    for (const [english, german] of pairs) {
      expect(slotsOf(english).length).toBeGreaterThan(0);
      expect(slotsOf(german)).toEqual(slotsOf(english));
    }
  });
});
