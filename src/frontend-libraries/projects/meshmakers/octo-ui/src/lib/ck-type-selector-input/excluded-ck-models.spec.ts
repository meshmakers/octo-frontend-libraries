import { ckModelNameOf, isInExcludedCkModel, withoutExcludedCkModels } from './excluded-ck-models';
import { formatCkTypeLoadError, MAX_CK_TYPE_LOAD_ERROR_DETAIL_LENGTH } from './ck-type-load-error';

describe('ckModelNameOf', () => {
  it('reads the model of RtCkTypeId and full-name ids, without the version', () => {
    expect(ckModelNameOf('System/Tenant')).toBe('System');
    expect(ckModelNameOf('System-2.8.0/Tenant-1')).toBe('System');
    expect(ckModelNameOf('System.Ui/Dashboard')).toBe('System.Ui');
    expect(ckModelNameOf('System.Communication-1.2.0/Pipeline-1')).toBe('System.Communication');
    expect(ckModelNameOf('TestModel/Building')).toBe('TestModel');
  });
});

describe('isInExcludedCkModel', () => {
  const excluded = ['System'];

  it('excludes the System model, so System/Tenant is not offered', () => {
    expect(isInExcludedCkModel('System/Tenant', excluded)).toBe(true);
    expect(isInExcludedCkModel('System-2.8.0/Tenant-1', excluded)).toBe(true);
  });

  it('excludes every model below System', () => {
    expect(isInExcludedCkModel('System.Ui/Dashboard', excluded)).toBe(true);
    expect(isInExcludedCkModel('System.Ai/Agent', excluded)).toBe(true);
    expect(isInExcludedCkModel('System.Communication/Pipeline', excluded)).toBe(true);
  });

  it('keeps the tenant models', () => {
    expect(isInExcludedCkModel('TestModel/Building', excluded)).toBe(false);
  });

  it('does not exclude a model that only starts with the same letters', () => {
    expect(isInExcludedCkModel('TestModel/Building', ['Test'])).toBe(false);
    expect(isInExcludedCkModel('Test/Building', ['Test'])).toBe(true);
    expect(isInExcludedCkModel('Test.Sub/Building', ['Test'])).toBe(true);
  });

  it('excludes nothing without a list', () => {
    expect(isInExcludedCkModel('System/Tenant', [])).toBe(false);
    expect(isInExcludedCkModel('System/Tenant', undefined)).toBe(false);
  });
});

describe('withoutExcludedCkModels', () => {
  it('filters a type list and keeps the order', () => {
    const items = ['TestModel/Building', 'System/Tenant', 'TestModel/Meter', 'System.Ui/Dashboard'].map(
      (rtCkTypeId) => ({ rtCkTypeId }),
    );
    expect(withoutExcludedCkModels(items, ['System']).map((item) => item.rtCkTypeId)).toEqual([
      'TestModel/Building',
      'TestModel/Meter',
    ]);
  });
});

describe('formatCkTypeLoadError', () => {
  it('inserts the error message', () => {
    expect(formatCkTypeLoadError('Not loaded: {0}', new Error('Access denied'))).toBe('Not loaded: Access denied');
  });

  it('keeps $ patterns of the message literal', () => {
    expect(formatCkTypeLoadError('Not loaded: {0}', new Error("a $& b $1 c $'"))).toBe("Not loaded: a $& b $1 c $'");
  });

  it('puts the message on one line and cuts a long one', () => {
    const text = formatCkTypeLoadError('{0}', new Error(`line 1\n  line 2 ${'x'.repeat(500)}`));
    expect(text.startsWith('line 1 line 2 x')).toBe(true);
    expect(text.length).toBe(MAX_CK_TYPE_LOAD_ERROR_DETAIL_LENGTH + 1);
    expect(text.endsWith('…')).toBe(true);
  });

  it('describes a non-Error value', () => {
    expect(formatCkTypeLoadError('Not loaded: {0}', 'timeout')).toBe('Not loaded: timeout');
  });
});
