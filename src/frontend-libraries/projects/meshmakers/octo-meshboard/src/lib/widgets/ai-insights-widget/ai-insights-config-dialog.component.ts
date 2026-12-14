import { Component, inject, ChangeDetectionStrategy, Signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { WindowRef } from '@progress/kendo-angular-dialog';
import { ButtonsModule } from '@progress/kendo-angular-buttons';
import { InputsModule } from '@progress/kendo-angular-inputs';
import { LabelModule } from '@progress/kendo-angular-label';
import { injectMeshBoardTexts } from '../../texts/meshboard-texts';
import { AiInsightsService } from './ai-insights.service';

/** Translation area of the AI insights configuration dialog: keys `MM.OCTO_MESHBOARD.AI_INSIGHTS_CONFIG.<member>`. */
export const AI_INSIGHTS_CONFIG_I18N_AREA = 'AI_INSIGHTS_CONFIG';
/** English defaults of the AI insights configuration dialog texts (mirrored in i18n/en.json). */
export const DEFAULT_AI_INSIGHTS_CONFIG_MESSAGES = {
  apiKey: 'Anthropic API Key (optional for demo)',
  apiKeyHint: 'Without API key, simulated insights are shown.',
  model: 'Model',
  domainContext: 'Domain Context',
  domainContextPlaceholder: 'e.g. energy management',
  systemPrompt: 'System Prompt',
  systemPromptHint: 'Leave empty to use the default prompt in the current UI language.',
  refreshInterval: 'Refresh Interval (seconds, 0=off)',
  maxInsights: 'Max Insights',
  cancel: 'Cancel',
  save: 'Save',
};

export interface AiInsightsConfigResult {
  ckTypeId: string;
  apiKey?: string;
  model?: string;
  systemPrompt?: string;
  refreshInterval?: number;
  maxInsights?: number;
  domainContext?: string;
}

@Component({
  selector: 'mm-ai-insights-config-dialog',
  standalone: true,
  imports: [CommonModule, FormsModule, ButtonsModule, InputsModule, LabelModule],
  template: `
    <div class="config-form">
      <div class="form-group">
        <kendo-label [text]="texts().apiKey">
          <kendo-textbox [(ngModel)]="apiKey" type="password" placeholder="sk-ant-..."></kendo-textbox>
        </kendo-label>
        <span class="hint">{{ texts().apiKeyHint }}</span>
      </div>
      <div class="form-group">
        <kendo-label [text]="texts().model">
          <kendo-textbox [(ngModel)]="model"></kendo-textbox>
        </kendo-label>
      </div>
      <div class="form-group">
        <kendo-label [text]="texts().domainContext">
          <kendo-textbox [(ngModel)]="domainContext" [placeholder]="texts().domainContextPlaceholder"></kendo-textbox>
        </kendo-label>
      </div>
      <div class="form-group">
        <kendo-label [text]="texts().systemPrompt">
          <kendo-textarea class="system-prompt" [(ngModel)]="systemPrompt" [rows]="6" resizable="vertical" [placeholder]="defaultPrompt"></kendo-textarea>
        </kendo-label>
        <span class="hint">{{ texts().systemPromptHint }}</span>
      </div>
      <div class="form-row">
        <div class="form-group">
          <kendo-label [text]="texts().refreshInterval">
            <kendo-numerictextbox [(ngModel)]="refreshInterval" [min]="0" [step]="10" [format]="'n0'"></kendo-numerictextbox>
          </kendo-label>
        </div>
        <div class="form-group">
          <kendo-label [text]="texts().maxInsights">
            <kendo-numerictextbox [(ngModel)]="maxInsights" [min]="1" [max]="8" [format]="'n0'"></kendo-numerictextbox>
          </kendo-label>
        </div>
      </div>
      <div class="mm-dialog-actions">
        <button kendoButton fillMode="flat" (click)="onCancel()">{{ texts().cancel }}</button>
        <button kendoButton themeColor="primary" (click)="onSave()">{{ texts().save }}</button>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .config-form { display: flex; flex-direction: column; gap: 12px; padding: 16px; }
    .form-group { display: flex; flex-direction: column; gap: 4px; }
    .form-row { display: flex; gap: 16px; .form-group { flex: 1; } }
    .hint { font-size: 0.75rem; opacity: 0.6; }
  `]
})
export class AiInsightsConfigDialogComponent {
  private readonly windowRef = inject(WindowRef);
  private readonly aiService = inject(AiInsightsService);

  /** Dialog texts in the host language; they follow a language switch. */
  protected readonly texts: Signal<typeof DEFAULT_AI_INSIGHTS_CONFIG_MESSAGES>;

  constructor() {
    this.texts = injectMeshBoardTexts(AI_INSIGHTS_CONFIG_I18N_AREA, DEFAULT_AI_INSIGHTS_CONFIG_MESSAGES);
  }

  apiKey = '';
  model = 'claude-sonnet-4-20250514';
  domainContext = 'energy management';
  /** The prompt the user entered; empty = the default prompt, resolved in the UI language at request time. */
  systemPrompt = '';
  refreshInterval = 0;
  maxInsights = 4;

  /** The default prompt in the current UI language (placeholder of the prompt field; follows a switch). */
  get defaultPrompt(): string {
    return this.aiService.defaultSystemPrompt({ domainContext: this.domainContext, maxInsights: this.maxInsights });
  }

  onSave(): void {
    const promptOptions = { domainContext: this.domainContext, maxInsights: this.maxInsights };
    const result: AiInsightsConfigResult = {
      ckTypeId: '',
      apiKey: this.apiKey || undefined,
      model: this.model,
      // An empty field or the unchanged default is not stored, so the default keeps following the language.
      systemPrompt: this.aiService.isDefaultSystemPrompt(this.systemPrompt, promptOptions) ? undefined : this.systemPrompt,
      domainContext: this.domainContext,
      refreshInterval: this.refreshInterval,
      maxInsights: this.maxInsights
    };
    this.windowRef.close(result);
  }

  onCancel(): void {
    this.windowRef.close();
  }
}
