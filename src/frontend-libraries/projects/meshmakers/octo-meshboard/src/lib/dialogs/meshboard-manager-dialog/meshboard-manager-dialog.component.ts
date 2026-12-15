import { Component, OnInit, Signal, inject, signal, computed, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DialogRef, DialogService, DialogModule } from '@progress/kendo-angular-dialog';
import { ButtonModule } from '@progress/kendo-angular-buttons';
import { InputsModule } from '@progress/kendo-angular-inputs';
import { SVGIconModule } from '@progress/kendo-angular-icons';
import {
  plusIcon,
  pencilIcon,
  checkIcon,
  xIcon,
  gridLayoutIcon,
  uploadIcon,
  pinIcon,
  unpinIcon
} from '@progress/kendo-svg-icons';
import { AssetRepoService, JobManagementService, TENANT_ID_PROVIDER, TenantIdProvider } from '@meshmakers/octo-services';
import { ConfirmationService, ImportStrategyDialogService, MM_ACTION_ICONS } from '@meshmakers/shared-ui';
import { firstValueFrom } from 'rxjs';

import { MeshBoardStateService } from '../../services/meshboard-state.service';
import { PersistedMeshBoard } from '../../services/meshboard-persistence.service';
import { MESHBOARD_TEXT_RESOLVER, resolveMeshBoardText } from '../../utils/meshboard-labels';
import { MESHBOARD_DESCRIPTION_MARKER, readMeshBoardNavigation } from '../../utils/meshboard-description-codec';
import { injectMeshBoardTexts } from '../../texts/meshboard-texts';
import { formatMeshBoardMessage } from '../../utils/meshboard-messages';

/** Translation area of the MeshBoard manager dialog: keys `MM.OCTO_MESHBOARD.MESHBOARD_MANAGER.<member>`. */
export const MESHBOARD_MANAGER_I18N_AREA = 'MESHBOARD_MANAGER';
/** English defaults of the MeshBoard manager dialog texts (mirrored in i18n/en.json). */
export const DEFAULT_MESHBOARD_MANAGER_MESSAGES = {
  description: 'Manage your MeshBoards',
  importAction: 'Import',
  newMeshBoard: 'New MeshBoard',
  createTitle: 'Create New MeshBoard',
  namePlaceholder: 'MeshBoard name',
  descriptionPlaceholder: 'Description (optional)',
  cancel: 'Cancel',
  create: 'Create',
  save: 'Save',
  close: 'Close',
  loading: 'Loading...',
  activeBadge: 'Active',
  pinnedBadge: 'Pinned',
  pinnedTooltip: 'Shown on Home',
  pinToHome: 'Pin to Home',
  removeFromHome: 'Remove from Home',
  pinToHomeAria: 'Pin to Home {name}',
  removeFromHomeAria: 'Remove from Home {name}',
  exportAction: 'Export',
  exportAria: 'Export {name}',
  duplicate: 'Duplicate',
  duplicateAria: 'Duplicate {name}',
  edit: 'Edit',
  editAria: 'Edit {name}',
  deleteMeshBoard: 'Delete MeshBoard',
  deleteAria: 'Delete MeshBoard {name}',
  deleteTitle: 'Delete MeshBoard {name}?',
  deleteConsequence: 'The MeshBoard with its widgets, variables and time filter is deleted. This cannot be undone.',
  deleteContent: 'The MeshBoard "{name}" with its widgets, variables and time filter is deleted. This cannot be undone.',
  emptyTitle: 'No MeshBoards',
  emptyText: 'Create your first MeshBoard to get started.',
  exportJobTitle: 'Export MeshBoard',
  exportJobProgress: 'Exporting "{name}"',
  importJobTitle: 'Import MeshBoard',
  importJobProgress: 'Importing "{name}"',
};

/**
 * Dialog for managing multiple MeshBoards.
 * Provides actions to switch, create, rename, delete, and pin MeshBoards
 * (pinned boards appear in the host app's end-user navigation).
 */
@Component({
  selector: 'mm-meshboard-manager-dialog',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ButtonModule,
    DialogModule,
    InputsModule,
    SVGIconModule
  ],
  templateUrl: './meshboard-manager-dialog.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './meshboard-manager-dialog.component.scss'
})
export class MeshBoardManagerDialogComponent implements OnInit {
  private readonly dialogRef = inject(DialogRef);
  private readonly textResolver = inject(MESHBOARD_TEXT_RESOLVER, { optional: true });
  private readonly stateService = inject(MeshBoardStateService);
  private readonly dialogService = inject(DialogService);
  private readonly confirmationService = inject(ConfirmationService, { optional: true });
  private readonly assetRepoService = inject(AssetRepoService);
  private readonly jobManagementService = inject(JobManagementService);
  private readonly importStrategyDialogService = inject(ImportStrategyDialogService);

  /** Texts of the dialog in the host's language. */
  protected readonly texts: Signal<typeof DEFAULT_MESHBOARD_MANAGER_MESSAGES>;

  constructor() {
    this.texts = injectMeshBoardTexts(MESHBOARD_MANAGER_I18N_AREA, DEFAULT_MESHBOARD_MANAGER_MESSAGES);
  }

  /**
   * The board name as listed: the host's `MESHBOARD_TEXT_RESOLVER` may show a text it knows (a seeded
   * board) in the current language; editing always starts from the stored name.
   */
  protected shownName(meshBoard: PersistedMeshBoard): string {
    return resolveMeshBoardText(this.textResolver, { kind: 'boardName', rtId: meshBoard.rtId, text: meshBoard.name });
  }

  /** The board description as listed, like {@link shownName}. */
  protected shownDescription(meshBoard: PersistedMeshBoard): string {
    return resolveMeshBoardText(this.textResolver, { kind: 'boardDescription', rtId: meshBoard.rtId, text: this.getDisplayDescription(meshBoard) });
  }

  /** A dialog text with `{name}` filled in (template helper). */
  protected withName(text: string, name: string): string {
    return formatMeshBoardMessage(text, { name });
  }

  // Try to get provider from DI first
  private readonly injectedTenantIdProvider = inject(TENANT_ID_PROVIDER, { optional: true });

  // Property that can be set by parent when opening dialog dynamically
  public externalTenantIdProvider: TenantIdProvider | null = null;

  // Dashboard CK Type ID for export
  private readonly DASHBOARD_CK_TYPE_ID = 'System.UI/Dashboard';

  // Marker used in description to encode variables (same as in persistence service)
  private readonly VARIABLES_MARKER = MESHBOARD_DESCRIPTION_MARKER;

  /**
   * Gets the tenant ID provider from either external property or DI.
   */
  private get tenantIdProvider(): TenantIdProvider | null {
    return this.externalTenantIdProvider ?? this.injectedTenantIdProvider;
  }

  // Icons
  protected readonly plusIcon = plusIcon;
  protected readonly trashIcon = MM_ACTION_ICONS.delete;
  protected readonly pencilIcon = pencilIcon;
  protected readonly checkIcon = checkIcon;
  protected readonly xIcon = xIcon;
  protected readonly gridLayoutIcon = gridLayoutIcon;
  /** Export (canonical export icon, AB#5580). */
  protected readonly downloadIcon = MM_ACTION_ICONS.export;
  protected readonly uploadIcon = uploadIcon;
  /** Duplicate (canonical duplicate icon, AB#5580). */
  protected readonly copyIcon = MM_ACTION_ICONS.duplicate;
  protected readonly pinIcon = pinIcon;
  protected readonly unpinIcon = unpinIcon;

  // Export/Import/Duplicate/Pin state
  protected readonly isExporting = signal(false);
  protected readonly isImporting = signal(false);
  protected readonly isDuplicating = signal(false);
  protected readonly isPinning = signal(false);

  // State - use computed to ensure reactivity
  protected readonly meshBoards = computed(() => this.stateService.availableMeshBoards());
  protected readonly currentMeshBoardId = computed(() => this.stateService.persistedMeshBoardId());
  protected readonly isLoading = signal(false);

  // Editing state
  protected readonly editingId = signal<string | null>(null);
  protected readonly editingName = signal('');
  protected readonly editingDescription = signal('');
  /** Preserved encoded suffix (variables/timeFilter) from the raw description */
  private editingEncodedSuffix = '';

  // Create new state
  protected readonly isCreating = signal(false);
  protected readonly newName = signal('');
  protected readonly newDescription = signal('');

  // Computed
  protected readonly hasMeshBoards = computed(() => this.meshBoards().length > 0);

  async ngOnInit(): Promise<void> {
    await this.refresh();
  }

  /**
   * Refreshes the list of MeshBoards.
   */
  private async refresh(): Promise<void> {
    this.isLoading.set(true);
    try {
      await this.stateService.refreshMeshBoardList();
    } catch (err) {
      console.error('Error refreshing MeshBoard list:', err);
    } finally {
      this.isLoading.set(false);
    }
  }

  /**
   * Checks if a MeshBoard is the currently active one.
   */
  isActive(meshBoard: PersistedMeshBoard): boolean {
    return meshBoard.rtId === this.currentMeshBoardId();
  }

  /**
   * Gets the display description for a MeshBoard.
   * Strips the encoded variables/timeFilter JSON from the raw description.
   */
  getDisplayDescription(meshBoard: PersistedMeshBoard): string {
    if (!meshBoard.description) {
      return '';
    }
    const markerIndex = meshBoard.description.indexOf(this.VARIABLES_MARKER);
    if (markerIndex === -1) {
      return meshBoard.description;
    }
    return meshBoard.description.substring(0, markerIndex).replace(/\n+$/, '');
  }

  /**
   * Gets the encoded suffix (variables/timeFilter) from a MeshBoard's raw description.
   * Returns the suffix including the marker and JSON, or empty string if none.
   */
  private getEncodedSuffix(meshBoard: PersistedMeshBoard): string {
    if (!meshBoard.description) {
      return '';
    }
    const markerIndex = meshBoard.description.indexOf(this.VARIABLES_MARKER);
    if (markerIndex === -1) {
      return '';
    }
    // Include a newline before the marker to separate from the user description
    return '\n' + meshBoard.description.substring(markerIndex);
  }

  /**
   * Whether a MeshBoard is pinned to the host app's end-user navigation.
   */
  isPinned(meshBoard: PersistedMeshBoard): boolean {
    return readMeshBoardNavigation(meshBoard.description)?.pinned === true;
  }

  /**
   * Pins or unpins a MeshBoard for the host app's end-user navigation.
   */
  async togglePinned(meshBoard: PersistedMeshBoard): Promise<void> {
    this.isPinning.set(true);
    try {
      await this.stateService.setMeshBoardPinned(meshBoard.rtId, !this.isPinned(meshBoard));
    } catch (err) {
      console.error('Error pinning MeshBoard:', err);
    } finally {
      this.isPinning.set(false);
    }
  }

  /**
   * Checks if a MeshBoard is being edited.
   */
  isEditing(meshBoard: PersistedMeshBoard): boolean {
    return this.editingId() === meshBoard.rtId;
  }

  /**
   * Switches to a different MeshBoard.
   */
  async switchTo(meshBoard: PersistedMeshBoard): Promise<void> {
    if (this.isActive(meshBoard)) {
      return;
    }

    this.isLoading.set(true);
    try {
      await this.stateService.switchToMeshBoard(meshBoard.rtId);
      this.dialogRef.close();
    } catch (err) {
      console.error('Error switching MeshBoard:', err);
      this.isLoading.set(false);
    }
  }

  /**
   * Starts editing a MeshBoard.
   */
  startEdit(meshBoard: PersistedMeshBoard): void {
    this.editingId.set(meshBoard.rtId);
    this.editingName.set(meshBoard.name);
    // Use decoded description without the encoded variables/timeFilter
    this.editingDescription.set(this.getDisplayDescription(meshBoard));
    // Preserve the encoded suffix so it can be re-appended on save
    this.editingEncodedSuffix = this.getEncodedSuffix(meshBoard);
  }

  /**
   * Cancels editing a MeshBoard.
   */
  cancelEdit(): void {
    this.editingId.set(null);
    this.editingName.set('');
    this.editingDescription.set('');
    this.editingEncodedSuffix = '';
  }

  /**
   * Saves the edited MeshBoard.
   * Re-appends the encoded variables/timeFilter suffix to the description
   * so that variables and time filter settings are not lost on rename.
   */
  async saveEdit(): Promise<void> {
    const id = this.editingId();
    if (!id || this.editingName().trim().length === 0) {
      return;
    }

    this.isLoading.set(true);
    try {
      // Re-append the encoded suffix to preserve variables/timeFilter
      const description = this.editingDescription().trim() + this.editingEncodedSuffix;
      await this.stateService.renameMeshBoard(
        id,
        this.editingName().trim(),
        description
      );
      this.cancelEdit();
    } catch (err) {
      console.error('Error renaming MeshBoard:', err);
    } finally {
      this.isLoading.set(false);
    }
  }

  /**
   * Deletes a MeshBoard after confirmation.
   */
  async delete(meshBoard: PersistedMeshBoard): Promise<void> {
    const confirmed = await this.confirmDelete(this.shownName(meshBoard));
    if (!confirmed) {
      return;
    }

    this.isLoading.set(true);
    try {
      await this.stateService.deleteMeshBoard(meshBoard.rtId);
    } catch (err) {
      console.error('Error deleting MeshBoard:', err);
    } finally {
      this.isLoading.set(false);
    }
  }

  /**
   * Duplicates a MeshBoard including all widgets, variables, and time filter settings.
   */
  async duplicate(meshBoard: PersistedMeshBoard): Promise<void> {
    this.isDuplicating.set(true);
    try {
      await this.stateService.duplicateMeshBoard(meshBoard.rtId);
    } catch (err) {
      console.error('Error duplicating MeshBoard:', err);
    } finally {
      this.isDuplicating.set(false);
    }
  }

  /**
   * Shows a confirmation dialog before deleting.
   */
  private async confirmDelete(meshBoardName: string): Promise<boolean> {
    const texts = this.texts();
    // AB#5580: danger confirmation naming the MeshBoard (Cancel left and focused, danger right).
    if (this.confirmationService) {
      return this.confirmationService.showDangerConfirm({
        title: this.withName(texts.deleteTitle, meshBoardName),
        targetName: meshBoardName,
        consequence: texts.deleteConsequence,
        confirmText: texts.deleteMeshBoard,
      });
    }

    // Fallback for hosts without ConfirmationService (provideMmSharedUi).
    const dialogRef = this.dialogService.open({
      title: this.withName(texts.deleteTitle, meshBoardName),
      content: this.withName(texts.deleteContent, meshBoardName),
      actions: [
        { text: texts.cancel, fillMode: 'flat' },
        { text: texts.deleteMeshBoard, themeColor: 'error', primary: true }
      ],
      width: 450
    });

    try {
      const result = await firstValueFrom(dialogRef.result);
      return !!result && typeof result === 'object' && 'text' in result && result.text === texts.deleteMeshBoard;
    } catch {
      // Dialog was closed without action
      return false;
    }
  }

  /**
   * Starts creating a new MeshBoard.
   */
  startCreate(): void {
    this.isCreating.set(true);
    this.newName.set('');
    this.newDescription.set('');
  }

  /**
   * Cancels creating a new MeshBoard.
   */
  cancelCreate(): void {
    this.isCreating.set(false);
    this.newName.set('');
    this.newDescription.set('');
  }

  /**
   * Creates a new MeshBoard.
   */
  async create(): Promise<void> {
    if (this.newName().trim().length === 0) {
      return;
    }

    this.isLoading.set(true);
    try {
      await this.stateService.createNewMeshBoard(
        this.newName().trim(),
        this.newDescription().trim()
      );
      this.cancelCreate();
      // Close dialog and show the new MeshBoard
      this.dialogRef.close();
    } catch (err) {
      console.error('Error creating MeshBoard:', err);
      this.isLoading.set(false);
    }
  }

  /**
   * Closes the dialog.
   */
  close(): void {
    this.dialogRef.close();
  }

  /**
   * Checks if export is available (requires tenant provider).
   */
  get canExport(): boolean {
    return this.tenantIdProvider !== null;
  }

  /**
   * Exports a MeshBoard as a deep graph.
   */
  async exportMeshBoard(meshBoard: PersistedMeshBoard, event: Event): Promise<void> {
    event.stopPropagation();

    if (!this.tenantIdProvider) {
      console.error('Export not available: MESHBOARD_TENANT_ID_PROVIDER not configured');
      return;
    }

    const tenantId = await this.tenantIdProvider();
    if (!tenantId) {
      console.error('Export failed: Could not get tenant ID');
      return;
    }

    this.isExporting.set(true);
    try {
      // Start the export job
      const jobId = await this.assetRepoService.exportRtModelDeepGraph(
        tenantId,
        [meshBoard.rtId],
        this.DASHBOARD_CK_TYPE_ID
      );

      if (!jobId) {
        throw new Error('Failed to start export job'); // i18n-raw-ok: logged to the console only
      }

      // Wait for job to complete with progress dialog
      const success = await this.jobManagementService.waitForJob(
        jobId,
        this.texts().exportJobTitle,
        this.withName(this.texts().exportJobProgress, this.shownName(meshBoard))
      );

      if (success) {
        // Download the result
        const fileName = `${meshBoard.name.replace(/[^a-zA-Z0-9]/g, '_')}_export.zip`;
        await this.jobManagementService.downloadJobResult(tenantId, jobId, fileName);
      }
    } catch (err) {
      console.error('Error exporting MeshBoard:', err);
    } finally {
      this.isExporting.set(false);
    }
  }

  /**
   * Triggers the file input for importing a MeshBoard.
   */
  triggerImport(): void {
    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = '.zip';
    fileInput.onchange = async (event: Event) => {
      const target = event.target as HTMLInputElement;
      const file = target.files?.[0];
      if (file) {
        await this.importMeshBoard(file);
      }
    };
    fileInput.click();
  }

  /**
   * Imports a MeshBoard from a ZIP file.
   */
  async importMeshBoard(file: File): Promise<void> {
    if (!this.tenantIdProvider) {
      console.error('Import not available: MESHBOARD_TENANT_ID_PROVIDER not configured');
      return;
    }

    const tenantId = await this.tenantIdProvider();
    if (!tenantId) {
      console.error('Import failed: Could not get tenant ID');
      return;
    }

    const strategy = await this.importStrategyDialogService.showImportStrategyDialog(this.texts().importJobTitle);
    if (strategy === null) return;

    this.isImporting.set(true);
    try {
      // Start the import job
      const jobId = await this.assetRepoService.importRtModel(tenantId, file, strategy);

      if (!jobId) {
        throw new Error('Failed to start import job'); // i18n-raw-ok: logged to the console only
      }

      // Wait for job to complete with progress dialog
      const success = await this.jobManagementService.waitForJob(
        jobId,
        this.texts().importJobTitle,
        this.withName(this.texts().importJobProgress, file.name)
      );

      if (success) {
        // Refresh the list to show the imported MeshBoard
        await this.refresh();
      }
    } catch (err) {
      console.error('Error importing MeshBoard:', err);
    } finally {
      this.isImporting.set(false);
    }
  }
}
