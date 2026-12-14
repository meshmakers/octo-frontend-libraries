import { Component, ChangeDetectionStrategy, Signal, input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { injectMeshBoardTexts } from '../../texts/meshboard-texts';

/** Translation area of the "widget not configured" message: keys `MM.OCTO_MESHBOARD.WIDGET_NOT_CONFIGURED.<member>`. */
export const WIDGET_NOT_CONFIGURED_I18N_AREA = 'WIDGET_NOT_CONFIGURED';
/** English defaults of the "widget not configured" texts (mirrored in i18n/en.json). */
export const DEFAULT_WIDGET_NOT_CONFIGURED_MESSAGES = {
  notConfigured: 'Widget not configured',
};

/**
 * Shared component to display a consistent "widget not configured" message.
 * Used by all widget types when they are not properly configured.
 */
@Component({
  selector: 'mm-widget-not-configured',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="widget-not-configured">
      <span class="warning-icon">!</span>
      <span class="message">{{ message() || texts().notConfigured }}</span>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .widget-not-configured {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      height: 100%;
      gap: 8px;
      color: var(--kendo-color-error, #dc3545);
    }

    .warning-icon {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 32px;
      height: 32px;
      border-radius: 50%;
      background: rgba(220, 53, 69, 0.1);
      font-weight: bold;
      font-size: 1.25rem;
    }

    .message {
      font-size: 0.875rem;
      text-align: center;
    }
  `]
})
export class WidgetNotConfiguredComponent {
  /** Optional message instead of the default "Widget not configured" (already translated by the caller). */
  readonly message = input<string | null | undefined>(undefined);

  protected readonly texts: Signal<typeof DEFAULT_WIDGET_NOT_CONFIGURED_MESSAGES>;

  constructor() {
    this.texts = injectMeshBoardTexts(WIDGET_NOT_CONFIGURED_I18N_AREA, DEFAULT_WIDGET_NOT_CONFIGURED_MESSAGES);
  }
}
