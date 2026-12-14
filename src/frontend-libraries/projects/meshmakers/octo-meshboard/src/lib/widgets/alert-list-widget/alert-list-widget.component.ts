import { Component, Input, OnInit, OnChanges, SimpleChanges, inject, signal, ChangeDetectionStrategy, Signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AlertListWidgetConfig } from '../../models/meshboard.models';
import { DashboardWidget, WidgetErrorState, widgetErrorText } from '../widget.interface';
import { WidgetNotConfiguredComponent } from '../../components/widget-not-configured/widget-not-configured.component';
import { WidgetLoadingComponent } from '../../components/widget-loading/widget-loading.component';
import { GetEntitiesByCkTypeDtoGQL } from '../../graphQL/getEntitiesByCkType';
import { SVGIconModule } from '@progress/kendo-angular-icons';
import { firstValueFrom } from 'rxjs';
import { AlertItem, getAlertSeverityColor, getAlertSeverityIcon, getAlertSeverityOrder, DEFAULT_ALERT_CK_TYPE } from '../alert-shared/alert-severity.utils';
import { FieldFilterOperatorsDto, SortOrdersDto } from '@meshmakers/octo-services';
import { MeshBoardStateService } from '../../services/meshboard-state.service';
import { formatInstant } from '../../utils/meshboard-datetime';
import { injectMeshBoardTexts } from '../../texts/meshboard-texts';

/** Translation area of the alert list widget: keys `MM.OCTO_MESHBOARD.ALERT_LIST_WIDGET.<member>`. */
export const ALERT_LIST_WIDGET_I18N_AREA = 'ALERT_LIST_WIDGET';
/** English defaults of the alert list widget texts (mirrored in i18n/en.json). */
export const DEFAULT_ALERT_LIST_WIDGET_MESSAGES = {
  loadFailed: 'Failed to load alerts',
  noAlerts: 'No active alerts',
};

@Component({
  selector: 'mm-alert-list-widget',
  standalone: true,
  imports: [CommonModule, SVGIconModule, WidgetNotConfiguredComponent, WidgetLoadingComponent],
  template: `
    <div class="alert-list-widget">
      @if (isNotConfigured()) {
        <mm-widget-not-configured></mm-widget-not-configured>
      } @else if (error()) {
        <div class="error-message">{{ error() }}</div>
      } @else {
        <div class="alert-list">
          @for (item of items(); track item.rtId) {
            <div class="alert-item" [style.--alert-color]="getColor(item.level)">
              <kendo-svg-icon [icon]="getIcon(item.level)" class="alert-icon"></kendo-svg-icon>
              <span class="alert-badge" [style.background-color]="getColor(item.level)">
                {{ item.level }}
              </span>
              <span class="alert-message">{{ item.message }}</span>
              @if (config.showTimestamp !== false && item.timestamp) {
                <span class="alert-time">{{ formatTime(item.timestamp) }}</span>
              }
            </div>
          }
          @if (!isLoading() && items().length === 0) {
            <div class="empty-message">{{ texts().noAlerts }}</div>
          }
        </div>
      }
      @if (isLoading()) {
        <mm-widget-loading />
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host {
      display: block;
      width: 100%;
      height: 100%;
    }

    .alert-list-widget {
      position: relative;
      height: 100%;
      display: flex;
      flex-direction: column;
      overflow-y: auto;
      padding: 8px 0;
    }

    .alert-list {
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding: 0 12px;
    }

    .alert-item {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 8px 12px;
      border-radius: 6px;
      border-left: 3px solid var(--alert-color, #6b7280);
      background: var(--mm-alert-list-item-bg, var(--theme-bg-hover));
    }

    .alert-icon {
      flex-shrink: 0;
      color: var(--alert-color, #6b7280);
    }

    .alert-badge {
      font-size: 0.6rem;
      font-weight: 700;
      padding: 2px 6px;
      border-radius: 3px;
      color: #fff;
      white-space: nowrap;
      flex-shrink: 0;
    }

    .alert-message {
      flex: 1;
      font-size: 0.8rem;
      color: var(--kendo-color-on-app-surface, inherit);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .alert-time {
      font-size: 0.7rem;
      opacity: 0.5;
      white-space: nowrap;
      flex-shrink: 0;
    }

    .empty-message {
      text-align: center;
      padding: 16px;
      color: var(--kendo-color-subtle, #6c757d);
      font-style: italic;
    }

    .error-message {
      text-align: center;
      padding: 16px;
      color: var(--kendo-color-error, #dc3545);
    }
  `]
})
export class AlertListWidgetComponent implements DashboardWidget<AlertListWidgetConfig, AlertItem[]>, OnInit, OnChanges {
  protected readonly texts: Signal<typeof DEFAULT_ALERT_LIST_WIDGET_MESSAGES>;
  private readonly getEntitiesByCkTypeGQL = inject(GetEntitiesByCkTypeDtoGQL);
  private readonly stateService = inject(MeshBoardStateService);

  @Input() config!: AlertListWidgetConfig;

  private readonly _isLoading = signal(false);
  private readonly _error = signal<WidgetErrorState<Extract<keyof typeof DEFAULT_ALERT_LIST_WIDGET_MESSAGES, string>>>(null);
  private readonly _items = signal<AlertItem[]>([]);

  readonly isLoading = this._isLoading.asReadonly();
  readonly error = computed(() => widgetErrorText(this._error(), this.texts()));
  readonly data = this._items.asReadonly();
  readonly items = this._items.asReadonly();

  constructor() {
    this.texts = injectMeshBoardTexts(ALERT_LIST_WIDGET_I18N_AREA, DEFAULT_ALERT_LIST_WIDGET_MESSAGES);
  }

  isNotConfigured(): boolean {
    return false;
  }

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

  protected getColor(level: string): string {
    return getAlertSeverityColor(level);
  }

  protected getIcon(level: string) {
    return getAlertSeverityIcon(level);
  }

  protected formatTime(timestamp: string): string {
    return formatInstant(timestamp, this.stateService.timeZoneMode(), {
      day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'
    }) ?? '';
  }

  private async loadData(): Promise<void> {
    this._isLoading.set(true);
    this._error.set(null);

    try {
      const ckTypeId = this.config?.ckTypeId || DEFAULT_ALERT_CK_TYPE;

      const result = await firstValueFrom(
        this.getEntitiesByCkTypeGQL.fetch({
          variables: {
            ckTypeId,
            // The alert fields this widget reads (SECRET-safe explicit list, AB#5542).
            attributeNames: ['message', 'level', 'state', 'source'],
            first: this.config?.maxAlerts ?? 50,
            fieldFilters: [
              { attributePath: 'state', operator: FieldFilterOperatorsDto.EqualsDto, comparisonValue: '0' }
            ],
            sort: [
              { attributePath: 'level', sortOrder: SortOrdersDto.DescendingDto }
            ]
          }
        })
      );

      const entities = result.data?.runtime?.runtimeEntities?.items ?? [];
      const items: AlertItem[] = [];

      for (const entity of entities) {
        if (!entity) continue;
        const attrs = (entity.attributes?.items ?? [])
          .filter((a): a is NonNullable<typeof a> => a != null && a.attributeName != null);

        items.push({
          rtId: entity.rtId ?? '',
          message: this.getAttr(attrs, 'message') ?? '',
          level: this.getAttr(attrs, 'level') ?? 'INFORMATION',
          state: this.getAttr(attrs, 'state') ?? '',
          source: this.getAttr(attrs, 'source') ?? '',
          timestamp: entity.rtCreationDateTime ?? undefined
        });
      }

      if (this.config?.sortBySeverity !== false) {
        items.sort((a, b) => getAlertSeverityOrder(b.level) - getAlertSeverityOrder(a.level));
      }

      this._items.set(items);
    } catch (err) {
      this._error.set(err instanceof Error ? err.message : { text: 'loadFailed' });
    } finally {
      this._isLoading.set(false);
    }
  }

  private getAttr(attrs: { attributeName?: string | null; value?: unknown }[], name: string): string | null {
    const attr = attrs.find(a => a.attributeName === name);
    return attr?.value != null ? String(attr.value) : null;
  }
}
