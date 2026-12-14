import { Component, Input, OnInit, OnChanges, SimpleChanges, inject, signal, computed, ChangeDetectionStrategy, Signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { LazyMarkdownComponent } from '../../components/lazy-markdown/lazy-markdown.component';
import { MarkdownWidgetConfig } from '../../models/meshboard.models';
import { injectWidgetTextResolver, WidgetTextResolver } from '../../utils/meshboard-language';
import { MeshBoardStateService } from '../../services/meshboard-state.service';
import { MeshBoardVariableService } from '../../services/meshboard-variable.service';
import { DashboardWidget } from '../widget.interface';
import { WidgetNotConfiguredComponent } from '../../components/widget-not-configured/widget-not-configured.component';
import { injectMeshBoardTexts } from '../../texts/meshboard-texts';

/** Translation area of the markdown widget: keys `MM.OCTO_MESHBOARD.MARKDOWN_WIDGET.<member>`. */
export const MARKDOWN_WIDGET_I18N_AREA = 'MARKDOWN_WIDGET';
/** English defaults of the markdown widget texts (mirrored in i18n/en.json). */
export const DEFAULT_MARKDOWN_WIDGET_MESSAGES = {
  notConfigured: 'No markdown content configured.',
};

@Component({
  selector: 'mm-markdown-widget',
  standalone: true,
  imports: [CommonModule, LazyMarkdownComponent, WidgetNotConfiguredComponent],
  templateUrl: './markdown-widget.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './markdown-widget.component.scss'
})
export class MarkdownWidgetComponent implements DashboardWidget<MarkdownWidgetConfig, string>, OnInit, OnChanges {
  protected readonly texts: Signal<typeof DEFAULT_MARKDOWN_WIDGET_MESSAGES>;
  private readonly stateService = inject(MeshBoardStateService);
  private readonly variableService = inject(MeshBoardVariableService);

  @Input() config!: MarkdownWidgetConfig;

  // Widget state signals
  private readonly _isLoading = signal(false);
  private readonly _data = signal<string | null>(null);
  private readonly _error = signal<string | null>(null);
  private readonly _configVersion = signal(0);

  readonly isLoading = this._isLoading.asReadonly();
  readonly data = this._data.asReadonly();
  readonly error = this._error.asReadonly();

  /**
   * Check if widget has content configured.
   * This is a method (not computed) to ensure it re-evaluates when config changes via @Input.
   */
  isNotConfigured(): boolean {
    return this.localizedContent().trim() === '';
  }

  private readonly widgetText: WidgetTextResolver;

  constructor() {
    this.texts = injectMeshBoardTexts(MARKDOWN_WIDGET_I18N_AREA, DEFAULT_MARKDOWN_WIDGET_MESSAGES);
    this.widgetText = injectWidgetTextResolver();
  }

  /** The markdown in the host language (`contents`, else `content`). */
  private localizedContent(): string {
    return this.widgetText(`widget "${this.config?.title}" (${this.config?.id})`, 'contents', this.config?.content ?? '', this.config?.contents);
  }

  /**
   * Resolved markdown content with variables interpolated.
   */
  readonly resolvedContent = computed(() => {
    this._configVersion();
    const content = this.localizedContent();
    if (!content || !this.config?.resolveVariables) {
      return content;
    }
    const variables = this.stateService.getVariables();
    return this.variableService.resolveVariables(content, variables);
  });

  /**
   * Style object for custom padding and alignment.
   */
  readonly containerStyle = computed(() => ({
    padding: this.config?.padding ?? '16px',
    textAlign: this.config?.textAlign ?? 'left'
  }));

  ngOnInit(): void {
    this._data.set(this.config?.content ?? '');
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['config'] && !changes['config'].firstChange) {
      this._configVersion.update(version => version + 1);
      this._data.set(this.config?.content ?? '');
    }
  }

  refresh(): void {
    // Markdown is static content, just re-resolve variables
    this._data.set(this.config?.content ?? '');
  }
}
