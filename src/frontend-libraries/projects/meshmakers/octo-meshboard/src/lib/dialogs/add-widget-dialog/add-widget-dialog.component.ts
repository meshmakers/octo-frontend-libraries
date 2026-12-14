import { Component, OnInit, Signal, computed, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { DialogRef, DialogModule } from '@progress/kendo-angular-dialog';
import { ButtonModule } from '@progress/kendo-angular-buttons';
import { SVGIconModule } from '@progress/kendo-angular-icons';
import {
  chartLineIcon,
  chartPieIcon,
  chartColumnStackedIcon,
  tableIcon,
  fileTxtIcon,
  shareIcon,
  heartIcon,
  chartDoughnutIcon,
  gridLayoutIcon,
  checkCircleIcon,
  copyIcon,
  gridIcon,
  clipboardMarkdownIcon,
  gearsIcon,
  chartLineMarkersIcon,
  warningTriangleIcon,
  connectorIcon,
  dataIcon,
  chartAreaRangeIcon,
  clockArrowRotateIcon,
  SVGIcon
} from '@progress/kendo-svg-icons';

import { WidgetRegistryService } from '../../services/widget-registry.service';
import { WidgetType } from '../../models/meshboard.models';
import { injectMeshBoardTexts } from '../../texts/meshboard-texts';
import {
  DEFAULT_WIDGET_TYPES_MESSAGES,
  WIDGET_TYPES_I18N_AREA,
  WidgetTypeTexts,
  widgetTypeDescription,
  widgetTypeLabel
} from '../../registrations/widget-type-texts';

/** Translation area of the add-widget dialog: keys `MM.OCTO_MESHBOARD.ADD_WIDGET_DIALOG.<member>`. */
export const ADD_WIDGET_DIALOG_I18N_AREA = 'ADD_WIDGET_DIALOG';
/** English defaults of the add-widget dialog texts (mirrored in i18n/en.json). */
export const DEFAULT_ADD_WIDGET_DIALOG_MESSAGES = {
  intro: 'Select a widget type to add to your MeshBoard:',
  availableWidgets: 'Available Widgets',
  cancel: 'Cancel',
  addWidget: 'Add Widget',
};

/**
 * Widget type info for display in the dialog.
 */
interface WidgetTypeInfo {
  type: WidgetType;
  label: string;
  description: string;
  icon: SVGIcon;
}

/**
 * Dialog for selecting a widget type to add to the MeshBoard.
 */
@Component({
  selector: 'mm-add-widget-dialog',
  standalone: true,
  imports: [
    CommonModule,
    ButtonModule,
    DialogModule,
    SVGIconModule
  ],
  templateUrl: './add-widget-dialog.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './add-widget-dialog.component.scss'
})
export class AddWidgetDialogComponent implements OnInit {
  private readonly dialogRef = inject(DialogRef);
  private readonly widgetRegistry = inject(WidgetRegistryService);

  // Icons
  protected readonly checkCircleIcon = checkCircleIcon;

  /** Texts of the dialog. */
  protected readonly texts: Signal<typeof DEFAULT_ADD_WIDGET_DIALOG_MESSAGES>;
  /** Widget type names and descriptions in the host's language. */
  protected readonly typeTexts: Signal<WidgetTypeTexts>;

  // State
  /** Registered widget types (type id and registered label), read once when the dialog opens. */
  private readonly registered = signal<{ type: WidgetType; label: string }[]>([]);
  /** The listed widget types; names and descriptions follow a language switch. */
  protected readonly widgetTypes: Signal<WidgetTypeInfo[]>;
  protected readonly selectedType = signal<WidgetType | null>(null);

  constructor() {
    this.texts = injectMeshBoardTexts(ADD_WIDGET_DIALOG_I18N_AREA, DEFAULT_ADD_WIDGET_DIALOG_MESSAGES);
    this.typeTexts = injectMeshBoardTexts(WIDGET_TYPES_I18N_AREA, DEFAULT_WIDGET_TYPES_MESSAGES);
    this.widgetTypes = computed(() => {
      const typeTexts = this.typeTexts();
      return this.registered().map(widget => ({
        type: widget.type,
        label: widgetTypeLabel(typeTexts, widget.type, widget.label),
        description: widgetTypeDescription(typeTexts, widget.type),
        icon: this.getWidgetIcon(widget.type)
      }));
    });
  }

  ngOnInit(): void {
    // Load available widget types from registry
    this.registered.set(this.widgetRegistry.getRegisteredWidgets());
  }

  /**
   * Gets the icon for a widget type.
   */
  private getWidgetIcon(type: WidgetType): SVGIcon {
    switch (type) {
      case 'entityCard':
        return fileTxtIcon;
      case 'entityWithAssociations':
        return shareIcon;
      case 'kpi':
        return heartIcon;
      case 'table':
        return tableIcon;
      case 'gauge':
        return chartDoughnutIcon;
      case 'pieChart':
        return chartPieIcon;
      case 'barChart':
        return chartColumnStackedIcon;
      case 'lineChart':
        return chartLineMarkersIcon;
      case 'statsGrid':
        return gridLayoutIcon;
      case 'statusIndicator':
        return checkCircleIcon;
      case 'serviceHealth':
        return heartIcon;
      case 'heatmap':
        return gridIcon;
      case 'widgetGroup':
        return copyIcon;
      case 'markdown':
        return clipboardMarkdownIcon;
      case 'process':
        return gearsIcon;
      case 'attentionList':
        return warningTriangleIcon;
      case 'adapterStatus':
        return connectorIcon;
      case 'ckModelState':
        return dataIcon;
      case 'pipelineExecutions':
        return chartAreaRangeIcon;
      case 'tenantCount':
        return dataIcon;
      case 'blueprintUpdates':
        return dataIcon;
      case 'servicesHealth':
        return connectorIcon;
      case 'versionInfo':
        return dataIcon;
      case 'recentItems':
        return clockArrowRotateIcon;
      default:
        return chartLineIcon;
    }
  }

  /**
   * Selects a widget type.
   */
  selectType(type: WidgetType): void {
    this.selectedType.set(type);
  }

  /**
   * Checks if a widget type is selected.
   */
  isSelected(type: WidgetType): boolean {
    return this.selectedType() === type;
  }

  /**
   * Adds the selected widget and closes the dialog.
   */
  add(): void {
    const selected = this.selectedType();
    if (selected) {
      this.dialogRef.close({ widgetType: selected });
    }
  }

  /**
   * Cancels and closes the dialog.
   */
  cancel(): void {
    this.dialogRef.close();
  }
}
