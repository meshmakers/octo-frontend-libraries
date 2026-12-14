import { ChangeDetectionStrategy, Component, input, output, Signal } from '@angular/core';
import { ButtonModule } from '@progress/kendo-angular-buttons';
import { SVGIconModule } from '@progress/kendo-angular-icons';
import { plusIcon } from '@progress/kendo-svg-icons';
import { injectMeshBoardTexts } from '../../texts/meshboard-texts';

/** Translation area of the empty MeshBoard: keys `MM.OCTO_MESHBOARD.MESHBOARD_EMPTY_STATE.<member>`. */
export const MESHBOARD_EMPTY_STATE_I18N_AREA = 'MESHBOARD_EMPTY_STATE';
/** English defaults of the empty MeshBoard texts (mirrored in i18n/en.json). */
export const DEFAULT_MESHBOARD_EMPTY_STATE_MESSAGES = {
  title: 'No Widgets',
  readonlyText: 'This MeshBoard has no widgets yet.',
  editableText: 'Get started by adding widgets to your MeshBoard.',
  addFirstWidget: 'Add Your First Widget',
};

/**
 * Empty state of a MeshBoard without widgets. Editable boards offer
 * "Add Your First Widget"; read-only boards (`meshBoardReadonly`, e.g. a host's
 * end-user view) only say that the board is empty — offering an action the
 * viewer cannot perform would be dead UI.
 */
@Component({
  selector: 'mm-meshboard-empty-state',
  standalone: true,
  imports: [ButtonModule, SVGIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="empty-state">
      <div class="empty-state-content">
        @if (readonly()) {
          <h3>{{ texts().title }}</h3>
          <p>{{ texts().readonlyText }}</p>
        } @else {
          <kendo-svg-icon [icon]="plusIcon" size="xlarge"></kendo-svg-icon>
          <h3>{{ texts().title }}</h3>
          <p>{{ texts().editableText }}</p>
          <button kendoButton type="button" [svgIcon]="plusIcon" (click)="addWidget.emit()" themeColor="primary">
            {{ texts().addFirstWidget }}
          </button>
        }
      </div>
    </div>
  `,
  styles: [`
    :host { display: block; height: 100%; }
    .empty-state {
      display: flex;
      align-items: flex-start;
      justify-content: center;
      height: calc(100% - 80px);
      width: 100%;
      padding-top: 4rem;
    }
    .empty-state-content { text-align: center; padding: 2rem; }
    kendo-svg-icon { color: var(--kendo-color-subtle, #9e9e9e); margin-bottom: 1rem; }
    h3 { margin: 1rem 0 0.5rem; color: var(--kendo-color-on-app-surface, #424242); font-size: 1.25rem; font-weight: 500; }
    p { margin: 0 0 1.5rem; color: var(--kendo-color-subtle, #757575); }
  `]
})
export class MeshBoardEmptyStateComponent {
  /** Read-only boards show no add action. */
  readonly readonly = input(false);
  /** "Add Your First Widget" was clicked (editable boards only). */
  readonly addWidget = output<void>();

  protected readonly plusIcon = plusIcon;
  protected readonly texts: Signal<typeof DEFAULT_MESHBOARD_EMPTY_STATE_MESSAGES>;

  constructor() {
    this.texts = injectMeshBoardTexts(MESHBOARD_EMPTY_STATE_I18N_AREA, DEFAULT_MESHBOARD_EMPTY_STATE_MESSAGES);
  }
}
