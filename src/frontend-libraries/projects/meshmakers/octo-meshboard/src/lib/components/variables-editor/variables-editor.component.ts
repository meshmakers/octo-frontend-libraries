import { Component, Input, Output, EventEmitter, inject, ChangeDetectionStrategy, Signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from '@progress/kendo-angular-buttons';
import { DropDownListModule } from '@progress/kendo-angular-dropdowns';
import { InputsModule, NumericTextBoxModule, TextBoxModule, CheckBoxModule } from '@progress/kendo-angular-inputs';
import { DatePickerModule, DateTimePickerModule } from '@progress/kendo-angular-dateinputs';
import { SVGIconModule } from '@progress/kendo-angular-icons';
import { plusIcon } from '@progress/kendo-svg-icons';
import { MM_ACTION_ICONS } from '@meshmakers/shared-ui';
import { MeshBoardVariable, MeshBoardVariableType } from '../../models/meshboard.models';
import { MeshBoardVariableService } from '../../services/meshboard-variable.service';
import { MeshBoardTextPart, injectMeshBoardTexts, meshBoardTextParts } from '../../texts/meshboard-texts';
import { formatMeshBoardMessage } from '../../utils/meshboard-messages';
import { parseLocalDateKey, toLocalDateKey } from '../../utils/variable-date';

/** Translation area of the variables editor: keys `MM.OCTO_MESHBOARD.VARIABLES_EDITOR.<member>`. */
export const VARIABLES_EDITOR_I18N_AREA = 'VARIABLES_EDITOR';
/** English defaults of the variables editor texts (mirrored in i18n/en.json). */
export const DEFAULT_VARIABLES_EDITOR_MESSAGES = {
  title: 'Variables',
  addVariable: 'Add Variable',
  columnName: 'Name',
  columnConfiguration: 'Configuration',
  columnType: 'Type',
  invalidName: 'Invalid name',
  duplicate: 'Duplicate',
  typeString: 'String',
  typeNumber: 'Number',
  typeBoolean: 'Boolean',
  typeDate: 'Date',
  typeDateTime: 'DateTime',
  valuePlaceholder: 'Value',
  defaultPlaceholder: 'Default',
  removeVariable: 'Remove variable',
  removeVariableAria: 'Remove variable {name}',
  emptyText: 'No variables defined.',
  emptyHint: 'Click "Add Variable" to create one. Use Entity Selectors for entity-based variables.',
  usageLabel: 'Usage:',
  usageText: 'Reference variables in filter values as {syntax}',
};

interface VariableTypeOption {
  value: MeshBoardVariableType;
  label: string;
}

/**
 * Component for editing MeshBoard variables.
 * Allows adding, editing, and removing static variables with type-specific input controls.
 */
@Component({
  selector: 'mm-variables-editor',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ButtonModule,
    DropDownListModule,
    InputsModule,
    NumericTextBoxModule,
    TextBoxModule,
    CheckBoxModule,
    DatePickerModule,
    DateTimePickerModule,
    SVGIconModule
  ],
  templateUrl: './variables-editor.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './variables-editor.component.scss'
})
export class VariablesEditorComponent {
  private readonly variableService = inject(MeshBoardVariableService);

  @Input() variables: MeshBoardVariable[] = [];
  @Output() variablesChange = new EventEmitter<MeshBoardVariable[]>();

  protected readonly plusIcon = plusIcon;
  protected readonly trashIcon = MM_ACTION_ICONS.delete;

  /** Texts of the editor in the host's language. */
  protected readonly texts: Signal<typeof DEFAULT_VARIABLES_EDITOR_MESSAGES>;

  /** Variable type options; labels follow a language switch, the selected type stays. */
  protected readonly typeOptions: Signal<VariableTypeOption[]>;

  /** The usage sentence, split around `{syntax}` (rendered as code). */
  protected readonly usageParts: Signal<MeshBoardTextPart[]>;

  constructor() {
    this.texts = injectMeshBoardTexts(VARIABLES_EDITOR_I18N_AREA, DEFAULT_VARIABLES_EDITOR_MESSAGES);
    this.usageParts = computed(() => meshBoardTextParts(this.texts().usageText, ['syntax']));
    this.typeOptions = computed<VariableTypeOption[]>(() => {
      const texts = this.texts();
      return [
        { value: 'string', label: texts.typeString },
        { value: 'number', label: texts.typeNumber },
        { value: 'boolean', label: texts.typeBoolean },
        { value: 'date', label: texts.typeDate },
        { value: 'datetime', label: texts.typeDateTime }
      ];
    });
  }

  /** The accessible name of a row's remove button. */
  protected removeAriaLabel(name: string, index: number): string {
    return formatMeshBoardMessage(this.texts().removeVariableAria, { name: name || String(index + 1) });
  }

  protected readonly booleanOptions = ['true', 'false'];

  /**
   * Adds a new static variable with default values.
   */
  addVariable(): void {
    const name = this.variableService.generateUniqueName('variable', this.variables);
    const newVariable = this.variableService.createDefaultVariable(name, 'string');

    this.variables = [...this.variables, newVariable];
    this.emitChange();
  }

  /**
   * Removes a variable at the given index.
   */
  removeVariable(index: number): void {
    this.variables = this.variables.filter((_, i) => i !== index);
    this.emitChange();
  }

  /**
   * Handles variable name change.
   */
  onNameChange(index: number, name: string): void {
    const sanitized = name.replace(/[^a-zA-Z0-9_]/g, '');
    this.variables = this.variables.map((v, i) =>
      i === index ? { ...v, name: sanitized } : v
    );
    this.emitChange();
  }

  /**
   * Handles variable type change.
   */
  onTypeChange(index: number, type: MeshBoardVariableType): void {
    const defaultVar = this.variableService.createDefaultVariable(
      this.variables[index].name,
      type
    );

    this.variables = this.variables.map((v, i) =>
      i === index ? { ...v, type, value: defaultVar.value, defaultValue: defaultVar.defaultValue } : v
    );
    this.emitChange();
  }

  /**
   * Handles string/text value change.
   */
  onValueChange(index: number, value: string): void {
    this.variables = this.variables.map((v, i) =>
      i === index ? { ...v, value } : v
    );
    this.emitChange();
  }

  /**
   * Handles number value change.
   */
  onNumberValueChange(index: number, value: number | null): void {
    const strValue = value !== null ? String(value) : '0';
    this.variables = this.variables.map((v, i) =>
      i === index ? { ...v, value: strValue } : v
    );
    this.emitChange();
  }

  /**
   * Handles date value change. A `date` variable stores the local calendar day the user picked (`yyyy-MM-dd`), a
   * `datetime` variable the exact instant.
   */
  onDateValueChange(index: number, value: Date | null): void {
    const variable = this.variables[index];
    let strValue: string;

    if (value) {
      strValue = variable.type === 'datetime'
        ? value.toISOString()
        : toLocalDateKey(value);
    } else {
      strValue = '';
    }

    this.variables = this.variables.map((v, i) =>
      i === index ? { ...v, value: strValue } : v
    );
    this.emitChange();
  }

  /**
   * Handles default value change.
   */
  onDefaultValueChange(index: number, defaultValue: string): void {
    this.variables = this.variables.map((v, i) =>
      i === index ? { ...v, defaultValue } : v
    );
    this.emitChange();
  }

  /**
   * Gets the numeric value for a variable.
   */
  getNumberValue(variable: MeshBoardVariable): number {
    return parseFloat(variable.value) || 0;
  }

  /**
   * Gets the Date value for a variable: a stored `yyyy-MM-dd` day as its local midnight, so the picker shows that day
   * in every time zone; a stored instant as it is.
   */
  getDateValue(variable: MeshBoardVariable): Date | null {
    return parseLocalDateKey(variable.value);
  }

  /**
   * Gets the type option for a variable.
   */
  getTypeOption(variable: MeshBoardVariable): VariableTypeOption {
    const options = this.typeOptions();
    return options.find(t => t.value === variable.type) ?? options[0];
  }

  /**
   * Validates a variable name.
   */
  isValidName(name: string): boolean {
    return this.variableService.isValidVariableName(name);
  }

  /**
   * Checks if a variable name is duplicate.
   */
  isDuplicateName(name: string, currentIndex: number): boolean {
    return this.variables.some((v, i) => i !== currentIndex && v.name === name);
  }

  /**
   * Tracks variables by index for ngFor.
   */
  trackByIndex(index: number): number {
    return index;
  }

  private emitChange(): void {
    this.variablesChange.emit([...this.variables]);
  }
}
