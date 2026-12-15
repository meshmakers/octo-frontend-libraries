import { signal } from '@angular/core';
import { MmTranslate, lookupMmTable } from '@meshmakers/shared-ui';
import EN from '../../../../i18n/en.json';
import DE from '../../../../i18n/de.json';
import type { CkAttributeInfo } from '../../models/entity-form.models';
import { createCkLabels } from '../../ck-labels/ck-labels';
import {
  buildRecordFieldModels,
  buildRow,
  formatRecordCell,
  formatRecordSecretCell,
  fromControlValue,
  humanizeAttributeName,
  RecordLabelContext,
  recordAttributeLabel,
  recordCellTitle,
  recordEnumOptions,
  recordFieldEditor,
  toControlValue
} from './entity-form-record-row';

function attr(attributeName: string, valueType: string, extra: Partial<CkAttributeInfo> = {}): CkAttributeInfo {
  // isOptional false on purpose: the CK API reports it for every record attribute.
  return { attributeName, valueType, isOptional: false, defaultValues: [], secret: false, ...extra };
}

describe('entity-form-record-row helpers', () => {
  it('maps every value type to the auto editor', () => {
    expect(recordFieldEditor('STRING')).toBe('text');
    for (const t of ['INT', 'INTEGER', 'INT_64', 'INTEGER_64', 'DOUBLE']) {
      expect(recordFieldEditor(t)).toBe('number');
    }
    expect(recordFieldEditor('BOOLEAN')).toBe('toggle');
    expect(recordFieldEditor('DATE_TIME')).toBe('datetime');
    expect(recordFieldEditor('DATE_TIME_OFFSET')).toBe('datetime');
    expect(recordFieldEditor('ENUM')).toBe('enum');
    for (const t of ['STRING_ARRAY', 'INT_ARRAY', 'INTEGER_ARRAY']) {
      expect(recordFieldEditor(t)).toBe('chips');
    }
    expect(recordFieldEditor('RECORD')).toBe('nested');
    expect(recordFieldEditor('RECORD_ARRAY')).toBe('nested');
    for (const t of ['BINARY', 'BINARY_LINKED', 'GEOSPATIAL_POINT', 'TIME_SPAN']) {
      expect(recordFieldEditor(t)).toBe('unsupported');
    }
  });

  it('builds field models: nested records and unsupported types are read-only, nothing is required', () => {
    const fields = buildRecordFieldModels([
      attr('key', 'STRING'),
      attr('children', 'RECORD_ARRAY', { ckRecordId: 'X/Child-1' }),
      attr('blob', 'BINARY'),
      attr('kind', 'ENUM', { enumOptions: [{ key: 0, name: 'A' }] }),
      attr('ids', 'INT_ARRAY')
    ]);
    expect(fields.map(f => [f.attributeName, f.editor, f.readOnly])).toEqual([
      ['key', 'text', false],
      ['children', 'nested', true],
      ['blob', 'unsupported', true],
      ['kind', 'enum', false],
      ['ids', 'chips', false]
    ]);
    expect(fields.some(f => 'required' in f)).toBe(false);
    expect(fields[3].enumOptions).toEqual([{ key: 0, name: 'A' }]);
    expect(fields[4].numericChips).toBe(true);
  });

  it('humanizes camelCase names', () => {
    expect(humanizeAttributeName('privateKeyPassphrase')).toBe('Private key passphrase');
    expect(humanizeAttributeName('order')).toBe('Order');
  });

  it('converts stored values to control values', () => {
    const [date, en, chips, num, flag] = buildRecordFieldModels([
      attr('at', 'DATE_TIME'),
      attr('kind', 'ENUM', { enumOptions: [{ key: 0, name: 'Alpha' }, { key: 1, name: 'Beta' }] }),
      attr('tags', 'STRING_ARRAY'),
      attr('order', 'INT'),
      attr('on', 'BOOLEAN')
    ]);
    expect(toControlValue(date, '2026-10-05T10:00:00.000Z')).toEqual(new Date('2026-10-05T10:00:00.000Z'));
    expect(toControlValue(en, 'beta')).toBe(1);
    expect(toControlValue(en, 0)).toBe(0);
    expect(toControlValue(chips, undefined)).toEqual([]);
    expect(toControlValue(num, '3')).toBe(3);
    expect(toControlValue(flag, 'true')).toBe(true);
  });

  it('converts control values back to the flat form-dict value (Date stays a Date); empty means "drop the key"', () => {
    const [date, chips, ints, text] = buildRecordFieldModels([
      attr('at', 'DATE_TIME'), attr('tags', 'STRING_ARRAY'), attr('ids', 'INTEGER_ARRAY'), attr('key', 'STRING')
    ]);
    expect(fromControlValue(date, new Date('2026-10-05T10:00:00.000Z'))).toEqual(new Date('2026-10-05T10:00:00.000Z'));
    expect(fromControlValue(chips, ['a', 'b'])).toEqual(['a', 'b']);
    expect(fromControlValue(ints, ['1', 'x', '3'])).toEqual([1, 3]);
    expect(fromControlValue(text, '')).toBeUndefined();
    expect(fromControlValue(chips, [])).toBeUndefined();
  });

  it('buildRow keeps read-only and unknown keys, updates editable ones and removes emptied ones', () => {
    const fields = buildRecordFieldModels([attr('key', 'STRING'), attr('title', 'STRING'), attr('children', 'RECORD_ARRAY')]);
    const original = { key: 'a', title: 'Old', children: [{ x: 1 }], legacy: 'kept' };
    const row = buildRow(fields, original, { key: 'b', title: '' });
    expect(row).toEqual({ key: 'b', children: [{ x: 1 }], legacy: 'kept' });
    expect(original.title).toBe('Old');
  });

  it('formats cells', () => {
    expect(formatRecordCell(null)).toBe('');
    expect(formatRecordCell(['a', 'b'])).toBe('a, b');
    expect(formatRecordCell([{ a: 1 }, { a: 2 }])).toBe('[2]');
    expect(formatRecordCell({ a: 1 })).toBe('{…}');
    expect(formatRecordCell(1, [{ key: 1, name: 'One' }])).toBe('One');
    expect(formatRecordCell(true)).toBe('true');
  });

  describe('SECRET members', () => {
    const labels = { set: 'Set', setAt: 'Set · set at {setAt}', notSet: 'Not set', keyMissing: 'Key missing — re-enter' };
    const secret = buildRecordFieldModels([attr('key', 'STRING'), attr('token', 'SECRET')])[1];

    it('use the write-only secret editor (editable, never prefilled)', () => {
      expect(recordFieldEditor('SECRET')).toBe('secret');
      expect(secret.readOnly).toBe(false);
      expect(toControlValue(secret, { isSet: true, keyMissing: false, setAt: null })).toBeNull();
      expect(toControlValue(secret, 'typed earlier')).toBe('typed earlier');
    });

    it('buildRow keeps the stored state when empty and takes a typed value', () => {
      const state = { isSet: true, keyMissing: false, setAt: null };
      const fields = buildRecordFieldModels([attr('key', 'STRING'), attr('token', 'SECRET')]);
      expect(buildRow(fields, { key: 'a', token: state }, { key: 'a', token: '' })).toEqual({ key: 'a', token: state });
      expect(buildRow(fields, { key: 'a', token: state }, { key: 'a', token: 'new' })).toEqual({ key: 'a', token: 'new' });
      expect(buildRow(fields, { key: 'a', token: 'typed' }, { key: 'a', token: null })).toEqual({ key: 'a' });
    });

    it('cells show the shared status wording, a typed value only as "new value"', () => {
      expect(formatRecordSecretCell({ isSet: true }, labels, 'New')).toBe('Set');
      expect(formatRecordSecretCell(undefined, labels, 'New')).toBe('Not set');
      expect(formatRecordSecretCell({ isSet: false, keyMissing: true }, labels, 'New')).toBe('Key missing — re-enter');
      expect(formatRecordSecretCell('s3cr3t', labels, 'New')).toBe('New');
    });
  });
});

describe('entity-form-record-row CK labels (AB#6082 M7)', () => {
  const lang = signal<'en' | 'de'>('de');
  const translate: MmTranslate = (key, _params, fallback) => lookupMmTable(lang() === 'de' ? DE : EN, key) ?? fallback ?? key;
  const context: RecordLabelContext = { labels: createCkLabels(translate), ckRecordId: 'System-2.0.0/SortOrderEntry-1' };
  const customer: RecordLabelContext = { labels: createCkLabels(translate), ckRecordId: 'Model.Plant/Row-1' };

  beforeEach(() => lang.set('de'));

  it('labels System record sub-attributes in the current language, keeps the English wording of the editor', () => {
    expect(recordAttributeLabel('sortOrder', context)).toBe('Sortierreihenfolge');
    expect(recordAttributeLabel('attributePath', context)).toBe('Attributpfad');
    lang.set('en');
    expect(recordAttributeLabel('sortOrder', context)).toBe(humanizeAttributeName('sortOrder'));
    lang.set('de');
    expect(recordAttributeLabel('sortOrder', context)).toBe('Sortierreihenfolge');
  });

  it('keeps customer record attributes and works without labels', () => {
    expect(recordAttributeLabel('flowRate', customer)).toBe('Flow rate');
    expect(recordAttributeLabel('sortOrder')).toBe('Sort order');
  });

  it('labels enum options and keeps the CK value name; customer values are humanized, never raw', () => {
    const options = [{ key: 0, name: 'ASCENDING' }, { key: 1, name: 'DESCENDING' }];
    expect(recordEnumOptions(options, 'sortOrder', context)).toEqual([
      { key: 0, name: 'Aufsteigend', value: 'ASCENDING' }, { key: 1, name: 'Absteigend', value: 'DESCENDING' },
    ]);
    expect(recordEnumOptions([{ key: 0, name: 'NOT_PAID' }], 'payment', customer)).toEqual([{ key: 0, name: 'Not paid', value: 'NOT_PAID' }]);
    expect(recordEnumOptions(options, 'sortOrder')).toEqual(options);
    lang.set('en');
    expect(recordEnumOptions(options, 'sortOrder', context)[0]).toEqual({ key: 0, name: 'Ascending', value: 'ASCENDING' });
  });

  it('builds labelled field models; a stored value name still selects its option', () => {
    const [field] = buildRecordFieldModels([attr('sortOrder', 'ENUM', { enumOptions: [{ key: 0, name: 'ASCENDING' }, { key: 1, name: 'DESCENDING' }] })], context);
    expect(field.label).toBe('Sortierreihenfolge');
    expect(field.enumOptions?.map(o => o.name)).toEqual(['Aufsteigend', 'Absteigend']);
    expect(toControlValue(field, 'DESCENDING')).toBe(1);
    expect(toControlValue(field, 'Absteigend')).toBe(1);
  });

  it('cells show the enum label (numeric key or value name) with the CK value name as tooltip', () => {
    const options = recordEnumOptions([{ key: 0, name: 'ASCENDING' }, { key: 2, name: 'DEFAULT' }], 'sortOrder', context);
    expect(formatRecordCell(0, options)).toBe('Aufsteigend');
    expect(formatRecordCell('ascending', options)).toBe('Aufsteigend');
    expect(formatRecordCell('OTHER', options)).toBe('OTHER');
    expect(recordCellTitle(0, options)).toBe('ASCENDING');
    expect(recordCellTitle('DEFAULT', options)).toBe('DEFAULT');
    expect(recordCellTitle('OTHER', options)).toBeNull();
    expect(recordCellTitle('x', undefined)).toBeNull();
    expect(recordCellTitle(0, [{ key: 0, name: 'Same' }])).toBeNull();
  });
});
