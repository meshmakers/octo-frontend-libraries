import { ChangeDetectionStrategy, Component, Input, OnInit, Signal, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { WindowRef } from '@progress/kendo-angular-dialog';
import { ButtonsModule } from '@progress/kendo-angular-buttons';
import { InputsModule } from '@progress/kendo-angular-inputs';
import { LabelModule } from '@progress/kendo-angular-label';
import { WidgetConfigResult } from '../../services/widget-registry.service';
import { DEFAULT_RECENT_ITEMS_MAX, MAX_RECENT_ITEMS } from './recent-items-widget.component';
import { injectMeshBoardTexts } from '../../texts/meshboard-texts';
import { formatMeshBoardMessage } from '../../utils/meshboard-messages';

/** Translation area of the recent items config dialog: keys `MM.OCTO_MESHBOARD.RECENT_ITEMS_CONFIG.<member>`. */
export const RECENT_ITEMS_CONFIG_I18N_AREA = 'RECENT_ITEMS_CONFIG';
/** English defaults of the recent items config dialog (mirrored in i18n/en.json). */
export const DEFAULT_RECENT_ITEMS_CONFIG_MESSAGES = {
  intro: 'Each viewer sees the pages, entities and boards they opened themselves, most recent first — the same history as the command palette.',
  itemsShown: 'Items shown',
  itemsShownHint: 'Between 1 and {max}. Give the widget enough rows on the board to show them.',
  cancel: 'Cancel',
  save: 'Save',
};

/** Result of the "Recent items" config dialog. */
export interface RecentItemsConfigResult extends WidgetConfigResult {
  maxItems: number;
}

/**
 * Config dialog of the "Recent items" widget (AB#5558). The entries are personal (every viewer
 * sees their own history), so the board only stores how many rows are shown.
 */
@Component({
  selector: 'mm-recent-items-config-dialog',
  standalone: true,
  imports: [FormsModule, ButtonsModule, InputsModule, LabelModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="config-container">
      <div class="config-form">
        <p class="hint">{{ texts().intro }}</p>
        <div class="form-group">
          <!-- kendo-label [for] targets the numeric textbox's focusable input. -->
          <kendo-label [text]="texts().itemsShown" [for]="maxItemsBox"></kendo-label>
          <kendo-numerictextbox #maxItemsBox [(ngModel)]="maxItems" [min]="1" [max]="maxLimit" [format]="'n0'" [decimals]="0"></kendo-numerictextbox>
          <small class="hint">{{ itemsShownHint() }}</small>
        </div>
      </div>
      <div class="mm-dialog-actions">
        <button kendoButton fillMode="flat" (click)="onCancel()">{{ texts().cancel }}</button>
        <button kendoButton themeColor="primary" (click)="onSave()">{{ texts().save }}</button>
      </div>
    </div>
  `,
  styles: [`
    :host { display: block; height: 100%; }
    .config-container { display: flex; flex-direction: column; height: 100%; }
    .config-form { flex: 1; display: flex; flex-direction: column; gap: 16px; padding: 16px; overflow-y: auto; }
    .form-group { display: flex; flex-direction: column; gap: 6px; }
    .hint { display: block; opacity: 0.75; margin: 0; font-size: 0.85em; }
  `]
})
export class RecentItemsConfigDialogComponent implements OnInit {
  private readonly windowRef = inject(WindowRef);

  @Input() initialMaxItems?: number;

  readonly maxLimit = MAX_RECENT_ITEMS;
  maxItems = DEFAULT_RECENT_ITEMS_MAX;

  protected readonly texts: Signal<typeof DEFAULT_RECENT_ITEMS_CONFIG_MESSAGES>;

  constructor() {
    this.texts = injectMeshBoardTexts(RECENT_ITEMS_CONFIG_I18N_AREA, DEFAULT_RECENT_ITEMS_CONFIG_MESSAGES);
  }

  protected itemsShownHint(): string {
    return formatMeshBoardMessage(this.texts().itemsShownHint, { max: this.maxLimit });
  }

  ngOnInit(): void {
    this.maxItems = this.initialMaxItems ?? DEFAULT_RECENT_ITEMS_MAX;
  }

  onSave(): void {
    const value = Math.round(this.maxItems || DEFAULT_RECENT_ITEMS_MAX);
    const result: RecentItemsConfigResult = { ckTypeId: '', maxItems: Math.min(MAX_RECENT_ITEMS, Math.max(1, value)) };
    this.windowRef.close(result);
  }

  onCancel(): void {
    this.windowRef.close();
  }
}
