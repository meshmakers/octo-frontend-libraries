import { ExpressionEvaluatorService } from '@meshmakers/octo-process-diagrams';
import DE from '../../../i18n/de.json';
import {
  evaluateFormula,
  formulaPreviewText,
  requireNumericFormulaResult,
  validateFormula
} from './meshboard-formula';
import { validateSeriesFormulas } from './meshboard-series-formula';

/** The formula messages follow the passed table; the formula syntax and parser messages stay English. */
describe('meshboard-formula texts', () => {
  const evaluator = new ExpressionEvaluatorService();
  const de = DE.MM.OCTO_MESHBOARD.MESHBOARD_FORMULA;

  it('keeps the English messages without a table', () => {
    expect(validateFormula('', [], evaluator).error).toBe('Formula is empty');
    expect(validateFormula('${a} + ${b}', [], evaluator).error).toBe('Unknown variables: a, b');
    expect(validateFormula('${a}', [], evaluator).error).toBe('Unknown variable: a');
  });

  it('gives validation messages in the language of the table', () => {
    expect(validateFormula('', [], evaluator, de).error).toBe('Die Formel ist leer');
    expect(validateFormula('${a} + ${b}', [], evaluator, de).error).toBe('Unbekannte Variablen: a, b');
    expect(validateFormula('${a}', [], evaluator, de).error).toBe('Unbekannte Variable: a');
  });

  it('gives evaluation results and the preview in the language of the table', () => {
    const variables = [{ name: 'a', value: '1' }, { name: 'b', value: '0' }, { name: 's', value: 'x' }] as never;
    const nonFinite = evaluateFormula('${a} / ${b}', variables, evaluator, de);
    expect(nonFinite).toEqual({ status: 'nonFinite', reason: de.nonFinite });
    expect(formulaPreviewText(nonFinite, de)).toBe(`- (${de.nonFinite})`);
    expect(formulaPreviewText({ status: 'pending' }, de)).toBe(de.previewPending);
    expect(requireNumericFormulaResult(evaluateFormula('${s}', variables, evaluator, de), de))
      .toEqual({ status: 'error', error: 'Das Ergebnis ist keine Zahl' });
  });

  it('shows a syntax error in the translated frame with the parser message only as detail', () => {
    const parserMessage = evaluator.validate('a +').error as string;
    expect(parserMessage).toBeTruthy();

    const english = validateFormula('${a} +', ['a'], evaluator);
    expect(english.detail).toBeTruthy();
    expect(english.error).toBe(`Invalid formula (${english.detail})`);

    const german = validateFormula('${a} +', ['a'], evaluator, de);
    expect(german.error).toBe(`Ungültige Formel (${german.detail})`);
    expect(german.error).not.toBe(german.detail);
  });

  it('falls back to "<frame> (<detail>)" for a table without the detail member', () => {
    const { invalidFormulaDetail: _omit, ...older } = de;
    const result = validateFormula('${a} +', ['a'], evaluator, older as typeof de);
    expect(result.error).toBe(`${de.invalidFormula} (${result.detail})`);
  });

  it('shows an evaluation error of the parser in the translated frame', () => {
    const variables = [{ name: 'a', value: '1' }] as never;
    const result = evaluateFormula('${a} *', variables, evaluator, de);
    expect(result.status).toBe('error');
    const error = (result as { error: string }).error;
    expect(error.startsWith('Auswertung fehlgeschlagen (')).toBe(true);
    expect(error.endsWith(')')).toBe(true);
    const english = evaluateFormula('${a} *', variables, evaluator);
    expect((english as { error: string }).error.startsWith('Evaluation failed (')).toBe(true);
  });

  it('names a circular reference between series in the language of the table', () => {
    const results = validateSeriesFormulas(
      [{ key: 'a', formula: '${b}' }, { key: 'b', formula: '${a}' }], ['a', 'b'], evaluator, de);
    expect(results[0].error).toBe('Zirkelbezug zwischen Reihen: a, b');
  });
});
