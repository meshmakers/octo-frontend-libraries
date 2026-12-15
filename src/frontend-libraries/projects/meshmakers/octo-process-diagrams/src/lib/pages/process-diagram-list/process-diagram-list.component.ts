import { Component, inject, ViewChild, ChangeDetectionStrategy, computed } from '@angular/core';
import { Router, ActivatedRoute } from '@angular/router';
import { ColumnDefinition, ConfirmationService, InputService, ListViewComponent, MM_ACTION_ICONS, MmListEmptyState } from '@meshmakers/shared-ui';
import { NotificationService } from '@progress/kendo-angular-notification';
import { CommandItem, CommandItemExecuteEventArgs } from '@meshmakers/shared-services';
import { ProcessDiagramDataService, ProcessDiagramSummary } from '../../services/process-diagram-data.service';
import { ProcessDiagramDataSourceDirective } from '../data-sources/process-diagram-data-source.directive';
import { formatProcessDiagramText, injectProcessDiagramTexts, processDiagramCountText } from '../../texts/process-diagram-texts';

export const PROCESS_DIAGRAM_LIST_I18N_AREA = 'PROCESS_DIAGRAM_LIST';

/** English defaults of the process diagram list page texts (mirrored in i18n/en.json). */
export const DEFAULT_PROCESS_DIAGRAM_LIST_MESSAGES = {
  emptyTitle: 'No process diagrams yet',
  emptyText: 'Create your first diagram with New diagram.',
  columnName: 'Name',
  columnDescription: 'Description',
  columnVersion: 'Version',
  columnWidth: 'Width',
  columnHeight: 'Height',
  edit: 'Edit',
  newDiagram: 'New diagram',
  delete: 'Delete',
  newDiagramDialogTitle: 'New Process Diagram',
  newDiagramDialogMessage: 'Enter the name for the new diagram:',
  newDiagramDialogPlaceholder: 'Diagram name',
  create: 'Create',
  diagramCreated: 'Diagram "{name}" created successfully',
  createFailed: 'Failed to create diagram',
  diagramCountOne: '{count} process diagram',
  diagramCountOther: '{count} process diagrams',
  deleteTitle: 'Delete process diagram {name}?',
  deleteManyTitle: 'Delete {target}?',
  deleteConsequence: 'The diagram and its layout are deleted. This cannot be undone.',
  deleteManyConsequence: 'The diagrams and their layouts are deleted. This cannot be undone.',
  deleteConfirm: 'Delete process diagram',
  deleteManyConfirm: 'Delete process diagrams',
  deletedOne: 'Diagram deleted successfully',
  deletedOther: '{count} diagrams deleted successfully',
  deleteFailed: 'Failed to delete diagram'
};

/**
 * Process Diagram List Page Component.
 * Displays a list of available process diagrams with CRUD operations.
 *
 * This component uses relative navigation, so it can be used in any app
 * by defining appropriate routes.
 *
 * Expected route structure:
 * - Current: Process diagram list
 * - :diagramRtId: Navigate to diagram editor
 */
@Component({
  selector: 'mm-process-diagram-list',
  standalone: true,
  imports: [
    ProcessDiagramDataSourceDirective,
    ListViewComponent
  ],
  templateUrl: './process-diagram-list.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./process-diagram-list.component.scss']
})
export class ProcessDiagramListComponent {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly confirmationService = inject(ConfirmationService);
  private readonly notificationService = inject(NotificationService);
  private readonly inputService = inject(InputService);
  private readonly dataService = inject(ProcessDiagramDataService);

  protected readonly plusIcon = MM_ACTION_ICONS.add;
  protected readonly editIcon = MM_ACTION_ICONS.edit;
  protected readonly deleteIcon = MM_ACTION_ICONS.delete;

  /** Texts in the host language (live: read in computed()s and at the moment a message is shown). */
  protected readonly texts = injectProcessDiagramTexts(PROCESS_DIAGRAM_LIST_I18N_AREA, DEFAULT_PROCESS_DIAGRAM_LIST_MESSAGES);

  protected readonly emptyState = computed<MmListEmptyState>(() => ({
    title: this.texts().emptyTitle,
    text: this.texts().emptyText
  }));

  protected readonly columns = computed<ColumnDefinition[]>(() => {
    const texts = this.texts();
    return [
      { field: 'name', displayName: texts.columnName, dataType: 'text' },
      { field: 'description', displayName: texts.columnDescription, dataType: 'text' },
      { field: 'version', displayName: texts.columnVersion, dataType: 'text' },
      { field: 'canvasWidth', displayName: texts.columnWidth, dataType: 'numeric' },
      { field: 'canvasHeight', displayName: texts.columnHeight, dataType: 'numeric' }
    ];
  });

  protected readonly actionCommandItems = computed<CommandItem[]>(() => [
    { id: 'edit', type: 'link', text: this.texts().edit, svgIcon: this.editIcon, onClick: this.onEditClick }
  ]);

  protected readonly leftToolbarActions = computed<CommandItem[]>(() => [
    { id: 'new', type: 'link', text: this.texts().newDiagram, svgIcon: this.plusIcon, primary: true, onClick: this.onNewDiagram }
  ]);

  protected readonly contextMenuCommandItems = computed<CommandItem[]>(() => [
    { id: 'delete', type: 'link', text: this.texts().delete, danger: true, onClick: this.onDeleteClick, svgIcon: this.deleteIcon }
  ]);

  @ViewChild('dir', { static: false }) dataSource!: ProcessDiagramDataSourceDirective;

  protected onRowClick(event: unknown): void {
    const diagram = event as ProcessDiagramSummary;
    if (diagram?.rtId) {
      // Use relative navigation
      this.router.navigate([diagram.rtId], { relativeTo: this.route });
    }
  }

  protected onEditClick = async (eventArgs: CommandItemExecuteEventArgs): Promise<void> => {
    const diagram = eventArgs.data as ProcessDiagramSummary;
    if (diagram?.rtId) {
      // Use relative navigation
      await this.router.navigate([diagram.rtId], { relativeTo: this.route });
    }
  }

  protected onNewDiagram = async (): Promise<void> => {
    const texts = this.texts();
    const name = await this.inputService.showInputDialog(
      texts.newDiagramDialogTitle,
      texts.newDiagramDialogMessage,
      texts.newDiagramDialogPlaceholder,
      texts.create
    );

    if (!name || name.trim().length === 0) {
      return;
    }

    try {
      const diagram = await this.dataService.createDiagram({
        id: '',
        name: name.trim(),
        version: '1.0',
        canvas: {
          width: 1200,
          height: 800,
          backgroundColor: '#fafafa'
        },
        elements: [],
        connections: []
      });

      this.notificationService.show({
        content: formatProcessDiagramText(this.texts().diagramCreated, { name: diagram.name }),
        hideAfter: 3000,
        position: { horizontal: 'right', vertical: 'top' },
        animation: { type: 'fade', duration: 400 },
        type: { style: 'success', icon: true }
      });

      // Refresh the list
      this.dataSource.refresh();

      // Navigate to the new diagram using relative navigation
      if (diagram.id) {
        await this.router.navigate([diagram.id], { relativeTo: this.route });
      }
    } catch (error) {
      console.error('Error creating diagram:', error);
      this.notificationService.show({
        content: this.texts().createFailed,
        hideAfter: 3000,
        position: { horizontal: 'right', vertical: 'top' },
        animation: { type: 'fade', duration: 400 },
        type: { style: 'error', icon: true }
      });
    }
  }

  protected onDeleteClick = async (eventArgs: CommandItemExecuteEventArgs): Promise<void> => {
    const itemsToDelete: ProcessDiagramSummary[] = eventArgs.data instanceof Array ? eventArgs.data : [eventArgs.data];

    if (itemsToDelete.length === 0) return;

    const texts = this.texts();
    const single = itemsToDelete.length === 1;
    const targetName = single
      ? (itemsToDelete[0].name || itemsToDelete[0].rtId)
      : processDiagramCountText(texts, 'diagramCount', itemsToDelete.length);

    // AB#5580: danger confirmation naming the target (Studio action guideline §2.4).
    const confirmed = await this.confirmationService.showDangerConfirm({
      title: single
        ? formatProcessDiagramText(texts.deleteTitle, { name: targetName })
        : formatProcessDiagramText(texts.deleteManyTitle, { target: targetName }),
      targetName,
      consequence: single ? texts.deleteConsequence : texts.deleteManyConsequence,
      confirmText: single ? texts.deleteConfirm : texts.deleteManyConfirm,
    });

    if (confirmed) {
      try {
        for (const item of itemsToDelete) {
          await this.dataService.deleteDiagram(item.rtId);
        }

        this.notificationService.show({
          content: processDiagramCountText(this.texts(), 'deleted', itemsToDelete.length),
          hideAfter: 3000,
          position: { horizontal: 'right', vertical: 'top' },
          animation: { type: 'fade', duration: 400 },
          type: { style: 'success', icon: true }
        });

        // Refresh the list
        this.dataSource.refresh();
      } catch (error) {
        console.error('Error deleting diagram:', error);
        this.notificationService.show({
          content: this.texts().deleteFailed,
          hideAfter: 3000,
          position: { horizontal: 'right', vertical: 'top' },
          animation: { type: 'fade', duration: 400 },
          type: { style: 'error', icon: true }
        });
      }
    }
  }
}
