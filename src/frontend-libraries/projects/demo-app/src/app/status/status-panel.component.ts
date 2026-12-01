import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Colour of the status chip: a warning (offline) or an error (no access). */
export type StatusPanelTone = 'warning' | 'error';

/**
 * A centred status panel for the states where the app cannot show data: no access, connection
 * error. The markup pattern of the Refinery Studio's connection-error / access-denied screens;
 * every colour comes from the Deep Sea tokens. Actions (buttons) are projected.
 */
@Component({
  selector: 'app-status-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="status-screen">
      <section class="status-panel" [attr.role]="tone() === 'warning' ? 'alert' : null" [attr.aria-labelledby]="titleId()">
        <span class="status-chip" [class.status-warning]="tone() === 'warning'" [class.status-error]="tone() === 'error'">
          {{ chip() }}
        </span>
        <h1 class="status-title" [id]="titleId()">{{ heading() }}</h1>
        @if (message()) {
          <p class="status-message">{{ message() }}</p>
        }
        @if (hint()) {
          <p class="status-hint">{{ hint() }}</p>
        }
        <div class="status-actions">
          <ng-content />
        </div>
      </section>
    </div>
  `,
  styleUrl: './status-panel.component.scss',
})
export class StatusPanelComponent {
  readonly tone = input<StatusPanelTone>('error');
  readonly chip = input.required<string>();
  readonly heading = input.required<string>();
  readonly message = input<string | null>(null);
  readonly hint = input<string | null>(null);
  /** Id of the heading, unique per panel on the page. */
  readonly titleId = input('status-panel-title');
}
