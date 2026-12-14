import { Component, Input, OnInit, inject, signal, ChangeDetectionStrategy, Signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { WindowRef } from '@progress/kendo-angular-dialog';
import { ButtonsModule } from '@progress/kendo-angular-buttons';
import { InputsModule } from '@progress/kendo-angular-inputs';
import { LazyMarkdownComponent } from '../../components/lazy-markdown/lazy-markdown.component';
import { WidgetConfigResult } from '../../services/widget-registry.service';
import { MarkdownTextAlign } from '../../models/meshboard.models';
import { injectMeshBoardTexts } from '../../texts/meshboard-texts';

/** Translation area of the Markdown configuration dialog: keys `MM.OCTO_MESHBOARD.MARKDOWN_CONFIG.<member>`. */
export const MARKDOWN_CONFIG_I18N_AREA = 'MARKDOWN_CONFIG';
/** English defaults of the Markdown configuration dialog texts (mirrored in i18n/en.json). */
export const DEFAULT_MARKDOWN_CONFIG_MESSAGES = {
  edit: 'Edit',
  preview: 'Preview',
  editorPlaceholder: 'Enter markdown content here...\n\n# Heading 1\n## Heading 2\n\n**Bold text** and *italic text*\n\n- List item 1\n- List item 2\n\n[Link text](https://example.com)\n\n> Blockquote\n\n```\nCode block\n```\n\nVariables: $variableName or ${variableName}',
  resolveVariables: 'Resolve MeshBoard Variables',
  resolveVariablesHint: 'Replace $variableName with MeshBoard variable values.',
  textAlignment: 'Text Alignment',
  alignLeft: 'Left',
  alignCenter: 'Center',
  alignRight: 'Right',
  padding: 'Padding',
  cancel: 'Cancel',
  save: 'Save',
};

/**
 * Result from the Markdown config dialog.
 */
export interface MarkdownConfigResult extends WidgetConfigResult {
  content: string;
  resolveVariables: boolean;
  padding?: string;
  textAlign?: MarkdownTextAlign;
}

@Component({
  selector: 'mm-markdown-config-dialog',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ButtonsModule,
    InputsModule,
    LazyMarkdownComponent
  ],
  template: `
    <div class="config-container">

      <div class="config-form">
        <!-- Preview Toggle -->
        <div class="mode-toggle">
          <button kendoButton
            [fillMode]="showPreview() ? 'outline' : 'solid'"
            [themeColor]="showPreview() ? 'base' : 'primary'"
            (click)="showPreview.set(false)">
            {{ texts().edit }}
          </button>
          <button kendoButton
            [fillMode]="showPreview() ? 'solid' : 'outline'"
            [themeColor]="showPreview() ? 'primary' : 'base'"
            (click)="showPreview.set(true)">
            {{ texts().preview }}
          </button>
        </div>

        <!-- Editor / Preview Area -->
        <div class="editor-area">
          @if (!showPreview()) {
            <textarea
              class="markdown-editor"
              [(ngModel)]="content"
              [placeholder]="texts().editorPlaceholder">
            </textarea>
          } @else {
            <div class="markdown-preview mm-prose">
              <mm-lazy-markdown [data]="content"></mm-lazy-markdown>
            </div>
          }
        </div>

        <!-- Options -->
        <div class="form-section">
          <div class="form-row">
            <div class="form-field">
              <label>
                <input type="checkbox" kendoCheckBox [(ngModel)]="resolveVariables" />
                {{ texts().resolveVariables }}
              </label>
              <p class="field-hint">{{ texts().resolveVariablesHint }}</p>
            </div>
          </div>

          <div class="form-row">
            <div class="form-field">
              <label>{{ texts().textAlignment }}</label>
              <kendo-buttongroup selection="single">
                <button kendoButton
                  [selected]="textAlign === 'left'"
                  (click)="textAlign = 'left'">{{ texts().alignLeft }}</button>
                <button kendoButton
                  [selected]="textAlign === 'center'"
                  (click)="textAlign = 'center'">{{ texts().alignCenter }}</button>
                <button kendoButton
                  [selected]="textAlign === 'right'"
                  (click)="textAlign = 'right'">{{ texts().alignRight }}</button>
              </kendo-buttongroup>
            </div>

            <div class="form-field">
              <label>{{ texts().padding }}</label>
              <kendo-textbox
                [(ngModel)]="padding"
                placeholder="16px">
              </kendo-textbox>
            </div>
          </div>
        </div>
      </div>

      <div class="action-bar mm-dialog-actions">
        <button kendoButton fillMode="flat" (click)="onCancel()">{{ texts().cancel }}</button>
        <button kendoButton themeColor="primary" (click)="onSave()">{{ texts().save }}</button>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    /* Follows the active theme via the --theme-* tokens (dark and light), no hard-coded
       colours. Same prose tokens as mm-markdown-widget. */
    :host {
      display: block;
      height: 100%;
      --mm-prose-editor-bg: var(--theme-bg-input);
      --mm-prose-editor-text: var(--theme-text-primary);
      --mm-prose-editor-placeholder: var(--theme-text-muted);
      --mm-prose-editor-border: var(--theme-border-default);
      --mm-prose-preview-border: var(--theme-border-default);
      --mm-prose-form-bg: var(--theme-bg-elevated);
      --mm-prose-form-border: var(--theme-border-default);
      --mm-prose-label-text: var(--theme-text-primary);
      --mm-prose-hint-text: var(--theme-text-secondary);
      --mm-prose-text: var(--theme-text-primary);
      --mm-prose-heading: var(--theme-text-accent);
      --mm-prose-link: var(--theme-accent-2);
      --mm-prose-code-bg: var(--theme-accent-subtle);
      --mm-prose-code-text: var(--theme-text-accent);
      --mm-prose-pre-bg: var(--theme-bg-sunken);
      --mm-prose-blockquote-border: var(--theme-border-strong);
      --mm-prose-blockquote-bg: var(--theme-bg-hover);
      --mm-prose-strong: var(--theme-text-primary);
      --mm-prose-em: var(--theme-text-secondary);
    }

    .config-container {
      display: flex;
      flex-direction: column;
      height: 100%;
    }

    .config-form {
      display: flex;
      flex-direction: column;
      gap: 16px;
      height: 100%;
      flex: 1;
      overflow-y: auto;
    }

    .mode-toggle {
      display: flex;
      gap: 8px;
    }

    .editor-area {
      flex: 1;
      min-height: 300px;
      display: flex;
      flex-direction: column;
    }

    .markdown-editor {
      flex: 1;
      width: 100%;
      font-family: 'Roboto Mono', monospace;
      font-size: 0.9rem;
      padding: 12px;
      border: 1px solid var(--mm-prose-editor-border);
      border-radius: 4px;
      resize: none;
      background: var(--mm-prose-editor-bg);
      color: var(--mm-prose-editor-text);
    }

    .markdown-editor::placeholder {
      color: var(--mm-prose-editor-placeholder);
    }

    .markdown-preview {
      flex: 1;
      padding: 12px;
      border: 1px solid var(--mm-prose-preview-border);
      border-radius: 4px;
      overflow: auto;
      background: var(--mm-prose-editor-bg);
    }

    .form-section {
      padding: 12px;
      background: var(--mm-prose-form-bg);
      border: 1px solid var(--mm-prose-form-border);
      border-radius: 4px;
    }

    .form-row {
      display: flex;
      gap: 16px;
      align-items: flex-start;
    }

    .form-field {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .form-field label {
      font-weight: 500;
      display: flex;
      align-items: center;
      gap: 8px;
      color: var(--mm-prose-label-text);
    }

    .field-hint {
      margin: 0;
      font-size: 0.8rem;
      color: var(--mm-prose-hint-text);
    }

    /* Prose styles for preview - uses same CSS variables as the widget */
    .mm-prose {
      color: var(--mm-prose-text);
      line-height: 1.6;

      h1, h2, h3, h4, h5, h6 {
        color: var(--mm-prose-heading);
        font-weight: 600;
        margin-top: 1em;
        margin-bottom: 0.5em;
      }

      h1 { font-size: 1.5rem; }
      h2 { font-size: 1.25rem; }
      h3 { font-size: 1.1rem; }

      p { margin-bottom: 0.75em; }

      a { color: var(--mm-prose-link); }

      code {
        background: var(--mm-prose-code-bg);
        color: var(--mm-prose-code-text);
        padding: 0.2em 0.4em;
        border-radius: 4px;
      }

      pre {
        background: var(--mm-prose-pre-bg);
        color: var(--mm-prose-text);
        padding: 1em;
        border-radius: 8px;
        overflow-x: auto;
      }

      pre code {
        background: transparent;
        color: var(--mm-prose-text);
      }

      blockquote {
        border-left: 4px solid var(--mm-prose-blockquote-border);
        background: var(--mm-prose-blockquote-bg);
        padding: 0.75em 1em;
        margin: 1em 0;
        border-radius: 0 8px 8px 0;
      }

      strong, b {
        color: var(--mm-prose-strong);
        font-weight: 600;
      }

      em, i {
        color: var(--mm-prose-em);
      }
    }
  `]
})
export class MarkdownConfigDialogComponent implements OnInit {
  private readonly windowRef = inject(WindowRef);

  /** Dialog texts in the host language; they follow a language switch. */
  protected readonly texts: Signal<typeof DEFAULT_MARKDOWN_CONFIG_MESSAGES>;

  constructor() {
    this.texts = injectMeshBoardTexts(MARKDOWN_CONFIG_I18N_AREA, DEFAULT_MARKDOWN_CONFIG_MESSAGES);
  }

  @Input() initialContent?: string;
  @Input() initialResolveVariables?: boolean;
  @Input() initialPadding?: string;
  @Input() initialTextAlign?: MarkdownTextAlign;

  readonly showPreview = signal(false);

  content = '';
  resolveVariables = true;
  padding = '16px';
  textAlign: MarkdownTextAlign = 'left';

  ngOnInit(): void {
    this.content = this.initialContent ?? '';
    this.resolveVariables = this.initialResolveVariables ?? true;
    this.padding = this.initialPadding ?? '16px';
    this.textAlign = this.initialTextAlign ?? 'left';
  }

  onSave(): void {
    this.windowRef.close({
      ckTypeId: '',  // Not used for static content
      content: this.content,
      resolveVariables: this.resolveVariables,
      padding: this.padding || undefined,
      textAlign: this.textAlign
    });
  }

  onCancel(): void {
    this.windowRef.close();
  }
}
