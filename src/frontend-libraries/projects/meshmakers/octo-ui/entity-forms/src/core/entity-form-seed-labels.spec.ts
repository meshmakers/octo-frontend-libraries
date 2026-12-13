import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MM_LANGUAGE, MM_TRANSLATE, MmTranslate, lookupMmTable, MmTranslationTable } from '@meshmakers/shared-ui';
import EN from '../../../i18n/en.json';
import DE from '../../../i18n/de.json';
import { DEFAULT_ENTITY_FORMS_MESSAGES, EntityFormsMessages } from '../entity-forms.messages';
import { ResolvedEntityForm } from '../models/entity-form.models';
import { toCkTypeInfo } from './ck-metadata';
import {
  createDefaultEntityFormLabelResolver,
  ENTITY_FORM_LABEL_RESOLVER,
  ENTITY_FORM_LABELS_I18N_PREFIX,
  EntityFormLabelRequest,
  entityFormSeedLabelId,
  localizeEntityForm,
  localizeEntityListColumns,
} from './entity-form-labels';
import { parseEntityForm } from './entity-form-parser';
import { DEFAULT_GENERATED_SECTION_TITLE, GENERATED_SECTION_KEY, resolveEntityForm } from './entity-form-resolver';
import { DEFAULT_ENTITY_FORM_SEED_LABELS } from './entity-form-seed-labels';
import { attr, ckType, form } from './testing/factories';
import { LIVE_FORM_DEFAULT_ROW, LIVE_FORM_SFTP_ROW, LIVE_SFTP_CK_TYPE } from './testing/live-fixtures';

/** A translate function as `injectMmT` builds it, answering from a table (German) or nothing (English). */
function translateFrom(table: MmTranslationTable | null): MmTranslate {
  return (key, _params, fallback) => (table ? lookupMmTable(table, key) : undefined) ?? fallback ?? key;
}

const german = createDefaultEntityFormLabelResolver(translateFrom(DE));

function request(overrides: Partial<EntityFormLabelRequest>): EntityFormLabelRequest {
  return { kind: 'field', rtCkTypeId: 'System.Communication/SftpConfiguration', formKey: 'form-sftp-configuration', key: 'host', defaultText: 'Host', ...overrides };
}

function texts(model: ResolvedEntityForm): string[] {
  return [
    model.title,
    model.description ?? '',
    ...model.sections.flatMap((s) => [s.title ?? '', s.description ?? '', ...s.fields.flatMap((f) => [f.label, f.help ?? '', f.placeholder ?? ''])]),
    ...model.listColumns.map((c) => c.label),
  ].filter((t) => t !== '');
}

describe('seeded entity-form labels', () => {
  it('en.json mirrors the table key by key, de.json translates every key', () => {
    for (const [id, text] of Object.entries(DEFAULT_ENTITY_FORM_SEED_LABELS)) {
      const key = `${ENTITY_FORM_LABELS_I18N_PREFIX}.${id}`;
      expect(lookupMmTable(EN, key), key).toBe(text);
      expect(lookupMmTable(DE, key), key).toBeTruthy();
    }
    const count = (node: object): number =>
      Object.values(node).reduce((n: number, v) => n + (typeof v === 'string' ? 1 : count(v as object)), 0);
    const enSection = (EN as { MM: { OCTO_UI: { ENTITY_FORM_LABELS: object } } }).MM.OCTO_UI.ENTITY_FORM_LABELS;
    expect(count(enSection)).toBe(Object.keys(DEFAULT_ENTITY_FORM_SEED_LABELS).length);
  });

  it('covers all 26 seeded forms', () => {
    const forms = new Set(Object.keys(DEFAULT_ENTITY_FORM_SEED_LABELS).map((id) => id.split('.')[0]));
    expect(forms.size).toBe(26);
    expect(forms).toContain('form-default');
    expect(forms).toContain('form-data-flow');
  });

  describe('entityFormSeedLabelId', () => {
    it('keys texts by form key, kind and lower-case key', () => {
      expect(entityFormSeedLabelId(request({ key: 'privateKeyPassphrase' }))).toBe('form-sftp-configuration.field.privatekeypassphrase');
      expect(entityFormSeedLabelId(request({ kind: 'formTitle', key: 'form-sftp-configuration' }))).toBe('form-sftp-configuration.formTitle');
      expect(entityFormSeedLabelId(request({ kind: 'section', key: GENERATED_SECTION_KEY }))).toBe('form-sftp-configuration.section.__generated');
    });

    it('has no id without a form key and for enum options and record columns', () => {
      expect(entityFormSeedLabelId(request({ formKey: undefined }))).toBeNull();
      expect(entityFormSeedLabelId(request({ kind: 'enumOption', key: 'Dev' }))).toBeNull();
      expect(entityFormSeedLabelId(request({ kind: 'recordColumn', key: 'key' }))).toBeNull();
    });
  });

  describe('createDefaultEntityFormLabelResolver', () => {
    it('translates a seeded text that is unchanged', () => {
      expect(german(request({}))).toBe('Host');
      expect(german(request({ kind: 'help', defaultText: 'Host name or IP address of the SFTP server.' }))).toBe('Hostname oder IP-Adresse des SFTP-Servers.');
      expect(german(request({ kind: 'formTitle', key: 'form-sftp-configuration', defaultText: 'SFTP configuration' }))).toBe('SFTP-Konfiguration');
    });

    it('translates a list column without a seeded title like its field, while the text is the field text', () => {
      expect(german(request({ kind: 'listColumn', key: 'username', defaultText: 'Username' }))).toBe('Benutzername');
      expect(german(request({ kind: 'listColumn', key: 'username', defaultText: 'User' }))).toBeNull();
      expect(german(request({ kind: 'listColumn', key: 'rtWellKnownName', defaultText: 'Name' }))).toBe('Name');
    });

    it('keeps a text a tenant changed, a form without a seed entry and an unknown form key', () => {
      expect(german(request({ kind: 'help', defaultText: 'Our SFTP host' }))).toBeNull();
      expect(german(request({ key: 'unknownField', defaultText: 'Host' }))).toBeNull();
      expect(german(request({ formKey: 'my-tenant-form' }))).toBeNull();
      expect(german(request({ formKey: undefined }))).toBeNull();
    });

    it('is English without a host translation', () => {
      const english = createDefaultEntityFormLabelResolver(translateFrom(null));
      expect(english(request({ kind: 'help', defaultText: 'Host name or IP address of the SFTP server.' }))).toBe('Host name or IP address of the SFTP server.');
    });

    it('does not read prototype members of the table', () => {
      expect(german(request({ formKey: 'constructor', kind: 'formTitle', defaultText: 'x' }))).toBeNull();
    });
  });

  describe('ENTITY_FORM_LABEL_RESOLVER default', () => {
    it('without a translation hook keeps every text', () => {
      TestBed.configureTestingModule({});
      const resolver = TestBed.inject(ENTITY_FORM_LABEL_RESOLVER);
      expect(resolver(request({ kind: 'help', defaultText: 'Host name or IP address of the SFTP server.' }))).toBe('Host name or IP address of the SFTP server.');
    });

    it('follows the host language', () => {
      const language = signal('en');
      TestBed.configureTestingModule({
        providers: [
          { provide: MM_LANGUAGE, useValue: language.asReadonly() },
          { provide: MM_TRANSLATE, useValue: (key: string) => (language() === 'de' ? lookupMmTable(DE, key) : undefined) },
        ],
      });
      const resolver = TestBed.inject(ENTITY_FORM_LABEL_RESOLVER);
      const help = request({ kind: 'help', defaultText: 'Host name or IP address of the SFTP server.' });
      expect(resolver(help)).toBe('Host name or IP address of the SFTP server.');
      language.set('de');
      expect(resolver(help)).toBe('Hostname oder IP-Adresse des SFTP-Servers.');
    });

    it('a host-provided resolver replaces the default', () => {
      TestBed.configureTestingModule({ providers: [{ provide: ENTITY_FORM_LABEL_RESOLVER, useValue: () => 'host' }] });
      expect(TestBed.inject(ENTITY_FORM_LABEL_RESOLVER)(request({}))).toBe('host');
    });
  });

  describe('with the live seeded forms', () => {
    const sftpType = toCkTypeInfo(LIVE_SFTP_CK_TYPE);
    const defaultForm = parseEntityForm(LIVE_FORM_DEFAULT_ROW)!;
    const sftpForm = parseEntityForm(LIVE_FORM_SFTP_ROW)!;

    it('translates every seeded text of form-sftp-configuration (keys match the resolved field keys)', () => {
      const model = resolveEntityForm(sftpType, [defaultForm, sftpForm]);
      const localized = localizeEntityForm(model, german, DEFAULT_ENTITY_FORMS_MESSAGES);
      const changedEnglish = Object.entries(DEFAULT_ENTITY_FORM_SEED_LABELS)
        .filter(([id, en]) => id.startsWith('form-sftp-configuration.') && lookupMmTable(DE, `${ENTITY_FORM_LABELS_I18N_PREFIX}.${id}`) !== en)
        .map(([, en]) => en);
      const shown = texts(localized);
      expect(localized.title).toBe('SFTP-Konfiguration');
      expect(shown).toContain('Privater Schlüssel');
      expect(shown.filter((t) => changedEnglish.includes(t))).toEqual([]);
      expect(localized.sections.map((s) => s.key)).toEqual(model.sections.map((s) => s.key));
    });

    it('translates the built-in default form like the seeded form-default', () => {
      const type = ckType('Custom/Thing', { attributes: [attr('name'), attr('description')] });
      const builtIn = localizeEntityForm(resolveEntityForm(type, []), german);
      const seeded = localizeEntityForm(resolveEntityForm(type, [defaultForm]), german);
      expect(builtIn.sections.find((s) => s.key === 'general')?.title).toBe('Allgemein');
      expect(builtIn.sections.flatMap((s) => s.fields).find((f) => f.key === 'rtWellKnownName')?.label).toBe('Well-known Name');
      expect(texts(builtIn)).toEqual(texts(seeded));
    });
  });

  describe('library default texts follow the messages', () => {
    const type = ckType('Custom/Thing', { attributes: [attr('name'), attr('extra')] });
    const messages: EntityFormsMessages = {
      ...DEFAULT_ENTITY_FORMS_MESSAGES,
      columnWellKnownName: 'Technischer Name',
      columnChanged: 'Geändert',
      columnCreated: 'Erstellt',
      columnName: 'Bezeichnung',
      furtherAttributes: 'Weitere Attribute',
    };

    it('relabels system fields, derived list columns and the generated section', () => {
      const model = resolveEntityForm(type, [form('Custom/Thing', {
        isTenantForm: true,
        generateRemainingFields: true,
        sections: [{ key: 'main', title: 'Main', order: 0 }],
        fields: [
          { attributePath: 'rtWellKnownName', sectionKey: 'main', order: 0 },
          { attributePath: 'rtCreationDateTime', sectionKey: 'main', order: 1 },
          { attributePath: 'rtChangedDateTime', sectionKey: 'main', order: 2, label: 'Last edit' },
        ],
        listColumns: [],
      })]);
      expect(model.sections.find((s) => s.key === GENERATED_SECTION_KEY)?.title).toBe(DEFAULT_GENERATED_SECTION_TITLE);
      const localized = localizeEntityForm(model, null, messages);
      const labels = localized.sections.flatMap((s) => s.fields).map((f) => [f.key, f.label]);
      expect(labels).toEqual(expect.arrayContaining([
        ['rtWellKnownName', 'Technischer Name'],
        ['rtCreationDateTime', 'Erstellt'],
        ['rtChangedDateTime', 'Last edit'], // a label of the form definition stays
      ]));
      expect(localized.sections.find((s) => s.key === GENERATED_SECTION_KEY)?.title).toBe('Weitere Attribute');
      expect(localizeEntityListColumns(model, null, messages).map((c) => [c.field, c.label])).toEqual(expect.arrayContaining([
        ['rtWellKnownName', 'Technischer Name'],
        ['name', 'Bezeichnung'],
        ['rtChangedDateTime', 'Geändert'],
      ]));
    });

    it('returns the model unchanged without a resolver and messages', () => {
      const model = resolveEntityForm(type, []);
      expect(localizeEntityForm(model, null)).toBe(model);
      expect(localizeEntityListColumns(model, undefined)).toBe(model.listColumns);
    });
  });
});
