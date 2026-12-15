import { Component, inject, ViewChild, ChangeDetectionStrategy, computed } from '@angular/core';
import { Router, ActivatedRoute } from '@angular/router';
import { ColumnDefinition, ConfirmationService, InputService, ListViewComponent, MM_ACTION_ICONS, MmListEmptyState } from '@meshmakers/shared-ui';
import { NotificationService } from '@progress/kendo-angular-notification';
import { CommandItem, CommandItemExecuteEventArgs } from '@meshmakers/shared-services';
import { SymbolLibraryService, SymbolLibrarySummary } from '../../services/symbol-library.service';
import { SymbolLibraryDataSourceDirective } from '../data-sources/symbol-library-data-source.directive';
import { formatProcessDiagramText, injectProcessDiagramTexts, processDiagramCountText } from '../../texts/process-diagram-texts';

export const SYMBOL_LIBRARY_LIST_I18N_AREA = 'SYMBOL_LIBRARY_LIST';

/** English defaults of the symbol library list page texts (mirrored in i18n/en.json). */
export const DEFAULT_SYMBOL_LIBRARY_LIST_MESSAGES = {
  emptyTitle: 'No symbol libraries yet',
  emptyText: 'Create your first library with New library.',
  columnName: 'Name',
  columnDescription: 'Description',
  columnSymbols: 'Symbols',
  columnReadOnly: 'Read Only',
  viewSymbols: 'View symbols',
  newLibrary: 'New library',
  delete: 'Delete',
  newLibraryDialogTitle: 'New Symbol Library',
  newLibraryDialogMessage: 'Enter the name for the new symbol library:',
  newLibraryDialogPlaceholder: 'Library name',
  create: 'Create',
  libraryCreated: 'Library "{name}" created successfully',
  createFailed: 'Failed to create library',
  cannotDeleteReadOnly: 'Cannot delete read-only libraries',
  libraryCountOne: '{count} symbol library',
  libraryCountOther: '{count} symbol libraries',
  deleteTitle: 'Delete symbol library {name}?',
  deleteManyTitle: 'Delete {target}?',
  deleteConsequence: 'The library and all its symbols are deleted. Diagrams using them lose these symbols. This cannot be undone.',
  deleteManyConsequence: 'The libraries and all their symbols are deleted. Diagrams using them lose these symbols. This cannot be undone.',
  deleteConfirm: 'Delete symbol library',
  deleteManyConfirm: 'Delete symbol libraries',
  deleteComingSoon: 'Delete library functionality coming soon',
  deleteFailed: 'Failed to delete library'
};

/**
 * Symbol Library List Page Component.
 * Displays a list of available symbol libraries with CRUD operations.
 *
 * This component uses relative navigation, so it can be used in any app
 * by defining appropriate routes.
 *
 * Expected route structure:
 * - Current: Symbol library list
 * - :libraryId: Navigate to library detail
 */
@Component({
  selector: 'mm-symbol-library-list',
  standalone: true,
  imports: [
    SymbolLibraryDataSourceDirective,
    ListViewComponent
  ],
  templateUrl: './symbol-library-list.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './symbol-library-list.component.scss'
})
export class SymbolLibraryListComponent {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly confirmationService = inject(ConfirmationService);
  private readonly notificationService = inject(NotificationService);
  private readonly inputService = inject(InputService);
  private readonly symbolLibraryService = inject(SymbolLibraryService);

  protected readonly plusIcon = MM_ACTION_ICONS.add;
  protected readonly editIcon = MM_ACTION_ICONS.edit;
  protected readonly deleteIcon = MM_ACTION_ICONS.delete;
  protected readonly viewIcon = MM_ACTION_ICONS.view;

  /** Texts in the host language (live: read in computed()s and at the moment a message is shown). */
  protected readonly texts = injectProcessDiagramTexts(SYMBOL_LIBRARY_LIST_I18N_AREA, DEFAULT_SYMBOL_LIBRARY_LIST_MESSAGES);

  protected readonly emptyState = computed<MmListEmptyState>(() => ({
    title: this.texts().emptyTitle,
    text: this.texts().emptyText
  }));

  protected readonly columns = computed<ColumnDefinition[]>(() => {
    const texts = this.texts();
    return [
      { field: 'name', displayName: texts.columnName, dataType: 'text' },
      { field: 'description', displayName: texts.columnDescription, dataType: 'text' },
      { field: 'symbolCount', displayName: texts.columnSymbols, dataType: 'numeric' },
      { field: 'isReadOnly', displayName: texts.columnReadOnly, dataType: 'boolean' }
    ];
  });

  protected readonly actionCommandItems = computed<CommandItem[]>(() => [
    { id: 'view', type: 'link', text: this.texts().viewSymbols, svgIcon: this.viewIcon, onClick: this.onViewClick }
  ]);

  protected readonly leftToolbarActions = computed<CommandItem[]>(() => [
    { id: 'new', type: 'link', text: this.texts().newLibrary, svgIcon: this.plusIcon, primary: true, onClick: this.onNewLibrary }
  ]);

  protected readonly contextMenuCommandItems = computed<CommandItem[]>(() => [
    { id: 'delete', type: 'link', text: this.texts().delete, danger: true, onClick: this.onDeleteClick, svgIcon: this.deleteIcon }
  ]);

  @ViewChild('dir', { static: false }) dataSource!: SymbolLibraryDataSourceDirective;

  protected onRowClick(event: unknown): void {
    const library = event as SymbolLibrarySummary;
    if (library?.rtId) {
      // Use relative navigation
      this.router.navigate([library.rtId], { relativeTo: this.route });
    }
  }

  protected onViewClick = async (eventArgs: CommandItemExecuteEventArgs): Promise<void> => {
    const library = eventArgs.data as SymbolLibrarySummary;
    if (library?.rtId) {
      // Use relative navigation
      await this.router.navigate([library.rtId], { relativeTo: this.route });
    }
  }

  protected onNewLibrary = async (): Promise<void> => {
    const texts = this.texts();
    const name = await this.inputService.showInputDialog(
      texts.newLibraryDialogTitle,
      texts.newLibraryDialogMessage,
      texts.newLibraryDialogPlaceholder,
      texts.create
    );

    if (!name || name.trim().length === 0) {
      return;
    }

    try {
      const library = await this.symbolLibraryService.createLibrary({
        name: name.trim(),
        version: '1.0.0',
        isBuiltIn: false,
        isReadOnly: false
      });

      this.notificationService.show({
        content: formatProcessDiagramText(this.texts().libraryCreated, { name: library.name }),
        hideAfter: 3000,
        position: { horizontal: 'right', vertical: 'top' },
        animation: { type: 'fade', duration: 400 },
        type: { style: 'success', icon: true }
      });

      // Refresh the list
      this.dataSource.refresh();

      // Navigate to the new library using relative navigation
      if (library.id) {
        await this.router.navigate([library.id], { relativeTo: this.route });
      }
    } catch (error) {
      console.error('Error creating library:', error);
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
    const itemsToDelete: SymbolLibrarySummary[] = eventArgs.data instanceof Array ? eventArgs.data : [eventArgs.data];

    if (itemsToDelete.length === 0) return;

    // Check for read-only libraries
    const readOnlyItems = itemsToDelete.filter(item => item.isReadOnly);
    if (readOnlyItems.length > 0) {
      this.notificationService.show({
        content: this.texts().cannotDeleteReadOnly,
        hideAfter: 3000,
        position: { horizontal: 'right', vertical: 'top' },
        animation: { type: 'fade', duration: 400 },
        type: { style: 'warning', icon: true }
      });
      return;
    }

    const texts = this.texts();
    const single = itemsToDelete.length === 1;
    const targetName = single
      ? (itemsToDelete[0].name || itemsToDelete[0].rtId)
      : processDiagramCountText(texts, 'libraryCount', itemsToDelete.length);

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
        // TODO: Implement delete via SymbolLibraryService
        this.notificationService.show({
          content: this.texts().deleteComingSoon,
          hideAfter: 3000,
          position: { horizontal: 'right', vertical: 'top' },
          animation: { type: 'fade', duration: 400 },
          type: { style: 'info', icon: true }
        });
      } catch (error) {
        console.error('Error deleting library:', error);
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
