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

  it('names a circular reference between series in the language of the table', () => {
    const results = validateSeriesFormulas(
      [{ key: 'a', formula: '${b}' }, { key: 'b', formula: '${a}' }], ['a', 'b'], evaluator, de);
    expect(results[0].error).toBe('Zirkelbezug zwischen Reihen: a, b');
  });
});
