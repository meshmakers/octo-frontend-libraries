import { Component, inject, ChangeDetectionStrategy, Signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { WindowRef } from '@progress/kendo-angular-dialog';
import { ButtonModule } from '@progress/kendo-angular-buttons';
import { InputsModule, CheckBoxModule } from '@progress/kendo-angular-inputs';
import { LabelModule } from '@progress/kendo-angular-label';
import { FormFieldModule } from '@progress/kendo-angular-inputs';
import { TabStripModule } from '@progress/kendo-angular-layout';
import { DropDownListModule } from '@progress/kendo-angular-dropdowns';
import { MeshBoardVariable, MeshBoardTimeFilterConfig, MeshBoardTimeZoneMode, DEFAULT_TIME_ZONE_MODE, TimeRangeSelection, EntitySelectorConfig } from '../../models/meshboard.models';
import { VariablesEditorComponent } from '../../components/variables-editor/variables-editor.component';
import { EntitySelectorEditorComponent } from '../../components/entity-selector-editor/entity-selector-editor.component';
import {
  TimeRangePickerComponent,
  TimeRangePickerLabels,
  TimeRangeSelection as SharedTimeRangeSelection
} from '@meshmakers/shared-ui';
import { injectMeshBoardTexts } from '../../texts/meshboard-texts';
import { injectMeshBoardMessages } from '../../utils/meshboard-messages';

/** Translation area of the MeshBoard settings dialog: keys `MM.OCTO_MESHBOARD.MESHBOARD_SETTINGS.<member>`. */
export const MESHBOARD_SETTINGS_I18N_AREA = 'MESHBOARD_SETTINGS';
/** English defaults of the MeshBoard settings dialog texts (mirrored in i18n/en.json). */
export const DEFAULT_MESHBOARD_SETTINGS_MESSAGES = {
  tabGeneral: 'General',
  tabVariables: 'Variables',
  tabTimeFilter: 'Time Filter',
  tabEntitySelectors: 'Entity Selectors',
  nameLabel: 'Name *',
  namePlaceholder: 'Enter MeshBoard name',
  nameRequired: 'Name is required',
  descriptionLabel: 'Description',
  descriptionPlaceholder: 'Enter MeshBoard description (optional)',
  wellKnownNameLabel: 'Well-Known Name',
  wellKnownNamePlaceholder: 'e.g., cockpit, dashboard-main',
  wellKnownNameHint: 'Unique identifier for routing. Use lowercase with hyphens (e.g., \'cockpit\', \'sales-dashboard\').',
  layoutSettings: 'Layout Settings',
  columnsLabel: 'Columns *',
  columnsHint: 'Number of columns in the grid (1-12)',
  columnsError: 'Columns must be between 1 and 12',
  rowHeightLabel: 'Row Height *',
  rowHeightHint: 'Height of each row in pixels (100-1000)',
  rowHeightError: 'Row height must be between 100 and 1000',
  gapLabel: 'Gap *',
  gapHint: 'Space between widgets in pixels (0-100)',
  gapError: 'Gap must be between 0 and 100',
  autoRefreshLabel: 'Auto-refresh',
  autoRefreshHint: 'Refresh interval in seconds (0 = disabled, max 3600). Pauses while the tab is hidden.',
  autoRefreshError: 'Auto-refresh must be between 0 and 3600 seconds',
  timeZoneLabel: 'Timezone',
  timeZoneLocal: 'Local time (browser)',
  timeZoneUtc: 'UTC',
  timeZoneSpecific: 'Specific time zone',
  timeZoneSelectAria: 'IANA time zone',
  timeZoneHint: 'Basis for the time filter and for how all widgets display dates and times. Local time is the default. A specific time zone resolves civil days (today / yesterday / this month) DST-correctly in that zone and selects matching calendar rollups.',
  enableTimeFilter: 'Enable Time Filter',
  enableTimeFilterHint: 'Shows a time range picker in the toolbar. Sets $timeRangeFrom and $timeRangeTo variables.',
  defaultSelectionLabel: 'Default Selection',
  defaultSelectionHint: 'Initial time filter shown when no URL parameters are set. Note: User-selected filters override this default. Use the reset button in the toolbar to revert to the default.',
  cancel: 'Cancel',
  save: 'Save',
};

/**
 * Result returned when the dialog is closed with save action.
 */
export class MeshBoardSettingsResult {
  constructor(
    public name: string,
    public description: string,
    public columns: number,
    public rowHeight: number,
    public gap: number,
    public variables: MeshBoardVariable[],
    public timeFilter?: MeshBoardTimeFilterConfig,
    public rtWellKnownName?: string,
    public entitySelectors?: EntitySelectorConfig[],
    public autoRefreshSeconds?: number,
    public timeZoneMode?: MeshBoardTimeZoneMode
  ) {}
}

/**
 * Dialog for editing MeshBoard settings.
 * Allows configuration of name, description, columns, rowHeight, and gap.
 */
@Component({
  selector: 'mm-meshboard-settings-dialog',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ButtonModule,
    InputsModule,
    CheckBoxModule,
    LabelModule,
    FormFieldModule,
    TabStripModule,
    DropDownListModule,
    VariablesEditorComponent,
    EntitySelectorEditorComponent,
    TimeRangePickerComponent
  ],
  templateUrl: './meshboard-settings-dialog.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './meshboard-settings-dialog.component.scss'
})
export class MeshBoardSettingsDialogComponent {
  private readonly windowRef = inject(WindowRef);

  /** Texts of the dialog in the host's language. */
  protected readonly texts: Signal<typeof DEFAULT_MESHBOARD_SETTINGS_MESSAGES>;

  /**
   * Labels of the default-selection time-range picker (AB#11211): the host's translated
   * `MESHBOARD_MESSAGES.timeRangeLabels`, as on the board's own picker, following a language switch.
   * The MeshBoard view replaces it with its own labels signal (route data `timeRangeLabels` first), so
   * both pickers always show the same labels.
   */
  timeRangeLabels: Signal<TimeRangePickerLabels>;

  // Form fields
  name = '';
  description = '';
  rtWellKnownName = '';
  columns = 6;
  rowHeight = 200;
  gap = 16;
  /**
   * Auto-refresh interval in seconds. `0` disables auto-refresh and is the default.
   * When > 0 the MeshBoard view re-polls all widgets at this interval while the
   * tab is visible.
   */
  autoRefreshSeconds = 0;
  variables: MeshBoardVariable[] = [];
  entitySelectors: EntitySelectorConfig[] = [];
  entitySelectorEditing = false;
  timeFilterEnabled = false;
  defaultSelection?: TimeRangeSelection;
  initialDefaultSelection?: SharedTimeRangeSelection;
  /**
   * Timezone basis for time-filter boundaries and datetime display across all
   * widgets. Defaults to `'local'` (browser timezone).
   */
  timeZoneMode: MeshBoardTimeZoneMode;

  /**
   * Curated IANA zones offered in the "Specific time zone" picker (AB#4190). Not exhaustive —
   * a board can hold any IANA id; this is the convenient shortlist shown in the settings UI.
   */
  readonly commonTimeZones: string[] = [
    'Europe/Vienna',
    'Europe/Berlin',
    'Europe/Lisbon',
    'Europe/London',
    'Europe/Istanbul',
    'America/New_York',
    'America/Sao_Paulo',
    'America/Los_Angeles',
    'Asia/Shanghai',
    'Asia/Tokyo',
    'Australia/Sydney'
  ];

  /** The IANA id bound to the picker; only applied to {@link timeZoneMode} while "Specific time zone" is selected. */
  zoneSelection = 'Europe/Vienna';

  constructor() {
    // Assigned here rather than as a field initialiser: a class field initialised with a bare
    // imported identifier reads `undefined` under the Vitest module runner (see CLAUDE.md,
    // "Vite/esbuild class-field snapshot").
    this.timeZoneMode = DEFAULT_TIME_ZONE_MODE;
    this.texts = injectMeshBoardTexts(MESHBOARD_SETTINGS_I18N_AREA, DEFAULT_MESHBOARD_SETTINGS_MESSAGES);
    const messages = injectMeshBoardMessages();
    this.timeRangeLabels = computed(() => messages().timeRangeLabels ?? {});
  }

  /** True when the board zone is an explicit IANA id (i.e. neither `'local'` nor `'utc'`). */
  get isSpecificZone(): boolean {
    return this.timeZoneMode !== 'local' && this.timeZoneMode !== 'utc';
  }

  /** Selects the "Specific time zone" option, applying the currently-picked IANA id. */
  selectSpecificZone(): void {
    this.timeZoneMode = this.zoneSelection;
  }

  /** Handles a change in the IANA dropdown; keeps {@link timeZoneMode} in sync while that option is active. */
  onZoneSelectionChange(zone: string): void {
    this.zoneSelection = zone;
    this.timeZoneMode = zone;
  }

  /** Static and time filter variable names for duplicate detection in entity selector editor */
  get staticVariableNames(): string[] {
    return this.variables
      .filter(v => v.source === 'static' || v.source === 'timeFilter')
      .map(v => v.name);
  }

  // Validation
  get isValid(): boolean {
    return (
      this.name.trim().length > 0 &&
      this.columns >= 1 && this.columns <= 12 &&
      this.rowHeight >= 100 && this.rowHeight <= 1000 &&
      this.gap >= 0 && this.gap <= 100 &&
      this.autoRefreshSeconds >= 0 && this.autoRefreshSeconds <= 3600
    );
  }

  /**
   * Sets the initial values for the form fields.
   */
  setInitialValues(settings: {
    name: string;
    description: string;
    rtWellKnownName?: string | null;
    columns: number;
    rowHeight: number;
    gap: number;
    variables?: MeshBoardVariable[];
    timeFilter?: MeshBoardTimeFilterConfig;
    timeZoneMode?: MeshBoardTimeZoneMode;
    entitySelectors?: EntitySelectorConfig[];
    autoRefreshSeconds?: number;
  }): void {
    this.name = settings.name;
    this.description = settings.description;
    this.rtWellKnownName = settings.rtWellKnownName ?? '';
    this.columns = settings.columns;
    this.rowHeight = settings.rowHeight;
    this.gap = settings.gap;
    this.autoRefreshSeconds = settings.autoRefreshSeconds ?? 0;
    this.timeZoneMode = settings.timeZoneMode ?? DEFAULT_TIME_ZONE_MODE;
    if (this.isSpecificZone) {
      // Seed the picker with the persisted IANA id; add it to the shortlist if custom.
      this.zoneSelection = this.timeZoneMode;
      if (!this.commonTimeZones.includes(this.timeZoneMode)) {
        this.commonTimeZones.unshift(this.timeZoneMode);
      }
    }
    this.variables = settings.variables ? [...settings.variables] : [];
    this.entitySelectors = settings.entitySelectors ? settings.entitySelectors.map(es => ({ ...es, attributeMappings: (es.attributeMappings ?? []).map(m => ({ ...m })) })) : [];
    this.timeFilterEnabled = settings.timeFilter?.enabled ?? false;
    this.defaultSelection = settings.timeFilter?.defaultSelection;
    if (this.defaultSelection) {
      this.initialDefaultSelection = {
        ...this.defaultSelection,
        customFrom: this.defaultSelection.customFrom ? new Date(this.defaultSelection.customFrom) : undefined,
        customTo: this.defaultSelection.customTo ? new Date(this.defaultSelection.customTo) : undefined
      } as SharedTimeRangeSelection;
    }
  }

  /**
   * Handles default selection change from the time range picker.
   */
  onDefaultSelectionChange(sharedSelection: SharedTimeRangeSelection): void {
    this.defaultSelection = {
      type: sharedSelection.type,
      year: sharedSelection.year,
      quarter: sharedSelection.quarter,
      month: sharedSelection.month,
      day: sharedSelection.day,
      hourFrom: sharedSelection.hourFrom,
      hourTo: sharedSelection.hourTo,
      relativeValue: sharedSelection.relativeValue,
      relativeUnit: sharedSelection.relativeUnit,
      customFrom: sharedSelection.customFrom?.toISOString(),
      customTo: sharedSelection.customTo?.toISOString()
    };
  }

  /**
   * Saves the settings and closes the dialog.
   */
  save(): void {
    if (!this.isValid) {
      return;
    }

    const timeFilter: MeshBoardTimeFilterConfig = {
      enabled: this.timeFilterEnabled,
      defaultSelection: this.timeFilterEnabled ? this.defaultSelection : undefined
    };

    const result = new MeshBoardSettingsResult(
      this.name.trim(),
      this.description.trim(),
      this.columns,
      this.rowHeight,
      this.gap,
      this.variables,
      timeFilter,
      this.rtWellKnownName.trim() || undefined,
      // Always the list, also when empty: an empty list removes the last selector, `undefined` would keep the old ones.
      this.entitySelectors,
      this.autoRefreshSeconds > 0 ? this.autoRefreshSeconds : undefined,
      this.timeZoneMode
    );

    this.windowRef.close(result);
  }

  /**
   * Cancels and closes the dialog.
   */
  cancel(): void {
    this.windowRef.close();
  }
}
