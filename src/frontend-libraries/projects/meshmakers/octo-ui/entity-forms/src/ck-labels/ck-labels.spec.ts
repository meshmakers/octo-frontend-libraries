import { WritableSignal, computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MM_LANGUAGE, MM_TRANSLATE, MmTranslate, MmTranslationTable, lookupMmTable } from '@meshmakers/shared-ui';
import EN from '../../../i18n/en.json';
import DE from '../../../i18n/de.json';
import { humanize } from '../core/entity-form-resolver';
import {
  createCkEntityFormLabelResolver,
  createDefaultEntityFormLabelChain,
  ENTITY_FORM_LABEL_RESOLVER,
  EntityFormLabelRequest,
  localizeEntityForm,
} from '../core/entity-form-labels';
import { ResolvedEntityForm } from '../models/entity-form.models';
import {
  CK_DISPLAY_NAME_SOURCE,
  ckAttributeLabelKey,
  ckEnumValueLabelKey,
  ckModelIdOf,
  createCkLabels,
  createCkValueLabelResolver,
  humanizeCkIdentifier,
  injectCkLabels,
  injectCkValueLabelResolver,
  normalizeCkEnumValue,
  uniqueCkEnumIdOfAttribute,
} from './ck-labels';
import { CK_LABEL_ENUM_ATTRIBUTES, CK_LABEL_MODELS } from './ck-labels.generated';

/** A translate function as `injectMmT` builds it, answering from a table (German) or nothing. */
function translateFrom(table: MmTranslationTable | null): MmTranslate {
  return (key, _params, fallback) => (table ? lookupMmTable(table, key) : undefined) ?? fallback ?? key;
}

const ADAPTER = 'System.Communication/Adapter';
const german = createCkLabels(translateFrom(DE));
const english = createCkLabels(translateFrom(EN));
const noHost = createCkLabels(translateFrom(null));

interface Tree { [key: string]: string | Tree }
const block = (table: unknown, area: 'CK_ATTR' | 'CK_ENUM'): Tree => ((table as { MM: { OCTO_UI: Record<string, Tree> } }).MM.OCTO_UI[area]);
function leaves(tree: Tree, prefix = ''): [string, string][] {
  return Object.entries(tree).flatMap(([k, v]) => (typeof v === 'string' ? [[`${prefix}${k}`, v] as [string, string]] : leaves(v, `${prefix}${k}.`)));
}

describe('CK labels (AB#6168)', () => {
  describe('resolver chain', () => {
    it('translates System CK attribute names and enum values', () => {
      expect(german.attribute(ADAPTER, 'deploymentState')).toBe('Bereitstellungsstatus');
      expect(german.attribute('System.Identity-3.11.0/User-1', 'tenantId')).toBe('Tenant-ID');
      expect(german.enumValue(ADAPTER, 'deploymentState', 'DEPLOYED')).toBe('Bereitgestellt');
      expect(german.enumValue(ADAPTER, 'communicationState', 'Online')).toBe('Online');
      expect(german.enumValue(null, null, 'OUTCOME_UNKNOWN', 'System.Communication/PipelineExecutionFailureKind-1')).toBe('Ergebnis unbekannt');
    });

    it('falls back to the humanized identifier without a host translation (never the raw constant)', () => {
      expect(noHost.attribute(ADAPTER, 'deploymentState')).toBe('Deployment state');
      expect(noHost.enumValue(ADAPTER, 'deploymentState', 'DEPLOYED')).toBe('Deployed');
      expect(noHost.enumValue(ADAPTER, 'pipelineExecutionStatus', 'RESOLVE_FAILED')).toBe('Resolve failed');
    });

    it('humanizes customer and unknown CK models, also when a System model has the same name', () => {
      expect(german.attribute('TestModel/Invoice', 'deploymentState')).toBe('Deployment state');
      expect(german.enumValue('TestModel/Invoice', 'paymentState', 'NOT_PAID')).toBe('Not paid');
      expect(german.attribute(undefined, 'maxConcurrentConnections')).toBe('Max concurrent connections');
      expect(german.attribute('garbage', 'name')).toBe('Name');
      expect(german.enumValue(ADAPTER, 'unknownAttribute', 'RESOLVE_FAILED')).toBe('Resolve failed');
      expect(german.translated({ kind: 'attribute', ckTypeId: 'Test/Thing', attributeName: 'name' })).toBeNull();
    });

    it('keeps the English output identical to the humanizer of the entity forms (except the rt blueprint names)', () => {
      // EN_ATTRIBUTE_OVERRIDES of scripts/ck-labels/de-attributes.mjs (AB#6082 M8, O2).
      const overrides: Record<string, string> = {
        rtBlueprintAppliedAt: 'Blueprint applied at',
        rtBlueprintLocked: 'Blueprint locked',
        rtBlueprintSource: 'Blueprint source',
      };
      for (const [path, text] of leaves(block(EN, 'CK_ATTR'))) {
        const name = path.split('.').pop() as string;
        expect(text, path).toBe(overrides[name] ?? humanize(name));
      }
      expect(english.attribute('System/Entity', 'rtBlueprintSource')).toBe('Blueprint source');
      expect(english.attribute(ADAPTER, 'lastDeploymentErrorTimestamp')).toBe(humanize('lastDeploymentErrorTimestamp'));
    });

    it('labels the runtime meta fields of every type in German and English (AB#6082 M8, O1)', () => {
      expect(german.attribute('TestModel/Invoice', 'rtCreationDateTime')).toBe('Erstellt am');
      expect(german.attribute(ADAPTER, 'rtChangedDateTime')).toBe('Geändert am');
      expect(german.attribute(undefined, 'RtCreatedBy')).toBe('Erstellt von');
      expect(german.attribute(ADAPTER, 'rtWellKnownName')).toBe('Well-known Name');
      expect(german.attribute(ADAPTER, 'rtVersion')).toBe('Version');
      expect(english.attribute('TestModel/Invoice', 'rtCreationDateTime')).toBe('Created at');
      expect(english.attribute(undefined, 'rtWellKnownName')).toBe('Well-known name');
      expect(noHost.attribute(ADAPTER, 'rtCreationDateTime')).toBe('Rt creation date time');
      // Only the meta fields: other rt* names stay humanized.
      expect(german.attribute('TestModel/Invoice', 'rtSomethingElse')).toBe('Rt something else');
    });

    it('asks the CK display-name source first (extension point, empty today) and survives a throwing one', () => {
      const named = createCkLabels(translateFrom(DE), (r) => (r.attributeName === 'deploymentState' ? 'Aus dem Modell' : null));
      expect(named.attribute(ADAPTER, 'deploymentState')).toBe('Aus dem Modell');
      expect(named.attribute(ADAPTER, 'communicationState')).toBe('Kommunikationsstatus');
      const broken = createCkLabels(translateFrom(DE), () => { throw new Error('boom'); });
      expect(broken.attribute(ADAPTER, 'deploymentState')).toBe('Bereitstellungsstatus');
    });

    it('builds keys per model and normalizes ids and enum values', () => {
      expect(ckModelIdOf('System.Communication-4.28.0/Adapter-1')).toBe('System.Communication');
      expect(ckAttributeLabelKey(ADAPTER, 'DeploymentState')).toBe('MM.OCTO_UI.CK_ATTR.System_Communication.deploymentState');
      expect(ckAttributeLabelKey(ADAPTER, 'address.city')).toBeNull();
      expect(ckEnumValueLabelKey({ ckTypeId: ADAPTER, attributeName: 'deploymentState', value: 'Deployed' }))
        .toBe('MM.OCTO_UI.CK_ENUM.System_Communication.DeploymentState.DEPLOYED');
      expect(normalizeCkEnumValue('ResolveFailed')).toBe('RESOLVE_FAILED');
      expect(humanizeCkIdentifier('RESOLVE_FAILED')).toBe('Resolve failed');
    });
  });

  describe('generated map', () => {
    it('has the same keys in en.json and de.json and a German text for every entry', () => {
      for (const area of ['CK_ATTR', 'CK_ENUM'] as const) {
        const en = leaves(block(EN, area));
        const de = new Map(leaves(block(DE, area)));
        expect(en.length).toBeGreaterThan(area === 'CK_ATTR' ? 600 : 100);
        for (const [path] of en) {
          expect(de.get(path), `${area}.${path}`).toBeTruthy();
        }
        expect(de.size).toBe(en.length);
      }
    });

    it('covers every model of the index and every enum an ENUM attribute names', () => {
      const attrs = block(EN, 'CK_ATTR');
      for (const model of CK_LABEL_MODELS) {
        expect(attrs[model.replace(/\./g, '_')], model).toBeDefined();
      }
      for (const [model, index] of Object.entries(CK_LABEL_ENUM_ATTRIBUTES)) {
        for (const [attribute, enumId] of Object.entries(index)) {
          const [enumModel, enumName] = enumId.split('/');
          const enums = block(EN, 'CK_ENUM')[enumModel.replace(/\./g, '_')] as Tree | undefined;
          expect(enums?.[enumName], `${model}.${attribute} -> ${enumId}`).toBeDefined();
        }
      }
    });
  });

  describe('value resolver (MeshBoard tables and charts)', () => {
    const resolver = createCkValueLabelResolver(german);
    const cell = (attribute: string, value: string, extra: { ckTypeId?: string; valueType?: string } = {}) =>
      resolver({ kind: 'tableCell', attribute, value, defaultText: value, ...extra });

    it('translates enum values of System CK types', () => {
      expect(cell('deploymentState', 'DEPLOYED', { ckTypeId: ADAPTER })).toBe('Bereitgestellt');
    });

    it('finds the enum without a type when one System enum uses the attribute name', () => {
      expect(uniqueCkEnumIdOfAttribute('deploymentState')).toBe('System.Communication/DeploymentState');
      expect(cell('deploymentState', 'PAUSED')).toBe('Pausiert');
    });

    it('humanizes ENUM values of other models and leaves other values alone', () => {
      expect(cell('paymentState', 'NOT_PAID', { ckTypeId: 'TestModel/Invoice', valueType: 'ENUM' })).toBe('Not paid');
      expect(cell('name', 'My adapter', { ckTypeId: ADAPTER })).toBeNull();
      expect(cell('deploymentState', '', { ckTypeId: ADAPTER })).toBeNull();
    });

    it('leaves non-enum customer values unchanged when the attribute name matches a System enum (pie, AB#6082)', () => {
      // A pie request carries neither CK type nor value type.
      expect(cell('deploymentState', 'OK')).toBeNull();
      expect(cell('deploymentState', 'SCADA_LINK')).toBeNull();
      expect(cell('deploymentState', 'NOT_A_STATE', { ckTypeId: ADAPTER })).toBeNull();
      expect(createCkValueLabelResolver(english)({ kind: 'pieCategory', attribute: 'deploymentState', value: 'OK', defaultText: 'OK' }))
        .toBeNull();
    });

    describe('column titles (kind columnTitle, AB#6168 F1)', () => {
      const title = (r: typeof resolver, attribute: string, ckTypeId?: string) =>
        r({ kind: 'columnTitle', attribute, value: attribute, defaultText: attribute, ...(ckTypeId ? { ckTypeId } : {}) });

      it('gives the attribute label of the System CK type, not an enum value label', () => {
        expect(title(resolver, 'communicationState', ADAPTER)).toBe('Kommunikationsstatus');
        expect(title(resolver, 'deploymentState', 'System.Communication-4.28.0/Adapter-1')).toBe('Bereitstellungsstatus');
      });

      it('without a type: the label all System models agree on, else none', () => {
        expect(title(resolver, 'configurationState')).toBe('Konfigurationsstatus');
        expect(title(resolver, 'name')).toBe('Name');
        expect(title(resolver, 'notAnAttribute')).toBeNull();
      });

      it('keeps customer attributes, paths and empty names (null)', () => {
        expect(title(resolver, 'communicationState', 'TestModel/Invoice')).toBeNull();
        expect(title(resolver, 'address.city', ADAPTER)).toBeNull();
        expect(title(resolver, '', ADAPTER)).toBeNull();
      });

      it('without a host translation nothing is offered', () => {
        expect(title(createCkValueLabelResolver(noHost), 'communicationState', ADAPTER)).toBeNull();
      });
    });
  });

  describe('entity forms', () => {
    const ck = createCkEntityFormLabelResolver(german);
    const req = (overrides: Partial<EntityFormLabelRequest>): EntityFormLabelRequest =>
      ({ kind: 'field', rtCkTypeId: ADAPTER, key: 'deploymentState', defaultText: 'Deployment state', ...overrides });

    it('translates a field label that is still the humanized attribute name', () => {
      expect(ck(req({}))).toBe('Bereitstellungsstatus');
      expect(ck(req({ kind: 'listColumn' }))).toBe('Bereitstellungsstatus');
    });

    it('keeps labels of the form definition, system fields and associations', () => {
      expect(ck(req({ defaultText: 'Status of the rollout' }))).toBeNull();
      expect(ck(req({ key: 'rtWellKnownName', defaultText: 'Rt well known name' }))).toBeNull();
      expect(ck(req({ key: 'assoc:System_ParentChild', defaultText: 'Parent' }))).toBeNull();
    });

    it('labels a record column by the model of its record, also on a customer type (AB#6082 M7)', () => {
      const column = req({ kind: 'recordColumn', rtCkTypeId: 'TestModel/Report', key: 'sortOrder', defaultText: 'Sort order', attributeName: 'sorting' });
      expect(ck(column)).toBeNull();
      expect(ck({ ...column, ckRecordId: 'System-2.0.0/SortOrderEntry-1' })).toBe('Sortierreihenfolge');
      expect(ck({ ...column, ckRecordId: 'TestModel/Row-1', key: 'flowRate', defaultText: 'Flow rate' })).toBeNull();
    });

    it('labels raw enum options, humanized for other models', () => {
      expect(ck(req({ kind: 'enumOption', key: 'DEPLOYED', defaultText: 'DEPLOYED', attributeName: 'deploymentState' }))).toBe('Bereitgestellt');
      expect(ck(req({ kind: 'enumOption', rtCkTypeId: 'TestModel/Invoice', key: 'NOT_PAID', defaultText: 'NOT_PAID', attributeName: 'paymentState' }))).toBe('Not paid');
      expect(ck(req({ kind: 'enumOption', key: 'DEPLOYED', defaultText: 'Live', attributeName: 'deploymentState' }))).toBeNull();
    });

    it('keeps the CK value name next to a relabelled enum option', () => {
      const model = {
        rtCkTypeId: ADAPTER,
        title: 'Adapter',
        sections: [{ key: 's', title: null, fields: [{
          key: 'deploymentState', kind: 'attribute', attributeName: 'deploymentState', label: 'Deployment state',
          editor: 'enum', enumOptions: [{ key: 2, name: 'DEPLOYED' }],
        }] }],
        listColumns: [],
      } as unknown as ResolvedEntityForm;
      const out = localizeEntityForm(model, createDefaultEntityFormLabelChain(translateFrom(DE), german));
      const field = out.sections[0].fields[0];
      expect(field.label).toBe('Bereitstellungsstatus');
      expect(field.enumOptions).toEqual([{ key: 2, name: 'Bereitgestellt', value: 'DEPLOYED' }]);
    });
  });

  describe('live language switch', () => {
    function setup(extra: unknown[] = []): { lang: WritableSignal<string> } {
      const lang = signal('en');
      TestBed.configureTestingModule({
        providers: [
          ...(extra as never[]),
          { provide: MM_LANGUAGE, useValue: lang },
          { provide: MM_TRANSLATE, useValue: (key: string) => lookupMmTable(lang() === 'de' ? DE : EN, key) },
        ],
      });
      return { lang };
    }

    it('relabels attribute names, enum values and the default entity-form resolver', () => {
      const { lang } = setup();
      const labels = TestBed.runInInjectionContext(() => injectCkLabels());
      const values = TestBed.runInInjectionContext(() => injectCkValueLabelResolver());
      const formResolver = TestBed.inject(ENTITY_FORM_LABEL_RESOLVER);
      const shown = computed(() => [
        labels.attribute(ADAPTER, 'deploymentState'),
        values({ attribute: 'deploymentState', ckTypeId: ADAPTER, value: 'DEPLOYED', defaultText: 'DEPLOYED' }),
        formResolver({ kind: 'enumOption', rtCkTypeId: ADAPTER, key: 'ERROR', defaultText: 'ERROR', attributeName: 'deploymentState' }),
      ]);
      expect(shown()).toEqual(['Deployment state', 'Deployed', 'Error']);
      lang.set('de');
      expect(shown()).toEqual(['Bereitstellungsstatus', 'Bereitgestellt', 'Fehler']);
    });

    it('uses a provided CK display-name source before the map', () => {
      setup([{ provide: CK_DISPLAY_NAME_SOURCE, useValue: () => 'From the CK model' }]);
      const labels = TestBed.runInInjectionContext(() => injectCkLabels());
      expect(labels.attribute(ADAPTER, 'deploymentState')).toBe('From the CK model');
    });
  });
});
