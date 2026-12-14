import { ChangeDetectionStrategy, Component, computed, Directive, inject, input, model, OnChanges, Signal } from '@angular/core';
import { AbstractControl, FormsModule, NG_VALIDATORS, ValidationErrors, Validator } from '@angular/forms';
import { ButtonsModule } from '@progress/kendo-angular-buttons';
import { InputsModule } from '@progress/kendo-angular-inputs';
import { ExpressionEvaluatorService } from '@meshmakers/octo-process-diagrams';
import { MeshBoardVariable } from '../../models/meshboard.models';
import {
  DEFAULT_MESHBOARD_FORMULA_MESSAGES,
  evaluateFormula,
  FormulaEvaluationResult,
  MESHBOARD_FORMULA_I18N_AREA,
  formulaPreviewText,
  FormulaValidationResult,
  requireNumericFormulaResult,
  validateFormulaField
} from '../../utils/meshboard-formula';
import { injectMeshBoardTexts } from '../../texts/meshboard-texts';
import { formatMeshBoardMessage } from '../../utils/meshboard-messages';

/** Translation area of the formula field: keys `MM.OCTO_MESHBOARD.FORMULA_FIELD.<member>`. */
export const FORMULA_FIELD_I18N_AREA = 'FORMULA_FIELD';
/**
 * English defaults of the formula field texts (mirrored in i18n/en.json). `{names}` is the operand
 * noun as a plural noun (`namesNoun` input, default `variablesNoun`); `{syntax}` and `{example}`
 * are rendered as code.
 */
export const DEFAULT_FORMULA_FIELD_MESSAGES = {
  label: 'Formula',
  variablesLabel: 'Available Variables',
  variablesNoun: 'variables',
  emptyVariables: 'No variables defined. Add variables in the MeshBoard settings or publish a widget value as output variable.',
  placeholder: 'e.g., (${a} - ${b}) / 1000',
  hintReference: 'Reference {names} with {syntax}.',
  hintSupported: 'Supported:',
  hintParentheses: 'parentheses',
  hintDecimal: 'Numbers use a dot as decimal separator.',
  hintClamp: 'Keep the value on the scale with {example}.',
  preview: 'Preview:',
  insert: 'Insert {name}',
  insertWithValue: 'Insert {name} (current value: {value})',
  widgetSource: '(widget)',
  invalidFormula: 'Invalid formula',
};

/** Text before and after the `{key}` placeholder of `text` (the placeholder is rendered as code). */
function aroundPlaceholder(text: string, key: string): [string, string] {
  const marker = `{${key}}`;
  const index = text.indexOf(marker);
  return index < 0 ? [text, ''] : [text.slice(0, index), text.slice(index + marker.length)];
}

let nextFormulaFieldId = 0;

/**
 * Puts the formula validation onto the textbox's `ngModel`, so Kendo marks the input invalid
 * (`aria-invalid`, `k-invalid`) once it was touched. Kendo derives `aria-invalid` from the
 * control state and ignores it in `inputAttributes`.
 */
@Directive({
  selector: '[mmFormulaValidity]',
  standalone: true,
  providers: [{ provide: NG_VALIDATORS, useExisting: FormulaValidityDirective, multi: true }]
})
export class FormulaValidityDirective implements Validator, OnChanges {
  readonly mmFormulaValidity = input<FormulaValidationResult | null>(null);
  /** Field texts in the host's language: the fallback error follows a language switch. */
  private readonly texts = injectMeshBoardTexts(FORMULA_FIELD_I18N_AREA, DEFAULT_FORMULA_FIELD_MESSAGES);
  private onValidatorChange?: () => void;

  validate(_control: AbstractControl): ValidationErrors | null {
    const result = this.mmFormulaValidity();
    return result && !result.valid ? { formula: result.error ?? this.texts().invalidFormula } : null;
  }

  registerOnValidatorChange(fn: () => void): void {
    this.onValidatorChange = fn;
  }

  ngOnChanges(): void {
    this.onValidatorChange?.();
  }
}

/**
 * Formula field shared by the widget config dialogs (KPI, gauge; AB#7950): the formula input,
 * the syntax hint, the validation message, the live preview and the list of insertable variables.
 *
 * Validation is `validateFormulaField` of `utils/meshboard-formula.ts` — the dialogs call the same
 * function to decide whether Save is enabled, so there is exactly one validation rule.
 *
 * Usage:
 * ```html
 * <mm-meshboard-formula-field
 *   [(formula)]="form.formula"
 *   [variables]="formulaVariables"
 *   [declaredNames]="declaredVariableNames">
 * </mm-meshboard-formula-field>
 * ```
 */
@Component({
  selector: 'mm-meshboard-formula-field',
  standalone: true,
  imports: [FormsModule, ButtonsModule, InputsModule, FormulaValidityDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="form-field">
      <label [attr.for]="inputId">{{ label() ?? texts().label }} <span class="required" aria-hidden="true">*</span></label>
      <kendo-textbox
        [ngModel]="formula()"
        (ngModelChange)="formula.set($event ?? '')"
        [mmFormulaValidity]="validation()"
        [placeholder]="placeholder() ?? texts().placeholder"
        [focusableId]="inputId"
        [inputAttributes]="inputAttributes()">
      </kendo-textbox>
      <p class="field-hint" [id]="hintId">
        {{ referenceHint()[0] }}<code>{{ syntaxHint() }}</code>{{ referenceHint()[1] }} {{ texts().hintSupported }} <code>+ - * / % ^</code>, {{ texts().hintParentheses }},
        <code>min</code>, <code>max</code>, <code>abs</code>, <code>round</code>, <code>clamp</code>, <code>? :</code>.
        {{ texts().hintDecimal }}
        @if (clampHint()) {
          {{ clampHintText()[0] }}<code>{{ clampExample }}</code>{{ clampHintText()[1] }}
        }
      </p>
      @if (formula().trim() && validation().error) {
        <p class="field-error" [id]="messageId" role="alert">{{ validation().error }}</p>
      } @else if (formula().trim() && showPreview()) {
        <p class="field-hint" [id]="messageId" aria-live="polite">{{ texts().preview }} <strong>{{ preview() }}</strong></p>
      }
    </div>
    <div class="form-field">
      <span class="field-label" [id]="variablesLabelId">{{ variablesLabel() ?? texts().variablesLabel }}</span>
      @if (variables().length > 0) {
        <div class="variable-list" role="group" [attr.aria-labelledby]="variablesLabelId">
          @for (variable of variables(); track variable.name) {
            <button kendoButton fillMode="flat" size="small" type="button"
                    [title]="showPreview() ? fill(texts().insertWithValue, { name: variable.name, value: variable.value || '-' }) : fill(texts().insert, { name: variable.name })"
                    (click)="insertVariable(variable.name)">
              {{ variable.name }}@if (variable.source === 'widget') { <span class="variable-source">{{ texts().widgetSource }}</span> }
            </button>
          }
        </div>
      } @else {
        <p class="field-hint">{{ emptyVariablesText() ?? texts().emptyVariables }}</p>
      }
    </div>
  `,
  styles: [`
    :host {
      display: flex;
      flex-direction: column;
      gap: 20px;
    }

    .form-field {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .form-field label,
    .field-label {
      font-weight: 600;
      font-size: 0.9rem;
      color: var(--kendo-color-on-app-surface);
    }

    .required,
    .field-error {
      color: var(--kendo-color-error);
    }

    .field-hint,
    .field-error {
      margin: 0;
      font-size: 0.8rem;
    }

    .field-hint,
    .variable-source {
      color: var(--kendo-color-subtle);
    }

    .variable-list {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
    }
  `]
})
export class FormulaFieldComponent {
  private readonly evaluator = inject(ExpressionEvaluatorService);

  /** The formula text (two-way: `[(formula)]`) */
  readonly formula = model('');
  /** Variables the formula can reference; their current values drive the preview */
  readonly variables = input<readonly MeshBoardVariable[]>([]);
  /** Names that exist by configuration but carry no value yet (count as known, preview pending) */
  readonly declaredNames = input<readonly string[]>([]);
  /** The result must be a number (gauge): a string/boolean preview shows "Result is not a number" */
  readonly numericOnly = input(false);
  /** Show the clamp pattern in the hint (widgets with a scale) */
  readonly clampHint = input(false);
  /** Field label; unset = "Formula" in the host's language. */
  readonly label = input<string | undefined>(undefined);
  /**
   * Show the live preview (default). Chart formula series (AB#7952) turn it off: their operands
   * have one value per bucket, so a single preview value means nothing.
   */
  readonly showPreview = input(true);
  /** Heading of the insertable names (chart formula series: "Available series"); unset = "Available Variables". */
  readonly variablesLabel = input<string | undefined>(undefined);
  /** What the operands are called in the hint, a plural noun ("variables" / "series"); unset = "variables". */
  readonly namesNoun = input<string | undefined>(undefined);
  /** Reference syntax shown in the hint. */
  readonly syntaxHint = input('${variableName}');
  /** Text shown when there is nothing to insert; unset = the variables text in the host's language. */
  readonly emptyVariablesText = input<string | undefined>(undefined);
  /** Input placeholder; unset = the default formula sample. */
  readonly placeholder = input<string | undefined>(undefined);

  protected readonly texts: Signal<typeof DEFAULT_FORMULA_FIELD_MESSAGES>;
  private readonly formulaTexts: Signal<typeof DEFAULT_MESHBOARD_FORMULA_MESSAGES>;
  protected readonly fill = formatMeshBoardMessage;
  /** "Reference … with" split around the syntax code. */
  protected readonly referenceHint: Signal<[string, string]>;
  /** "Keep the value on the scale with" split around the clamp example. */
  protected readonly clampHintText: Signal<[string, string]>;

  constructor() {
    this.texts = injectMeshBoardTexts(FORMULA_FIELD_I18N_AREA, DEFAULT_FORMULA_FIELD_MESSAGES);
    this.formulaTexts = injectMeshBoardTexts(MESHBOARD_FORMULA_I18N_AREA, DEFAULT_MESHBOARD_FORMULA_MESSAGES);
    this.referenceHint = computed(() => aroundPlaceholder(
      formatMeshBoardMessage(this.texts().hintReference, { names: this.namesNoun() ?? this.texts().variablesNoun }),
      'syntax'));
    this.clampHintText = computed(() => aroundPlaceholder(this.texts().hintClamp, 'example'));
  }

  readonly clampExample = 'max(0, min(100, …))';

  private readonly id = nextFormulaFieldId++;
  readonly inputId = `mm-formula-field-${this.id}`;
  readonly hintId = `${this.inputId}-hint`;
  readonly messageId = `${this.inputId}-message`;
  readonly variablesLabelId = `${this.inputId}-variables`;

  /** Validation of the current formula (the same rule the dialogs use for Save) */
  readonly validation = computed<FormulaValidationResult>(() =>
    validateFormulaField(this.formula(), this.variables(), this.declaredNames(), this.evaluator, this.formulaTexts()));

  /** Evaluation of the current formula over the current variable values */
  readonly evaluation = computed<FormulaEvaluationResult>(() => {
    const result = evaluateFormula(this.formula(), this.variables(), this.evaluator, this.formulaTexts());
    return this.numericOnly() ? requireNumericFormulaResult(result, this.formulaTexts()) : result;
  });

  readonly preview = computed(() => formulaPreviewText(this.evaluation(), this.formulaTexts()));

  readonly inputAttributes = computed<Record<string, string>>(() => {
    const describedBy = this.formula().trim() ? `${this.hintId} ${this.messageId}` : this.hintId;
    return {
      'aria-required': 'true',
      'aria-describedby': describedBy
    };
  });

  /** Appends a `${name}` reference to the formula */
  insertVariable(name: string): void {
    const formula = this.formula();
    const separator = formula && !formula.endsWith(' ') ? ' ' : '';
    this.formula.set(`${formula}${separator}\${${name}}`);
  }
}
