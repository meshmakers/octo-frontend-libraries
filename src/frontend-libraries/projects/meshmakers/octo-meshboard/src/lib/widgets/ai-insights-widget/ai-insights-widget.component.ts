import { Component, Input, OnInit, OnChanges, OnDestroy, SimpleChanges, inject, signal, ChangeDetectionStrategy, Signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AiInsightsWidgetConfig } from '../../models/meshboard.models';
import { DashboardWidget, WidgetErrorState, widgetErrorText } from '../widget.interface';
import { WidgetNotConfiguredComponent } from '../../components/widget-not-configured/widget-not-configured.component';
import { WidgetLoadingComponent } from '../../components/widget-loading/widget-loading.component';
import { MeshBoardStateService } from '../../services/meshboard-state.service';
import { SVGIconModule } from '@progress/kendo-angular-icons';
import { infoCircleIcon, exclamationCircleIcon, checkCircleIcon, xCircleIcon } from '@progress/kendo-svg-icons';
import {
  AI_INSIGHTS_I18N_AREA,
  AiInsight,
  AiInsightContext,
  AiInsightsApiError,
  AiInsightsService,
  DEFAULT_AI_INSIGHTS_MESSAGES
} from './ai-insights.service';
import { injectMeshBoardTexts } from '../../texts/meshboard-texts';
import { formatMeshBoardMessage } from '../../utils/meshboard-messages';

/** Translation area of the AI insights widget: keys `MM.OCTO_MESHBOARD.AI_INSIGHTS_WIDGET.<member>`. */
export const AI_INSIGHTS_WIDGET_I18N_AREA = 'AI_INSIGHTS_WIDGET';
/** English defaults of the AI insights widget texts (mirrored in i18n/en.json). */
export const DEFAULT_AI_INSIGHTS_WIDGET_MESSAGES = {
  loadFailed: 'Failed to generate insights',
  apiError: 'Claude API error: {status}',
};

type AiInsightsWidgetTextKey = Extract<keyof typeof DEFAULT_AI_INSIGHTS_WIDGET_MESSAGES, string>;
/** A load error: a text member (with values) or a message shown as sent. */
type AiInsightsError = WidgetErrorState<AiInsightsWidgetTextKey> | { text: AiInsightsWidgetTextKey; values: Record<string, string> };

@Component({
  selector: 'mm-ai-insights-widget',
  standalone: true,
  imports: [CommonModule, SVGIconModule, WidgetNotConfiguredComponent, WidgetLoadingComponent],
  template: `
    <div class="ai-insights-widget">
      @if (isLoading() && !insights()) {
        <mm-widget-loading />
      } @else if (error()) {
        <div class="error-state">{{ error() }}</div>
      } @else if (insights(); as items) {
        <div class="insights-list">
          @for (insight of items; track insight.title) {
            <div class="insight-card" [class]="'severity-' + insight.severity">
              <div class="insight-icon">
                <kendo-svg-icon [icon]="getIcon(insight.severity)" size="medium"></kendo-svg-icon>
              </div>
              <div class="insight-content">
                <div class="insight-title">{{ insightText(insight.title, insight.titleKey) }}</div>
                <div class="insight-description">{{ insightText(insight.description, insight.descriptionKey) }}</div>
              </div>
            </div>
          }
        </div>
        @if (isLoading()) {
          <mm-widget-loading />
        }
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

    .ai-insights-widget {
      position: relative;
      height: 100%;
      overflow-y: auto;
      padding: 8px 12px;
    }

    .insights-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .insight-card {
      display: flex;
      gap: 10px;
      padding: 10px 12px;
      border-radius: 6px;
      border-left: 3px solid var(--mm-ai-border-color, #6b7280);
      background: var(--mm-ai-card-bg, rgba(255, 255, 255, 0.03));
    }

    .insight-icon {
      flex-shrink: 0;
      padding-top: 2px;
      color: var(--mm-ai-border-color, #6b7280);
    }

    .insight-content {
      flex: 1;
      min-width: 0;
    }

    .insight-title {
      font-size: 0.85rem;
      font-weight: 600;
      margin-bottom: 4px;
      color: var(--kendo-color-on-app-surface, inherit);
    }

    .insight-description {
      font-size: 0.8rem;
      line-height: 1.4;
      opacity: 0.8;
    }

    .severity-info {
      --mm-ai-border-color: var(--mm-ai-info, #3b82f6);
    }

    .severity-warning {
      --mm-ai-border-color: var(--mm-ai-warning, #f59e0b);
    }

    .severity-success {
      --mm-ai-border-color: var(--mm-ai-success, #10b981);
    }

    .severity-critical {
      --mm-ai-border-color: var(--mm-ai-critical, #ef4444);
    }

    .error-state {
      text-align: center;
      padding: 16px;
      color: var(--kendo-color-error, #dc3545);
    }
  `]
})
export class AiInsightsWidgetComponent implements DashboardWidget<AiInsightsWidgetConfig, AiInsight[]>, OnInit, OnChanges, OnDestroy {
  private readonly aiService = inject(AiInsightsService);
  private readonly stateService = inject(MeshBoardStateService);
  private refreshTimer: ReturnType<typeof setInterval> | null = null;

  protected readonly infoIcon = infoCircleIcon;
  protected readonly warningIcon = exclamationCircleIcon;
  protected readonly successIcon = checkCircleIcon;
  protected readonly criticalIcon = xCircleIcon;

  @Input() config!: AiInsightsWidgetConfig;

  protected readonly texts: Signal<typeof DEFAULT_AI_INSIGHTS_WIDGET_MESSAGES>;
  protected readonly insightTexts: Signal<typeof DEFAULT_AI_INSIGHTS_MESSAGES>;

  constructor() {
    this.texts = injectMeshBoardTexts(AI_INSIGHTS_WIDGET_I18N_AREA, DEFAULT_AI_INSIGHTS_WIDGET_MESSAGES);
    this.insightTexts = injectMeshBoardTexts(AI_INSIGHTS_I18N_AREA, DEFAULT_AI_INSIGHTS_MESSAGES);
  }

  private readonly _isLoading = signal(false);
  private readonly _error = signal<AiInsightsError>(null);
  private readonly _insights = signal<AiInsight[] | null>(null);

  readonly isLoading = this._isLoading.asReadonly();
  /** The load error in the current language (a server message as sent). */
  readonly error = computed(() => {
    const state = this._error();
    const text = widgetErrorText(state, this.texts());
    return text !== null && state !== null && typeof state === 'object' && 'values' in state
      ? formatMeshBoardMessage(text, state.values) : text;
  });
  readonly data = this._insights.asReadonly();
  readonly insights = this._insights.asReadonly();

  isNotConfigured(): boolean {
    return false;
  }

  ngOnInit(): void {
    this.loadInsights();
    this.startAutoRefresh();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['config'] && !changes['config'].firstChange) {
      this.stopAutoRefresh();
      this.loadInsights();
      this.startAutoRefresh();
    }
  }

  ngOnDestroy(): void {
    this.stopAutoRefresh();
  }

  refresh(): void {
    this.loadInsights();
  }

  /** A built-in insight text in the host language; texts from the AI are shown as sent. */
  protected insightText(text: string, key: AiInsight['titleKey']): string {
    return key ? this.insightTexts()[key] : text;
  }

  protected getIcon(severity: string) {
    switch (severity) {
      case 'warning': return this.warningIcon;
      case 'success': return this.successIcon;
      case 'critical': return this.criticalIcon;
      default: return this.infoIcon;
    }
  }

  private async loadInsights(): Promise<void> {
    this._isLoading.set(true);
    this._error.set(null);

    try {
      const widgets = this.stateService.widgets();
      const widgetSummaries = this.aiService.gatherWidgetContext(widgets);

      const context: AiInsightContext = {
        apiKey: this.config.apiKey,
        model: this.config.model,
        systemPrompt: this.config.systemPrompt,
        maxInsights: this.config.maxInsights ?? 4,
        domainContext: this.config.domainContext ?? 'energy management',
        widgetSummaries
      };

      const insights = await this.aiService.generateInsights(context);
      this._insights.set(insights);
    } catch (err) {
      if (err instanceof AiInsightsApiError) {
        this._error.set({ text: 'apiError', values: { status: String(err.status) } });
      } else {
        this._error.set(err instanceof Error ? err.message : { text: 'loadFailed' });
      }
    } finally {
      this._isLoading.set(false);
    }
  }

  private startAutoRefresh(): void {
    this.stopAutoRefresh();
    const interval = (this.config?.refreshInterval ?? 0) * 1000;
    if (interval > 0) {
      this.refreshTimer = setInterval(() => this.loadInsights(), interval);
    }
  }

  private stopAutoRefresh(): void {
    if (this.refreshTimer) {
      clearInterval(this.refreshTimer);
      this.refreshTimer = null;
    }
  }
}
