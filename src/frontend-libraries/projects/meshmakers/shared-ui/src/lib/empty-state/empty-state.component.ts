import { ChangeDetectionStrategy, Component, booleanAttribute, computed, input, output } from '@angular/core';
import { ButtonComponent } from '@progress/kendo-angular-buttons';
import { SVGIconComponent } from '@progress/kendo-angular-icons';
import { arrowRotateCwIcon, exclamationCircleIcon } from '@progress/kendo-svg-icons';
import { OctoBotAnimation, OctoBotComponent, OctoBotSize } from '../octobot/octobot.component';

/**
 * - `empty`: a list or page has no records yet → OctoBot `idle`.
 * - `no-results`: a search or filter matches nothing → OctoBot `look`.
 * - `error`: loading failed → no figure (errors stay sober) but a small error icon, `role="alert"`,
 *   optional "Try again".
 */
export type EmptyStateVariant = 'empty' | 'no-results' | 'error';

/** Default English "Try again" label of {@link EmptyStateComponent}. */
export const DEFAULT_EMPTY_STATE_RETRY_LABEL = 'Try again';

/**
 * Name of the CSS size container the compact layout of the `error` variant listens to (AB#8806). A host
 * that can get small (a list view, a MeshBoard tile) declares `container: mm-state / inline-size` on an
 * element around `mm-empty-state`; below 280px width the error shows icon and title in one row, hides
 * the text, keeps the detail (the server reason) as a smaller line below and offers "Try again" as a flat
 * icon button. Without such a container nothing changes.
 */
export const EMPTY_STATE_CONTAINER_NAME = 'mm-state';

/**
 * `mm-empty-state` — the shared empty / no-results / error block of a page or list (AB#3444).
 *
 * One per page or list, never per row. The `empty` and `no-results` variants show one OctoBot
 * (`idle` / `look`, decorative) above the title; the `error` variant shows no figure but a small
 * `exclamationCircleIcon` above the title, so the state does not rely on colour alone (AB#8806), and
 * announces itself as an alert. Project extra actions (e.g. "New data flow") as content.
 *
 * @example
 * ```html
 * <mm-empty-state heading="No data flows yet" text="Create your first data flow to start processing data." />
 * <mm-empty-state variant="error" heading="The blueprints could not be loaded." showRetry (retry)="load()" />
 * ```
 */
@Component({
  selector: 'mm-empty-state',
  imports: [OctoBotComponent, ButtonComponent, SVGIconComponent],
  template: `
    @if (figure(); as animation) {
      <mm-octobot class="mm-empty-state__figure" [animation]="animation" [size]="size()" loading="eager" />
    }
    @if (variant() === 'error') {
      <!-- Icon and title share one row in the compact layout (AB#8806). -->
      <div class="mm-empty-state__head">
        <kendo-svg-icon class="mm-empty-state__icon" [icon]="errorIcon" aria-hidden="true" />
        <p class="mm-empty-state__title" role="alert" [attr.title]="detail() || null">{{ heading() }}</p>
      </div>
    } @else {
      <p class="mm-empty-state__title" [attr.title]="detail() || null">{{ heading() }}</p>
    }
    @if (text()) {
      <p class="mm-empty-state__text">{{ text() }}</p>
    }
    @if (detail()) {
      <p class="mm-empty-state__detail">{{ detail() }}</p>
    }
    @if (variant() === 'error' && showRetry()) {
      <button kendoButton type="button" class="mm-empty-state__retry" (click)="retry.emit()">{{ retryLabel() }}</button>
      <button kendoButton type="button" fillMode="flat" class="mm-empty-state__retry-icon" [svgIcon]="retryIcon"
              [attr.aria-label]="retryLabel()" [attr.title]="retryLabel()" (click)="retry.emit()"></button>
    }
    <ng-content />
  `,
  styles: [`
    :host {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: var(--theme-space-2, 8px);
      padding: var(--theme-space-6, 24px) var(--theme-space-4, 16px);
      text-align: center;
      color: var(--theme-text-secondary);
    }
    .mm-empty-state__head {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: var(--theme-space-2, 8px);
    }
    .mm-empty-state__icon {
      width: 24px;
      height: 24px;
      color: var(--theme-status-error);
    }
    .mm-empty-state__title {
      margin: 0;
      color: var(--theme-text-primary);
      font-weight: 600;
    }
    :host([data-variant='error']) .mm-empty-state__title {
      color: var(--theme-status-error);
    }
    .mm-empty-state__text,
    .mm-empty-state__detail {
      margin: 0;
      max-width: 48ch;
    }
    .mm-empty-state__detail {
      overflow-wrap: anywhere;
    }
    .mm-empty-state__retry {
      margin-top: var(--theme-space-1, 4px);
    }
    .mm-empty-state__retry-icon {
      display: none;
    }
    @container mm-state (max-width: 280px) {
      :host([data-variant='error']) {
        flex-direction: row;
        flex-wrap: wrap;
        justify-content: center;
        padding: var(--theme-space-2, 8px);
      }
      :host([data-variant='error']) .mm-empty-state__head {
        flex-direction: row;
        text-align: start;
      }
      /* The server reason stays readable for keyboard and touch users: its own line below the row. */
      :host([data-variant='error']) .mm-empty-state__detail {
        order: 1;
        flex-basis: 100%;
        font-size: 0.85em;
      }
      :host([data-variant='error']) .mm-empty-state__text,
      :host([data-variant='error']) .mm-empty-state__retry {
        display: none;
      }
      :host([data-variant='error']) .mm-empty-state__retry-icon {
        display: inline-flex;
      }
    }
  `],
  host: {
    'class': 'mm-empty-state',
    '[attr.data-variant]': 'variant()'
  },
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class EmptyStateComponent {
  readonly variant = input<EmptyStateVariant>('empty');
  readonly heading = input.required<string>();
  readonly text = input<string | null | undefined>(null);
  /**
   * One extra line below the text, e.g. the server's reason of a failed load (AB#8806): error code and
   * message, never a stack trace. Hidden in the compact layout, where the title shows it as tooltip.
   */
  readonly detail = input<string | null | undefined>(null);
  /** OctoBot size of the `empty` / `no-results` variants. Default `md`. */
  readonly size = input<OctoBotSize>('md');
  /** Shows the "Try again" button (error variant only). */
  readonly showRetry = input(false, { transform: booleanAttribute });
  readonly retryLabel = input<string>(DEFAULT_EMPTY_STATE_RETRY_LABEL);
  /** Emitted by the "Try again" button. */
  readonly retry = output<void>();

  protected readonly errorIcon = exclamationCircleIcon;
  protected readonly retryIcon = arrowRotateCwIcon;

  protected readonly figure = computed<OctoBotAnimation | null>(() => {
    switch (this.variant()) {
      case 'empty': return 'idle';
      case 'no-results': return 'look';
      default: return null;
    }
  });
}
