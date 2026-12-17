import { Component, Input, OnInit, OnChanges, SimpleChanges, inject, signal, computed, ChangeDetectionStrategy, Signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { EntityWithAssociationsWidgetConfig, RuntimeEntityData, EntityAssociation, EntityAttribute } from '../../models/meshboard.models';
import { DashboardDataService, TargetEntityWithAttributes } from '../../services/meshboard-data.service';
import { DashboardWidget, WidgetErrorState, widgetErrorText } from '../widget.interface';
import { WidgetNotConfiguredComponent } from '../../components/widget-not-configured/widget-not-configured.component';
import { WidgetLoadingComponent } from '../../components/widget-loading/widget-loading.component';
import { SVGIconModule } from '@progress/kendo-angular-icons';
import { arrowRightIcon, arrowLeftIcon, linkIcon, chevronDownIcon, chevronRightIcon } from '@progress/kendo-svg-icons';
import { catchError, of } from 'rxjs';
import { EntityDetailDialogComponent } from './entity-detail-dialog.component';
import { MeshBoardStateService } from '../../services/meshboard-state.service';
import { isIsoDateTime, formatBoardDate } from '../../utils/meshboard-datetime';
import { injectMeshBoardTexts, meshBoardCountText } from '../../texts/meshboard-texts';
import { injectMeshBoardFormatLocale } from '../../utils/meshboard-language';
import { WIDGET_NUMBER_LOCALE } from '../../utils/widget-data-utils';

/** Translation area of the entity associations widget: keys `MM.OCTO_MESHBOARD.ENTITY_ASSOCIATIONS_WIDGET.<member>`. */
export const ENTITY_ASSOCIATIONS_WIDGET_I18N_AREA = 'ENTITY_ASSOCIATIONS_WIDGET';
/** English defaults of the entity associations widget texts (mirrored in i18n/en.json). */
export const DEFAULT_ENTITY_ASSOCIATIONS_WIDGET_MESSAGES = {
  entity: 'Entity',
  yes: 'Yes',
  no: 'No',
  loadFailed: 'Failed to load data',
  loadingAttributes: 'Loading attributes...',
  relationshipsOne: '{count} relationship',
  relationshipsOther: '{count} relationships',
};

interface GroupedAssociation {
  roleId: string;
  roleName: string;
  targetType: string;
  direction: 'in' | 'out';
  count: number;
  associations: EntityAssociation[];
  isExpanded: boolean;
}

interface TargetEntity {
  rtId: string;
  ckTypeId: string;
  displayName: string;
  attributes?: EntityAttribute[];
}

@Component({
  selector: 'mm-entity-associations-widget',
  standalone: true,
  imports: [CommonModule, SVGIconModule, EntityDetailDialogComponent, WidgetNotConfiguredComponent, WidgetLoadingComponent],
  templateUrl: './entity-associations-widget.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './entity-associations-widget.component.scss'
})
export class EntityAssociationsWidgetComponent implements DashboardWidget<EntityWithAssociationsWidgetConfig, RuntimeEntityData>, OnInit, OnChanges {
  private readonly dataService = inject(DashboardDataService);
  private readonly stateService = inject(MeshBoardStateService);
  protected readonly texts: Signal<typeof DEFAULT_ENTITY_ASSOCIATIONS_WIDGET_MESSAGES>;
  private readonly formatLocale: Signal<string | null>;

  constructor() {
    this.texts = injectMeshBoardTexts(ENTITY_ASSOCIATIONS_WIDGET_I18N_AREA, DEFAULT_ENTITY_ASSOCIATIONS_WIDGET_MESSAGES);
    this.formatLocale = injectMeshBoardFormatLocale();
  }

  @Input() config!: EntityWithAssociationsWidgetConfig;

  protected readonly arrowRightIcon = arrowRightIcon;
  protected readonly arrowLeftIcon = arrowLeftIcon;
  protected readonly linkIcon = linkIcon;
  protected readonly chevronDownIcon = chevronDownIcon;
  protected readonly chevronRightIcon = chevronRightIcon;

  // Widget state signals
  private readonly _isLoading = signal(false);
  private readonly _data = signal<RuntimeEntityData | null>(null);
  private readonly _error = signal<WidgetErrorState<Extract<keyof typeof DEFAULT_ENTITY_ASSOCIATIONS_WIDGET_MESSAGES, string>>>(null);
  private readonly _expandedGroups = signal<Set<string>>(new Set());

  // Cache for target entity attributes per group (key = roleId_direction)
  private readonly _targetAttributesCache = signal<Map<string, TargetEntityWithAttributes[]>>(new Map());
  private readonly _loadingTargetGroups = signal<Set<string>>(new Set());

  // Detail dialog state
  protected showDetailDialog = false;
  protected detailEntityRtId = '';
  protected detailEntityCkTypeId = '';

  readonly isLoading = this._isLoading.asReadonly();
  readonly data = this._data.asReadonly();
  readonly error = computed(() => widgetErrorText(this._error(), this.texts()));

  /**
   * Check if widget is not configured (needs data source setup).
   * This is a method (not computed) to ensure it re-evaluates when config changes via @Input.
   */
  isNotConfigured(): boolean {
    const dataSource = this.config?.dataSource;
    if (!dataSource) return true;
    if (dataSource.type === 'runtimeEntity') {
      return !dataSource.rtId && !dataSource.ckTypeId;
    }
    if (dataSource.type === 'static') {
      return false; // Static data is always "configured"
    }
    return false;
  }

  readonly entityName = computed(() => {
    const data = this._data();
    if (!data?.ckTypeId) return this.texts().entity;
    const parts = data.ckTypeId.split('/');
    return parts[parts.length - 1];
  });

  readonly entityRtId = computed(() => {
    return this._data()?.rtId ?? '';
  });

  readonly entityCkTypeId = computed(() => {
    return this._data()?.ckTypeId ?? '';
  });

  readonly displayMode = computed(() => {
    return this.config?.displayMode ?? 'expandable';
  });

  /**
   * Filtered source entity attributes based on configured entityAttributePaths
   */
  readonly filteredEntityAttributes = computed(() => {
    const data = this._data();
    const paths = this.config?.entityAttributePaths;
    if (!data?.attributes || !paths?.length) return [];
    return data.attributes.filter(a => paths.includes(a.attributeName));
  });

  readonly groupedAssociations = computed(() => {
    const data = this._data();
    if (!data?.associations) return [];

    const showIncoming = this.config?.showIncoming ?? true;
    const showOutgoing = this.config?.showOutgoing ?? true;
    const roleFilter = this.config?.roleFilter ?? [];
    const sourceRtId = data.rtId;

    const grouped = new Map<string, GroupedAssociation>();

    for (const assoc of data.associations) {
      // Determine direction based on origin vs target
      const isOutgoing = assoc.originRtId === sourceRtId;
      const direction: 'in' | 'out' = isOutgoing ? 'out' : 'in';

      // Apply direction filter
      if (direction === 'in' && !showIncoming) continue;
      if (direction === 'out' && !showOutgoing) continue;

      // Apply role filter
      if (roleFilter.length > 0 && !roleFilter.includes(assoc.ckAssociationRoleId)) {
        continue;
      }

      const targetCkTypeId = isOutgoing ? assoc.targetCkTypeId : assoc.originCkTypeId;
      const key = `${direction}-${assoc.ckAssociationRoleId}-${targetCkTypeId}`;

      if (!grouped.has(key)) {
        const targetParts = targetCkTypeId.split('/');
        grouped.set(key, {
          roleId: assoc.ckAssociationRoleId,
          roleName: this.formatRoleName(assoc.ckAssociationRoleId),
          targetType: targetParts[targetParts.length - 1],
          direction,
          count: 0,
          associations: [],
          isExpanded: this._expandedGroups().has(key)
        });
      }

      const group = grouped.get(key)!;
      group.count++;
      group.associations.push(assoc);
    }

    let result = Array.from(grouped.values());

    // Sort: outgoing first, then by role name
    result.sort((a, b) => {
      if (a.direction !== b.direction) {
        return a.direction === 'out' ? -1 : 1;
      }
      return a.roleName.localeCompare(b.roleName);
    });

    if (this.config?.maxAssociations) {
      result = result.slice(0, this.config.maxAssociations);
    }

    return result;
  });

  readonly totalAssociations = computed(() => {
    return this.groupedAssociations().reduce((sum, g) => sum + g.count, 0);
  });

  ngOnInit(): void {
    this.loadData();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['config'] && !changes['config'].firstChange) {
      this.loadData();
    }
  }

  refresh(): void {
    this.loadData();
  }

  protected toggleGroup(group: GroupedAssociation): void {
    if (this.displayMode() !== 'expandable') return;

    const key = `${group.direction}-${group.roleId}-${group.targetType}`;
    const expanded = new Set(this._expandedGroups());

    if (expanded.has(key)) {
      expanded.delete(key);
    } else {
      expanded.add(key);
      // Load the targets (display names, plus attributes when configured) on expand
      this.loadTargetAttributes(group);
    }

    this._expandedGroups.set(expanded);

    // Update the group's expanded state
    group.isExpanded = expanded.has(key);
  }

  protected isGroupExpanded(group: GroupedAssociation): boolean {
    const key = `${group.direction}-${group.roleId}-${group.targetType}`;
    return this._expandedGroups().has(key);
  }

  protected getTargetEntities(group: GroupedAssociation): TargetEntity[] {
    const cacheKey = this.getGroupCacheKey(group);
    const cached = this._targetAttributesCache().get(cacheKey);

    if (cached) {
      // Return enriched targets from cache
      return cached.map(t => ({
        rtId: t.rtId,
        ckTypeId: t.ckTypeId,
        displayName: t.rtDisplayName || t.rtWellKnownName || t.rtId,
        attributes: t.attributes
      }));
    }

    // Fall back to basic association data
    const sourceRtId = this._data()?.rtId;
    return group.associations.map(assoc => {
      const isOutgoing = assoc.originRtId === sourceRtId;
      const rtId = isOutgoing ? assoc.targetRtId : assoc.originRtId;
      const ckTypeId = isOutgoing ? assoc.targetCkTypeId : assoc.originCkTypeId;
      return {
        rtId,
        ckTypeId,
        displayName: rtId
      };
    });
  }

  protected isLoadingTargets(group: GroupedAssociation): boolean {
    return this._loadingTargetGroups().has(this.getGroupCacheKey(group));
  }

  protected formatAttributeName(name: string): string {
    // camelCase/PascalCase → "Title Case"
    return name
      .replace(/([A-Z])/g, ' $1')
      .replace(/^./, str => str.toUpperCase())
      .trim();
  }

  protected formatValue(value: unknown): string {
    if (value === null || value === undefined) return '–';
    if (typeof value === 'boolean') return value ? this.texts().yes : this.texts().no;
    if (typeof value === 'number') {
      return value.toLocaleString(this.formatLocale() ?? WIDGET_NUMBER_LOCALE, {
        minimumFractionDigits: value % 1 !== 0 ? 1 : 0,
        maximumFractionDigits: 2
      });
    }
    const mode = this.stateService.timeZoneMode();
    if (value instanceof Date) return formatBoardDate(value, mode, this.formatLocale()) ?? String(value);
    if (typeof value === 'string') {
      // Format ISO date-time strings on the board's timezone basis
      if (isIsoDateTime(value)) {
        return formatBoardDate(value, mode, this.formatLocale()) ?? value;
      }
      return value;
    }
    return String(value);
  }

  private getGroupCacheKey(group: GroupedAssociation): string {
    return `${group.direction}-${group.roleId}-${group.targetType}`;
  }

  private loadTargetAttributes(group: GroupedAssociation): void {
    // Always fetch on expand, also without configured target attributes: the
    // same query carries each target's rtDisplayName, and the fallback list
    // built from the bare association rows can only show rtIds.
    const targetAttributePaths = this.config?.targetAttributePaths ?? [];

    const cacheKey = this.getGroupCacheKey(group);

    // Skip if already cached or loading
    if (this._targetAttributesCache().has(cacheKey) || this._loadingTargetGroups().has(cacheKey)) return;

    const data = this._data();
    if (!data) return;

    // Mark as loading
    const loading = new Set(this._loadingTargetGroups());
    loading.add(cacheKey);
    this._loadingTargetGroups.set(loading);

    // Determine target CK type from the group's associations
    const sourceRtId = data.rtId;
    const firstAssoc = group.associations[0];
    const isOutgoing = firstAssoc.originRtId === sourceRtId;
    const targetCkTypeId = isOutgoing ? firstAssoc.targetCkTypeId : firstAssoc.originCkTypeId;

    this.dataService.fetchAssociationTargets(
      data.rtId,
      data.ckTypeId,
      targetCkTypeId,
      group.roleId,
      group.direction,
      targetAttributePaths,
      group.count
    ).pipe(
      catchError(err => {
        console.error('Error loading target attributes:', err);
        return of([]);
      })
    ).subscribe(targets => {
      // Update cache
      const cache = new Map(this._targetAttributesCache());
      cache.set(cacheKey, targets);
      this._targetAttributesCache.set(cache);

      // Remove from loading
      const loadingState = new Set(this._loadingTargetGroups());
      loadingState.delete(cacheKey);
      this._loadingTargetGroups.set(loadingState);
    });
  }

  protected onTargetClick(target: TargetEntity): void {
    this.detailEntityRtId = target.rtId;
    this.detailEntityCkTypeId = target.ckTypeId;
    this.showDetailDialog = true;
  }

  protected onDetailDialogClosed(): void {
    this.showDetailDialog = false;
    this.detailEntityRtId = '';
    this.detailEntityCkTypeId = '';
  }

  private loadData(): void {
    // Skip loading if widget is not configured - isNotConfigured() handles the display
    if (this.isNotConfigured()) {
      return;
    }

    const dataSource = this.config.dataSource;

    if (dataSource.type === 'static') {
      const staticData = dataSource.data as RuntimeEntityData;
      this._data.set(staticData);
      this._error.set(null);
      return;
    }

    // Note: isNotConfigured() check ensures rtId and ckTypeId are set
    if (dataSource.type === 'runtimeEntity') {
      this._isLoading.set(true);
      this._error.set(null);
      this._targetAttributesCache.set(new Map());
      this._loadingTargetGroups.set(new Set());

      this.dataService.fetchEntityWithAssociations(dataSource.rtId!, dataSource.ckTypeId!)
        .pipe(
          catchError(err => {
            console.error('Error loading associations data:', err);
            this._error.set({ text: 'loadFailed' });
            return of(null);
          })
        )
        .subscribe(entityData => {
          this._data.set(entityData);
          this._isLoading.set(false);

          // Re-load target attributes for any currently expanded groups
          if (entityData && this.config?.targetAttributePaths?.length) {
            for (const group of this.groupedAssociations()) {
              if (this.isGroupExpanded(group)) {
                this.loadTargetAttributes(group);
              }
            }
          }
        });
    }
  }

  private formatRoleName(roleId: string): string {
    // Extract the last part after the last '/'
    const parts = roleId.split('/');
    const name = parts[parts.length - 1];

    // Convert camelCase/PascalCase to space-separated
    return name
      .replace(/([A-Z])/g, ' $1')
      .replace(/^./, str => str.toUpperCase())
      .trim();
  }

  /** Footer text: the number of associations, counted in the host language. */
  protected relationshipsText(): string {
    return meshBoardCountText(this.texts(), 'relationships', this.totalAssociations());
  }
}
