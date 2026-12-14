import { GetRuntimeEntityByIdDtoGQL } from '../graphQL/getRuntimeEntityById';
import {
  AfterViewInit,
  OnInit,
  Component,
  computed,
  inject,
  input,
  signal,
  ViewChild,
  ChangeDetectionStrategy
} from '@angular/core';
import { applyRuntimeBrowserTreeTexts, bindRuntimeBrowserTreeTexts } from './runtime-browser-tree-texts';
import { Location } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { CommandItem, TreeItemDataTyped } from '@meshmakers/shared-services';
import {
  BaseTreeDetailComponent,
  ConfirmationService,
  InputService,
  MM_ACTION_ICONS,
  NodeDroppedEvent,
} from '@meshmakers/shared-ui';
import { NotificationService } from '@progress/kendo-angular-notification';
import { locationsIcon, SVGIcon } from '@progress/kendo-svg-icons';
import { firstValueFrom } from 'rxjs';
import {
  CkModelDto,
  CkTypeDto,
  CkTypeSelectorService,
  GetCkTypesDtoGQL,
  RtEntityDto,
} from '@meshmakers/octo-services';
import { AssociationValidationService } from './services/association-validation.service';
import {
  EntitySavedEvent,
  RuntimeBrowserDetailsComponent,
} from './components/runtime-browser-details.component';
import type { ExpressionValidatorFn } from './components/data-mapping/data-mapping-list.component';
import { PerspectiveSwitcherComponent } from './components/perspective-switcher/perspective-switcher.component';
import { BUILT_IN_SPATIAL_PERSPECTIVE, RuntimeBrowserDataSource } from './data-sources/runtime-browser-data-source.service';
import { PerspectiveDefinition } from './services/tree-navigation-config.service';
import { RtEntityIdHelper } from './models/rt-entity-id';
import {
  DEFAULT_RUNTIME_BROWSER_MESSAGES,
  injectRuntimeBrowserMessages,
  RuntimeBrowserMessages,
} from './runtime-browser.model';
import {
  BrowserState,
  RuntimeBrowserStateService,
} from './services/runtime-browser-state.service';
import { TypeHelperService } from './services/type-helper.service';
import {
  ANY_ENTITY_RT_CK_TYPE_ID,
  CREATE_RELATED_TO_QUERY_PARAM,
  prepareCreate,
  resolveEntityToOpenAfterCreate,
  ROOT_LEVEL_EXCLUDED_CK_MODELS,
} from './runtime-browser-create-context';
import { entityDisplayName } from './models/entity-display-name';
import { PageComponent } from '../page/page.component';

// Extended type to handle both Runtime Entities and CK Models/Types
type BrowserItem =
  | RtEntityDto
  | CkModelDto
  | CkTypeDto
  | { isCkModelsRoot?: boolean; ckModelId?: string };

@Component({
  selector: 'mm-runtime-browser',
  imports: [
    PageComponent,
    BaseTreeDetailComponent,
    RuntimeBrowserDetailsComponent,
    PerspectiveSwitcherComponent,
  ],
  template: `
    <mm-page class="runtime-browser-container kendo-theme-provider" [pageTitle]="resolvedMessages().title">
      <div class="runtime-browser-panel">
        <mm-perspective-switcher
          [perspectives]="displayPerspectives()"
          [activeKey]="activePerspectiveKey()"
          [label]="resolvedMessages().perspective ?? 'Perspective'"
          (perspectiveChange)="onPerspectiveChange($event)"
        ></mm-perspective-switcher>
        <mm-base-tree-detail
          #treeDetail
          [treeDataSource]="dataSource"
          [leftPaneSize]="'25%'"
          [leftToolbarActions]="leftToolbarActions"
          [rightToolbarActions]="rightToolbarActions"
          (nodeSelected)="onNodeSelected($event)"
          (nodeDropped)="onNodeDropped($event)"
        >
          <mm-runtime-browser-details
            #detailsPanel
            slot="detail-panel"
            [selectedItem]="selectedItem"
            [messages]="resolvedMessages()"
            [showDataMapping]="showDataMapping()"
            [expressionValidator]="expressionValidator()"
            (entitySaved)="onEntitySaved($event)"
          >
          </mm-runtime-browser-details>
        </mm-base-tree-detail>
      </div>
    </mm-page>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./runtime-browser.component.scss'],
})
export class RuntimeBrowserComponent implements OnInit, AfterViewInit {
  protected readonly ckTypesGQL = inject(GetCkTypesDtoGQL);
  protected readonly dataSource = inject(RuntimeBrowserDataSource);
  private readonly getRuntimeEntityByIdGQL = inject(GetRuntimeEntityByIdDtoGQL);
  private readonly inputService = inject(InputService);
  private readonly confirmation = inject(ConfirmationService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly location = inject(Location);
  private readonly stateService = inject(RuntimeBrowserStateService);
  private readonly typeHelperService = inject(TypeHelperService);
  private readonly notificationService = inject(NotificationService);
  private readonly associationValidationService = inject(AssociationValidationService);
  private readonly ckTypeSelectorService = inject(CkTypeSelectorService);

  private isSelectedItemAnRtEntity = false;
  private isLoading = false;
  /** True while a click on Create loads the Basic tree types; Create is disabled meanwhile. */
  private isPreparingCreate = false;
  private isEditing = false;

  messages = input<Partial<RuntimeBrowserMessages>>({});
  showDataMapping = input(true);
  /**
   * Optional expression validator function for DataPointMapping expressions.
   * Passed through to RuntimeBrowserDetailsComponent → EntityDetailViewComponent → DataMappingListComponent.
   */
  expressionValidator = input<ExpressionValidatorFn | undefined>(undefined);
  private readonly resolveMessages = injectRuntimeBrowserMessages();
  /** Host overrides, then the host's translation (`MM_TRANSLATE`, follows `MM_LANGUAGE`), then English. */
  protected readonly resolvedMessages = computed<RuntimeBrowserMessages>(() => this.resolveMessages(this.messages()));

  /** Selectable tree perspectives (AB#4263); switcher hides itself when <= 1. */
  protected readonly perspectives = signal<PerspectiveDefinition[]>([]);
  /** The perspectives as shown in the switcher: the built-in one under its name in the host's language. */
  protected readonly displayPerspectives = computed(() => {
    const spatialName = this.resolvedMessages().spatialPerspective;
    return this.perspectives().map(p =>
      (p === BUILT_IN_SPATIAL_PERSPECTIVE && spatialName ? { ...p, displayName: spatialName } : p));
  });
  protected readonly activePerspectiveKey = signal<string>(
    this.dataSource.getActivePerspectiveKey(),
  );

  /** Switches the active perspective and reloads the tree from its new roots. */
  protected async onPerspectiveChange(key: string): Promise<void> {
    this.dataSource.setActivePerspective(key);
    this.activePerspectiveKey.set(key);
    await this.treeDetail?.refreshTree();
  }

  private async loadPerspectives(): Promise<void> {
    try {
      this.perspectives.set(await this.dataSource.getPerspectives());
      this.activePerspectiveKey.set(this.dataSource.getActivePerspectiveKey());
    } catch (error) {
      console.error('Error loading perspectives', error);
    }
  }

  @ViewChild('treeDetail', { static: false })
  treeDetail!: BaseTreeDetailComponent<BrowserItem>;
  @ViewChild('detailsPanel', { static: false })
  detailsPanel!: RuntimeBrowserDetailsComponent;
  // Define toolbar actions

  protected get leftToolbarActions(): CommandItem[] {
    const messages = this.resolvedMessages();
    return [
      {
        id: 'goto-entity',
        type: 'link',
        text: messages.goToEntity,
        svgIcon: locationsIcon,
        onClick: async () => await this.onGotoEntity(),
        isDisabled: () => !this.isGoToEntityButtonEnabled,
      },
    ];
  }

  protected get rightToolbarActions(): CommandItem[] {
    const messages = this.resolvedMessages();
    return [
      {
        id: 'refresh',
        type: 'link',
        text: messages.refresh,
        svgIcon: MM_ACTION_ICONS.refresh,
        onClick: async () => await this.onRefresh(),
        isDisabled: () => !this.isRefreshButtonEnabled,
      },
      {
        id: 'create',
        type: 'link',
        text: messages.create,
        svgIcon: MM_ACTION_ICONS.add,
        onClick: async () => await this.onCreate(),
        isDisabled: () => !this.isCreateButtonEnabled,
      },
      {
        id: 'edit',
        type: 'link',
        text: messages.edit,
        svgIcon: MM_ACTION_ICONS.edit,
        onClick: async () => await this.onEdit(),
        isDisabled: () => !this.isEditButtonEnabled,
      },
      {
        id: 'delete',
        type: 'link',
        text: messages.delete,
        svgIcon: MM_ACTION_ICONS.delete,
        danger: true,
        onClick: async () => await this.onDelete(),
        isDisabled: () => !this.isDeleteButtonEnabled,
      },
    ];
  }

  private _selectedItem: TreeItemDataTyped<BrowserItem> | null = null;
  protected get selectedItem(): TreeItemDataTyped<BrowserItem> | null {
    return this._selectedItem;
  }
  protected set selectedItem(item: TreeItemDataTyped<BrowserItem> | null) {
    this._selectedItem = item;
    this.isSelectedItemAnRtEntity = item
      ? this.typeHelperService.isRuntimeEntity(item.item)
      : false;
  }

  private get isGoToEntityButtonEnabled() {
    return !this.isLoading;
  }
  private get isRefreshButtonEnabled() {
    return !this.isLoading;
  }
  private get isCreateButtonEnabled() {
    return !this.isLoading && !this.isPreparingCreate;
  }
  private get isDeleteButtonEnabled() {
    return !this.isLoading && this.isSelectedItemAnRtEntity;
  }
  private get isEditButtonEnabled() {
    return !this.isLoading && this.isSelectedItemAnRtEntity && !this.isEditing;
  }

  constructor() {
    // A language switch (or new host messages) re-labels the tree: the root-provided data source takes the
    // new texts and the tree fetches its roots again.
    bindRuntimeBrowserTreeTexts(this.dataSource, () => this.resolvedMessages(), () => void this.treeDetail?.refreshTree());
  }

  ngOnInit(): void {
    // The tree's texts (root label of the models, paging entries) are text of the page: the data source
    // takes them from the messages before the tree fetches its roots.
    applyRuntimeBrowserTreeTexts(this.dataSource, this.resolvedMessages());
  }

  ngAfterViewInit(): void {
    // Load the selectable perspectives for the switcher (AB#4263).
    void this.loadPerspectives();
    // Restore tree state after the tree has been initialized, then open Create for a related entity when the entity
    // detail page's "Add related entity" asked for it (query parameter): the restored selection would otherwise
    // replace the create form again.
    this.waitForTreeComponent()
      .then(async (isReady) => {
        if (isReady) {
          await this.restoreTreeState();
        } else {
          console.warn('⚠️ Tree component not ready, skipping state restoration');
        }
      })
      .finally(() => void this.openCreateRelatedFromRoute());
  }

  /**
   * Wait for the tree component to be fully initialized and ready
   */
  private async waitForTreeComponent(): Promise<boolean> {
    const maxAttempts = 50; // 5 seconds max (50 * 100ms)
    let attempts = 0;

    while (attempts < maxAttempts) {
      if (this.treeDetail?.waitForTreeReady) {
        const isReady = await this.treeDetail.waitForTreeReady();
        if (isReady) {
          console.debug(
            '✅ Tree component chain is ready after',
            attempts * 100,
            'ms',
          );
          return true;
        }
      }

      await new Promise((resolve) => setTimeout(resolve, 100));
      attempts++;
    }

    console.warn('⚠️ Tree component chain not ready after 5 seconds');
    return false;
  }

  /**
   * Restore the previously selected tree item and expand path
   */
  private async restoreTreeState(): Promise<void> {
    const savedState = this.stateService.getState();
    if (!savedState) {
      console.debug('No saved state to restore');
      return;
    }

    console.debug('🔄 Starting tree state restoration:', savedState);

    try {
      // First refresh the tree to ensure it's in a clean state
      await this.treeDetail.refreshTree();
      console.debug('🔄 Tree refreshed, starting restoration process');

      // Use the saved expanded keys if available, otherwise fall back to parentPath
      let ids: string[] = [];
      if (savedState.expandedKeys && savedState.expandedKeys.length > 0) {
        ids = [...savedState.expandedKeys];
      } else if (savedState.parentPath) {
        // Fallback for old saved states
        for (const pathItem of savedState.parentPath) {
          const id = this.getItemKey(pathItem);
          if (id && id !== 'undefined') {
            ids.push(id);
          }
        }
      }

      // Add the selected item's key
      const selectedItemKey = this.getItemKey(savedState);
      if (
        selectedItemKey &&
        selectedItemKey !== 'undefined' &&
        !ids.includes(selectedItemKey)
      ) {
        ids.push(selectedItemKey);
      }

      this.treeDetail.setExpandedKeys(ids);
      console.debug('🔑 Expanded keys set for restoration:', ids);

      // Give the tree time to expand visually
      await new Promise((resolve) => setTimeout(resolve, 500));

      // Create a TreeItemDataTyped from the saved state directly
      const restoredItem = this.createTreeItemFromSavedState(savedState);
      if (restoredItem) {
        console.debug('✅ Successfully restored tree selection:', restoredItem);
        // Set the selected item which will trigger the details display
        this.selectedItem = restoredItem;
        console.debug('🎯 Tree selection and details display restored');
      } else {
        console.debug(
          '❌ Could not create item from saved state, clearing state',
        );
        this.stateService.clearState();
      }
    } catch (error: unknown) {
      console.error('💥 Error restoring tree state:', error);
      this.stateService.clearState();
    }
  }

  protected onNodeSelected(treeItem: TreeItemDataTyped<unknown>): void {
    console.debug('Runtime Browser - Node selected:', treeItem);
    this.selectedItem = treeItem as TreeItemDataTyped<BrowserItem>;

    // Save the state using the expanded keys from the tree (no recursive search needed)
    this.saveStateFromExpandedKeys(this.selectedItem);
  }

  /**
   * Boilerplate for showing warning notification.
   *
   * @param message Message of the warning.
   */
  private _showWarningNotification(message: string) {
    this.notificationService.show({
      content: message,
      hideAfter: 3000,
      position: { horizontal: 'right', vertical: 'top' },
      animation: { type: 'fade', duration: 400 },
      type: { style: 'warning', icon: true },
    });
  }

  /**
   * Occurs when item has been dropped on the Runtime Browser tree.
   *
   * @param event Metadata of the drag and drop operation.
   */
  protected async onNodeDropped(event: NodeDroppedEvent<unknown>) {
    console.debug('Runtime Browser - Node dropped:', event);

    if (!event.destinationItem) {
      const msg = this.resolvedMessages().treeMoveToRootUnsupported ?? 'Moving item to the root of the tree is not supported';
      this._showWarningNotification(msg);
      console.debug(msg, event);
      return;
    }

    if (!event.sourceParent) {
      const msg = this.resolvedMessages().treeMoveOnRootUnsupported ?? 'Moving item on the root of the tree is not supported';
      this._showWarningNotification(msg);
      console.debug(msg, event);
      return;
    }

    if (!event.sourceItem.rtId || !event.destinationItem.rtId) {
      const msg = 'Moving Construction Kit objects is not supported';
      this._showWarningNotification(msg);
      console.debug(msg, event);
      return;
    }

    if (
      event.sourceItem.rtId === event.destinationItem.rtId ||
      event.sourceParent.rtId === event.destinationItem.rtId
    ) {
      const msg = 'Dropped entity to same hierarchy level';
      this._showWarningNotification(msg);
      console.debug(msg, event);
      return;
    }

    try {
      const validation = await this.associationValidationService.canMove(
        event.sourceItem.ckTypeId,
        event.destinationItem.ckTypeId,
      );

      if (!validation.allowed || !validation.navigationPropertyName) {
        const msg =
          validation.reason ??
          `Moving "${event.sourceItem.ckTypeId}" to "${event.destinationItem.ckTypeId}" is not allowed`;
        this._showWarningNotification(msg);
        return;
      }

      this.isLoading = true;
      this.treeDetail.setEnabledState(false);

      // Use legacy TreeNode-specific mutation for Basic/TreeNode, generic mutation for all others
      let updateSucceeded: boolean;
      if (event.sourceItem.ckTypeId === 'Basic/TreeNode') {
        updateSucceeded =
          await this.dataSource.updateParentChildAssociation(
            event.sourceItem.rtId,
            event.sourceParent.ckTypeId,
            event.sourceParent.rtId,
            event.destinationItem.ckTypeId,
            event.destinationItem.rtId,
          );
      } else {
        // Resolve actual ParentChild parent from backend — the tree parent (event.sourceParent)
        // may differ if the entity was loaded via RelatedClassification instead of ParentChild.
        const actualParent =
          await this.dataSource.getRuntimeEntityParentData(
            event.sourceItem.ckTypeId,
            event.sourceItem.rtId,
          );

        if (!actualParent) {
          this._showWarningNotification(
            'Cannot move entity: no ParentChild parent found',
          );
          return;
        }

        updateSucceeded =
          await this.dataSource.updateEntityAssociation(
            event.sourceItem.rtId,
            event.sourceItem.ckTypeId,
            validation.navigationPropertyName,
            actualParent.ckTypeId,
            actualParent.rtId,
            event.destinationItem.ckTypeId,
            event.destinationItem.rtId,
          );
      }

      // Update failed due to query / db error.
      if (!updateSucceeded) {
        console.debug(
          'Cannot update association due to an error in the GraphQL request.',
        );
        return;
      }

      // If new destination item (upper level) is not expanded yet, expand it.
      const expandedKeys = this.treeDetail.getExpandedKeys();
      const expandKey =
        event.destinationItem.ckTypeId === 'Basic/Tree'
          ? `${event.destinationItem.ckTypeId}@${event.destinationItem.rtId}`
          : event.destinationItem.rtId;
      if (expandedKeys.indexOf(expandKey) === -1) {
        this.treeDetail.setExpandedKeys([...expandedKeys, expandKey]);
      }

      // Refresh tree if any entity is root node, otherwise do refresh on specified entities.
      if (
        event.refreshItems.some(
          (refItem) => refItem.ckTypeId === 'Basic/Tree',
        ) ||
        event.destinationItem.ckTypeId === 'Basic/Tree'
      ) {
        await this.treeDetail.refreshTree();
      } else {
        const entitiesToRefresh = [];
        for (const toRef of event.refreshItems) {
          entitiesToRefresh.push({
            ckTypeId: toRef.ckTypeId,
            rtId: toRef.rtId,
            isRoot: toRef.ckTypeId === 'Basic/Tree',
          });
        }

        await this.treeDetail.refreshRuntimeEntities(entitiesToRefresh);
      }

      // select item afterwards to better track drag / drop
      this.selectedItem = event.sourceItem
        .dataItem as TreeItemDataTyped<BrowserItem>;
    } catch (error: unknown) {
      console.error(
        'Error updating tree node parent after drag-and-drop:',
        error,
      );
      this._showWarningNotification(
        'An error occurred while moving the entity',
      );
    } finally {
      this.treeDetail.setEnabledState(true);
      this.isLoading = false;
    }
  }

  /**
   * Save the state using the expanded keys from the tree component.
   * This is much more efficient than recursively searching for the path.
   */
  private saveStateFromExpandedKeys(
    selectedItem: TreeItemDataTyped<BrowserItem>,
  ): void {
    // Get the expanded keys directly from the tree component - these represent the path
    const expandedKeys = this.treeDetail?.getExpandedKeys() ?? [];
    console.debug('📍 Saving state with expanded keys:', expandedKeys);

    // Convert expanded keys to a simple path representation for the state service
    // The expanded keys already contain the IDs of all expanded parent nodes
    this.stateService.saveStateWithKeys(selectedItem, expandedKeys);
  }

  /**
   * Generate a unique key for a tree item (same logic as in TreeComponent)
   */
  private getItemKey(
    dataItem: TreeItemDataTyped<BrowserItem> | BrowserState | BrowserItem,
  ): string {
    const data = this.extractBrowserItem(dataItem);

    // For runtime entities
    if (data && 'rtId' in data && 'ckTypeId' in data) {
      return `${String(data.ckTypeId)}@${String(data.rtId)}`;
    }

    // For CK Models
    if (data && 'id' in data && !('rtId' in data) && !('ckTypeId' in data)) {
      return `model:${String(data.id)}`;
    }

    // For CK Types
    if (data && 'ckTypeId' in data && !('rtId' in data) && !('id' in data)) {
      return `type:${String(data.ckTypeId)}`;
    }

    // For special nodes
    if (data && 'isCkModelsRoot' in data && data.isCkModelsRoot) {
      return 'ck-models-root';
    }

    // Fallback to text
    return this.getItemText(dataItem) ?? JSON.stringify(data ?? null);
  }

  private extractBrowserItem(
    dataItem: TreeItemDataTyped<BrowserItem> | BrowserState | BrowserItem,
  ): BrowserItem | null {
    if (dataItem && typeof dataItem === 'object') {
      if ('item' in dataItem) {
        return (dataItem as TreeItemDataTyped<BrowserItem>).item;
      }
      if ('selectedItemData' in dataItem) {
        return (dataItem as BrowserState).selectedItemData;
      }
    }
    return dataItem as BrowserItem;
  }

  private getItemText(
    dataItem: TreeItemDataTyped<BrowserItem> | BrowserState | BrowserItem,
  ): string | undefined {
    if (dataItem && typeof dataItem === 'object') {
      if ('text' in dataItem && typeof dataItem.text === 'string') {
        return dataItem.text;
      }
      if (
        'selectedItemText' in dataItem &&
        typeof dataItem.selectedItemText === 'string'
      ) {
        return dataItem.selectedItemText;
      }
    }
    return undefined;
  }

  /**
   * Create a TreeItemDataTyped from saved state data
   */
  private createTreeItemFromSavedState(
    savedState: BrowserState,
  ): TreeItemDataTyped<BrowserItem> | null {
    try {
      const data = savedState.selectedItemData;
      const text = savedState.selectedItemText;
      const id = savedState.selectedItemId;

      if (!data || !text || !id) {
        console.warn('⚠️ Incomplete saved state data:', savedState);
        return null;
      }

      // Create a TreeItemDataTyped with the saved data
      return new TreeItemDataTyped<BrowserItem>(
        id,
        text,
        text, // Use text as tooltip
        data,
        null as unknown as SVGIcon, // SVG icon - not critical for restoration
        false, // expandable - not critical for restoration
      );
    } catch (error: unknown) {
      console.error('💥 Error creating tree item from saved state:', error);
      return null;
    }
  }

  /**
   * Toolbar action: Open dialog to navigate to entity
   */
  protected async onGotoEntity(): Promise<void> {
    try {
      const messages = this.resolvedMessages();
      const entityIdentifier = await this.inputService.showInputDialog(
        messages.goToEntityTitle,
        messages.goToEntityPrompt,
        'ckTypeId@rtId',
        messages.go,
      );

      if (entityIdentifier) {
        await this.navigateToEntityDetails(entityIdentifier);
      }
    } catch (error: unknown) {
      console.error('Error in goto entity dialog:', error);
    }
  }

  /**
   * Toolbar action: Refresh tree data
   */
  protected async onRefresh(): Promise<void> {
    console.debug('Refresh action triggered');
    try {
      const nodes = await this.dataSource.fetchRootNodes();
      console.debug('Tree refreshed with', nodes.length, 'root nodes');
    } catch (error: unknown) {
      console.error('Error refreshing tree:', error);
    }
  }

  /**
   * Toolbar action: Delete selected tree node
   */
  protected async onDelete(): Promise<void> {
    console.debug('Delete tree node action triggered');

    if (!this.selectedItem) {
      console.warn(
        'No node selected; cannot perform delete operation on unknown node',
      );
      return;
    }

    if (!this.isSelectedItemAnRtEntity) {
      console.warn(
        'Selected item is not a runtime entity, cannot delete.',
        this.selectedItem,
      );
      return;
    }

    // Danger confirmation naming the entity (AB#5579): the entity and its children are erased.
    const selected = this.selectedItem;
    const runtimeEntity = selected.item as RtEntityDto;
    const m = this.resolvedMessages();
    const name = selected.text || runtimeEntity.rtWellKnownName || runtimeEntity.rtId;
    const confirmed = await this.confirmation.showDangerConfirm({
      title: (m.confirmDeleteEntityTitle ?? DEFAULT_RUNTIME_BROWSER_MESSAGES.confirmDeleteEntityTitle!).replace('{name}', name),
      targetName: name,
      consequence: m.confirmDeleteEntityConsequence ?? DEFAULT_RUNTIME_BROWSER_MESSAGES.confirmDeleteEntityConsequence!,
      confirmText: m.confirmDeleteEntityConfirmText ?? DEFAULT_RUNTIME_BROWSER_MESSAGES.confirmDeleteEntityConfirmText!,
    });
    if (!confirmed || this.selectedItem !== selected) {
      return;
    }

    try {
      this.isLoading = true;
      this.treeDetail.setEnabledState(false);

      const parentIdPair = await this.dataSource.getRuntimeEntityParentData(
        runtimeEntity.ckTypeId,
        runtimeEntity.rtId,
      );

      const deleteState = await this.dataSource.deleteRtEntityAndChildren(
        this.selectedItem,
      );
      if (!deleteState) {
        console.warn(
          'Runtime entity node deletion failed for selected object',
          this.selectedItem,
        );
        return;
      }

      if (parentIdPair) {
        await this.treeDetail.refreshRuntimeEntities([
          {
            ckTypeId: parentIdPair.ckTypeId,
            rtId: parentIdPair.rtId,
            isRoot: parentIdPair.ckTypeId === 'Basic/Tree',
          },
        ]);
      } else {
        // we do not have parent node, so selected node is top level item. So, we need to refresh root nodes
        await this.treeDetail.refreshTree();
      }

      this.selectedItem = null;
    } catch (error: unknown) {
      console.error('Error deleting tree node:', error);
    } finally {
      this.treeDetail.setEnabledState(true);
      this.isLoading = false;
    }
  }

  /**
   * Navigate to entity details route using the format "ckTypeId@rtId"
   * @param entityIdentifier - String in format "ckTypeId@rtId"
   * @example navigateToEntityDetails("Basic/TreeNode@507f1f77bcf86cd799439011")
   */
  private async navigateToEntityDetails(
    entityIdentifier: string,
  ): Promise<void> {
    // Parse the identifier
    const parts = entityIdentifier.split('@');
    if (parts.length !== 2) {
      console.error(
        'Invalid entity identifier format. Expected "ckTypeId@rtId"',
      );
      return;
    }

    const [ckTypeId, rtId] = parts;

    try {
      // Verify entity exists before navigating
      const result = await firstValueFrom(
        this.getRuntimeEntityByIdGQL.fetch({
          variables: {
            ckTypeId: ckTypeId,
            rtId: rtId,
            // Existence check only — no attributes (SECRET-safe).
            attributeNames: [],
          },
        }),
      );

      const entity = result.data?.runtime?.runtimeEntities?.items?.[0];
      if (!entity) {
        console.error(`Entity not found: ${entityIdentifier}`);
        return;
      }

      // Navigate to entity detail route using relative path (works across apps)
      if (!RtEntityIdHelper.isValidFormat(entityIdentifier)) {
        console.error(
          'Invalid entity identifier format. Expected "ckTypeId@rtId"',
        );
        return;
      }

      const encodedId = RtEntityIdHelper.encodeFromString(entityIdentifier);

      await this.router.navigate(['entity', encodedId], {
        relativeTo: this.route,
      });

      console.debug(`Navigating to entity details: ${entityIdentifier}`);
    } catch (error: unknown) {
      console.error(`Error navigating to entity ${entityIdentifier}:`, error);
    }
  }

  /**
   * Main action to initiate the creation of a new node
   */
  protected async onCreate(): Promise<void> {
    // Basic tree entry selected (tree, tree node or a type derived from them): a tree node child
    // of it; otherwise a root-level entity of any type derived from System/Entity (except the System models), so
    // data models that do not use the Basic tree can be created too.
    if (this.isPreparingCreate) {
      // A second click while the tree types of the first one load: the first click opens the create form.
      return;
    }
    this.isPreparingCreate = true; // disables Create while the tree types load
    try {
      const context = await prepareCreate(
        this.selectedItem,
        () => this.selectedItem,
        this.ckTypeSelectorService,
      );
      if (context) {
        this.detailsPanel?.enterCreateMode(
          context.parent,
          context.derivedFromRtCkTypeId,
          context.excludedCkModels,
          context.contextEntity ? { entity: context.contextEntity } : undefined,
        );
      }
    } finally {
      this.isPreparingCreate = false;
    }
  }

  /**
   * Opens Create in relation to the entity named by the {@link CREATE_RELATED_TO_QUERY_PARAM} query parameter (set by
   * the entity detail page's "Add related entity"): the type list offers the types that can be related to it, and
   * the required relations to it are preset. The parameter is removed from the URL afterwards, so a reload does not
   * open Create again. An unknown or malformed entity id opens nothing.
   */
  protected async openCreateRelatedFromRoute(): Promise<void> {
    const encoded = this.route.snapshot?.queryParamMap?.get(CREATE_RELATED_TO_QUERY_PARAM);
    if (!encoded) {
      return;
    }
    try {
      const { rtId, ckTypeId } = RtEntityIdHelper.decode(encoded);
      const result = await firstValueFrom(
        this.getRuntimeEntityByIdGQL.fetch({
          // Label only: the non-secret name attribute (SECRET-safe).
          variables: { ckTypeId, rtId, attributeNames: ['name'] },
        }),
      );
      const entity = result.data?.runtime?.runtimeEntities?.items?.[0];
      if (!entity?.rtId || !entity.ckTypeId) {
        console.warn(`Create related: entity not found: ${ckTypeId}@${rtId}`);
        return;
      }
      const entityRtId = String(entity.rtId);
      const entityCkTypeId = String(entity.ckTypeId);
      this.detailsPanel?.enterCreateMode(null, ANY_ENTITY_RT_CK_TYPE_ID, ROOT_LEVEL_EXCLUDED_CK_MODELS, {
        entity: {
          ckTypeId: entityCkTypeId,
          rtId: entityRtId,
          name: entityDisplayName({ ...entity, rtId: entityRtId, ckTypeId: entityCkTypeId }),
        },
        relatedTypesOnly: true,
      });
    } catch (error) {
      console.error('Create related: cannot open Create for', encoded, error);
    } finally {
      // Only the address bar: a router navigation here could supersede the navigation that is still activating this
      // page and replace the create form by a fresh browser without the parameter.
      const tree = this.router.parseUrl(this.router.url);
      delete tree.queryParams[CREATE_RELATED_TO_QUERY_PARAM];
      this.location.replaceState(this.router.serializeUrl(tree));
    }
  }

  protected async onEdit(): Promise<void> {
    // Anti-spam validation: prevent multiple clicks
    if (this.isEditing) {
      return;
    }

    try {
      this.isEditing = true;

      // Fetch available Construction Kit types from the API
      const result = await firstValueFrom(this.ckTypesGQL.fetch());
      const allTypes = (
        result.data?.constructionKit?.types?.items ?? []
      ).flatMap((type) => (type != null ? [type] : []));

      const rtEntityDto = this
        .selectedItem as TreeItemDataTyped<RtEntityDto> | null;
      const rtCkTypeId = allTypes.find(
        (type) => type.rtCkTypeId ===rtEntityDto?.item?.ckTypeId,
      )?.ckTypeId?.fullName;

      if (!rtCkTypeId) {
        this._showWarningNotification(
          this.resolvedMessages().missingRequiredIdentifiers,
        );
        return;
      }

      // Transition the details panel into Edit Mode
      this.detailsPanel?.enterEditMode(this.selectedItem, rtCkTypeId);
    } catch (err) {
      console.error('Failed to load types for editing:', err);
    } finally {
      this.isEditing = false;
    }
  }


  /**
   * Handles entitySaved from the details panel: refreshes the tree, then reloads the detail view
   * when the save was an update so the user sees fresh data.
   */
  protected async onEntitySaved(event: EntitySavedEvent | void): Promise<void> {
    const payload = event ?? undefined;
    const parentInfo =
      payload?.parentRtId != null
        ? { parentRtId: payload.parentRtId }
        : undefined;

    await this.refreshTreeAfterCreation(parentInfo);

    if (payload?.isUpdate === true) {
      this.detailsPanel?.reloadCurrentEntityDetails();
    }

    // A root-level entity that is no tree root (e.g. a building of a builder's model) does not show up in the
    // tree: open its detail view so the user sees what they created.
    const entityToOpen = await resolveEntityToOpenAfterCreate(
      payload?.createdEntity,
      this.ckTypeSelectorService,
    );
    if (entityToOpen) {
      await this.navigateToEntityDetails(entityToOpen);
    }
  }

  /**
   * Refresh tree data after entity creation.
   * IMPORTANT: We use refreshTree() instead of refreshRuntimeEntities() because
   * refreshRuntimeEntities() only manipulates expanded keys but doesn't force data
   * reload from the data source. This causes stale data to persist in Kendo TreeView
   */
  protected async refreshTreeAfterCreation(parentInfo?: {
    parentRtId?: string;
  }): Promise<void> {
    if (parentInfo?.parentRtId) {
      // Save expanded keys to restore after refresh
      const expandedKeys = this.treeDetail.getExpandedKeys();
      const keysToRestore = [...expandedKeys];

      // Refresh entire tree to clear cache and reload all data
      await this.treeDetail.refreshTree();

      // Wait for next microtask tick to allow Angular change detection and Kendo TreeView rendering.
      // This prevents race conditions without using arbitrary timeouts.
      await Promise.resolve();
      this.treeDetail.setExpandedKeys(keysToRestore);
    } else {
      // If parent info is not available (root-level creation or parent is not a runtime entity),
      // refresh entire tree to ensure new root-level entities are visible
      await this.treeDetail.refreshTree();
    }
  }
}
