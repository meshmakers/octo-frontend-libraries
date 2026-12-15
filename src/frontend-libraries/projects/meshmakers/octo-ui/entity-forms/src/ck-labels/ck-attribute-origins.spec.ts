import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NavigationEnd, Router } from '@angular/router';
import { Apollo } from 'apollo-angular';
import { Subject } from 'rxjs';
import { TENANT_ID_PROVIDER } from '@meshmakers/octo-services';
import { MM_LANGUAGE, MM_TRANSLATE, MmTranslate, MmTranslationTable, lookupMmTable } from '@meshmakers/shared-ui';
import EN from '../../../i18n/en.json';
import DE from '../../../i18n/de.json';
import { EntityFormService } from '../services/entity-form.service';
import { CkTypeInfo } from '../models/entity-form.models';
import { toCkAttributeInfo } from '../core/ck-metadata';
import { createCkEntityFormLabelResolver } from '../core/entity-form-labels';
import {
  CK_ATTRIBUTE_ORIGIN_SOURCE,
  CkAttributeOriginEntry,
  CkAttributeOriginSource,
  createCkAttributeOriginSource,
  toRtCkTypeId,
} from './ck-attribute-origins';
import { createCkLabels, createCkValueLabelResolver, injectCkLabels, injectCkValueLabelResolver } from './ck-labels';

function translateFrom(table: MmTranslationTable | null): MmTranslate {
  return (key, _params, fallback) => (table ? lookupMmTable(table, key) : undefined) ?? fallback ?? key;
}

/** A customer type deriving from System.Communication/Adapter: inherited System attributes plus its own. */
const PUMP = 'Model.Plant/PumpAdapter';
const PUMP_ATTRIBUTES: CkAttributeOriginEntry[] = [
  { attributeName: 'name', ckAttributeId: 'System-2.0.0/Name' },
  { attributeName: 'communicationState', ckAttributeId: 'System.Communication-4.28.0/CommunicationState' },
  { attributeName: 'deploymentState', ckAttributeId: 'System.Communication-4.28.0/DeploymentState-1' },
  // The customer declares an attribute whose name a System model also uses: it keeps its humanized name.
  { attributeName: 'configurationState', ckAttributeId: 'Model.Plant-1.0.0/ConfigurationState' },
  { attributeName: 'flowRate', ckAttributeId: 'Model.Plant-1.0.0/FlowRate' },
];

/** A synchronous origin source over a fixed attribute list (what the store returns once loaded). */
const loaded: CkAttributeOriginSource = (ckTypeId, attributeName) => {
  if (toRtCkTypeId(ckTypeId) !== PUMP) {
    return null;
  }
  const entry = PUMP_ATTRIBUTES.find((a) => a.attributeName === attributeName);
  const id = entry?.ckAttributeId ?? '';
  return entry ? id.substring(0, id.indexOf('/')).replace(/-\d+(\.\d+)*$/, '') : null;
};

/** Lets the deferred load and its promise chain settle (a macrotask runs after every pending microtask). */
const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

describe('CK labels of inherited System attributes (AB#6082 M7)', () => {
  describe('createCkLabels with an origin source', () => {
    const german = createCkLabels(translateFrom(DE), null, loaded);
    const english = createCkLabels(translateFrom(EN), null, loaded);

    it('labels a System attribute a customer type inherits by its declaring model', () => {
      expect(german.attribute(PUMP, 'name')).toBe('Name');
      expect(german.attribute(PUMP, 'communicationState')).toBe('Kommunikationsstatus');
      expect(german.attribute(`${PUMP}-1`, 'deploymentState')).toBe('Bereitstellungsstatus');
    });

    it('keeps customer-declared attributes humanized, also when a System model has the same name', () => {
      expect(german.attribute(PUMP, 'configurationState')).toBe('Configuration state');
      expect(german.attribute(PUMP, 'flowRate')).toBe('Flow rate');
      expect(german.translated({ kind: 'attribute', ckTypeId: PUMP, attributeName: 'flowRate' })).toBeNull();
    });

    it('finds the System enum of an inherited ENUM attribute (labels and value resolver)', () => {
      expect(german.enumIdOfAttribute?.(PUMP, 'deploymentState')).toBe('System.Communication/DeploymentState');
      expect(german.enumIdOfAttribute?.(PUMP, 'configurationState')).toBeNull();
      expect(german.enumValue(PUMP, 'deploymentState', 'DEPLOYED')).toBe('Bereitgestellt');
      const values = createCkValueLabelResolver(german);
      expect(values({ kind: 'tableCell', ckTypeId: PUMP, attribute: 'deploymentState', value: 'DEPLOYED', valueType: 'ENUM', defaultText: 'DEPLOYED' }))
        .toBe('Bereitgestellt');
      // A pie category of a customer type (no value type) gets the exact System label of the inherited attribute.
      expect(values({ kind: 'pieCategory', ckTypeId: PUMP, attribute: 'deploymentState', value: 'DEPLOYED', defaultText: 'DEPLOYED' }))
        .toBe('Bereitgestellt');
      expect(values({ kind: 'pieCategory', ckTypeId: PUMP, attribute: 'configurationState', value: 'OK', defaultText: 'OK' })).toBeNull();
    });

    it('answers MeshBoard column titles and entity-form fields of a customer type', () => {
      const values = createCkValueLabelResolver(german);
      const title = (attribute: string) => values({ kind: 'columnTitle', ckTypeId: PUMP, attribute, value: attribute, defaultText: attribute });
      expect(title('communicationState')).toBe('Kommunikationsstatus');
      expect(title('flowRate')).toBeNull();
      const form = createCkEntityFormLabelResolver(german);
      expect(form({ kind: 'field', rtCkTypeId: PUMP, key: 'communicationState', defaultText: 'Communication state' })).toBe('Kommunikationsstatus');
    });

    it('keeps the English output identical (the map holds the humanized names)', () => {
      expect(english.attribute(PUMP, 'communicationState')).toBe('Communication state');
      expect(english.enumValue(PUMP, 'deploymentState', 'DEPLOYED')).toBe('Deployed');
    });

    it('asks no origin for System types, names no System model knows, or without a type', () => {
      const asked: string[] = [];
      const spy: CkAttributeOriginSource = (ckTypeId, name) => {
        asked.push(`${ckTypeId}:${name}`);
        return loaded(ckTypeId, name);
      };
      const labels = createCkLabels(translateFrom(DE), null, spy);
      labels.attribute('System.Communication/Adapter', 'communicationState');
      labels.attribute(PUMP, 'flowRate');
      labels.attribute(undefined, 'communicationState');
      labels.enumValue(PUMP, 'flowRate', 'HIGH');
      expect(asked).toEqual([]);
      labels.attribute(PUMP, 'communicationState');
      expect(asked).toEqual([`${PUMP}:communicationState`]);
    });

    it('stays humanized while loading and survives a throwing source', () => {
      const loading = createCkLabels(translateFrom(DE), null, () => undefined);
      expect(loading.attribute(PUMP, 'communicationState')).toBe('Communication state');
      const broken = createCkLabels(translateFrom(DE), null, () => {
        throw new Error('boom');
      });
      expect(broken.attribute(PUMP, 'communicationState')).toBe('Communication state');
      expect(broken.enumValue(PUMP, 'deploymentState', 'DEPLOYED')).toBe('Deployed');
    });
  });

  describe('createCkAttributeOriginSource', () => {
    it('loads each type once, outside the caller, and relabels a computed when the metadata arrives', async () => {
      const load = vi.fn().mockResolvedValue(PUMP_ATTRIBUTES);
      const origins = createCkAttributeOriginSource(load);
      const labels = createCkLabels(translateFrom(DE), null, origins);
      const header = computed(() => labels.attribute(PUMP, 'communicationState'));

      expect(header()).toBe('Communication state');
      expect(load).not.toHaveBeenCalled();
      await flush();
      expect(load).toHaveBeenCalledTimes(1);
      expect(load).toHaveBeenCalledWith(PUMP, '');
      expect(header()).toBe('Kommunikationsstatus');
      expect(origins(`Model.Plant-1.0.0/PumpAdapter-1`, 'flowRate')).toBe('Model.Plant');
      expect(origins(PUMP, 'unknown')).toBeNull();
      expect(load).toHaveBeenCalledTimes(1);
    });

    it('does not cache a failed load: humanized meanwhile, loaded again after the retry delay', async () => {
      let clock = 1_000;
      const load = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(PUMP_ATTRIBUTES);
      const origins = createCkAttributeOriginSource(load, { retryAfterMs: 5_000, now: () => clock });
      const labels = createCkLabels(translateFrom(DE), null, origins);
      const header = computed(() => labels.attribute(PUMP, 'communicationState'));

      expect(origins(PUMP, 'name')).toBeUndefined();
      expect(header()).toBe('Communication state');
      await flush();
      expect(load).toHaveBeenCalledTimes(1);
      // Within the delay: no new request, the System label is not applied.
      expect(origins(PUMP, 'name')).toBeNull();
      await flush();
      expect(load).toHaveBeenCalledTimes(1);

      clock += 5_000;
      expect(origins(PUMP, 'name')).toBeNull();
      await flush();
      expect(load).toHaveBeenCalledTimes(2);
      expect(origins(PUMP, 'name')).toBe('System');
      expect(header()).toBe('Kommunikationsstatus');
    });

    it('keys the cache by tenant: a tenant switch never reuses another tenant\'s answer', async () => {
      const tenant = signal<string | undefined>(undefined);
      // Tenant b holds a newer System that declares flowRate itself; tenant a does not.
      const load = vi.fn((_type: string, t: string) => Promise.resolve(t === 'b'
        ? [...PUMP_ATTRIBUTES.filter((a) => a.attributeName !== 'flowRate'), { attributeName: 'flowRate', ckAttributeId: 'System-3.0.0/FlowRate' }]
        : PUMP_ATTRIBUTES));
      const origins = createCkAttributeOriginSource(load, { tenant });
      const origin = computed(() => origins(PUMP, 'flowRate'));

      // Unknown tenant: loading, nothing requested.
      expect(origin()).toBeUndefined();
      await flush();
      expect(load).not.toHaveBeenCalled();

      tenant.set('A');
      expect(origin()).toBeUndefined();
      await flush();
      expect(load).toHaveBeenLastCalledWith(PUMP, 'a');
      expect(origin()).toBe('Model.Plant');

      tenant.set('b');
      expect(origin()).toBeUndefined();
      await flush();
      expect(load).toHaveBeenLastCalledWith(PUMP, 'b');
      expect(origin()).toBe('System');

      // Back to a: its own cached answer, no new load.
      tenant.set('a');
      expect(origin()).toBe('Model.Plant');
      expect(load).toHaveBeenCalledTimes(2);
    });

    it('stores a load under the tenant it really read, not the tenant of the lookup (AB#6082 M8)', async () => {
      const tenant = signal<string | undefined>('a');
      // The lookup still sees tenant a, but the host has already switched to b when the load runs.
      let calls = 0;
      const load = vi.fn((_type: string, _t: string) => Promise.resolve(++calls === 1
        ? { tenant: 'B', entries: [{ attributeName: 'flowRate', ckAttributeId: 'System-3.0.0/FlowRate' }] }
        : { tenant: 'a', entries: PUMP_ATTRIBUTES }));
      const origins = createCkAttributeOriginSource(load, { tenant });
      const origin = computed(() => origins(PUMP, 'flowRate'));

      expect(origin()).toBeUndefined();
      await flush();
      // Nothing was stored under a: still loading, and a is requested again.
      expect(origin()).toBeUndefined();
      await flush();
      expect(load).toHaveBeenCalledTimes(2);
      expect(origin()).toBe('Model.Plant');

      // b's answer from the first load is cached under b.
      tenant.set('b');
      expect(origin()).toBe('System');
      expect(load).toHaveBeenCalledTimes(2);
    });

    it('discards a load whose tenant changed while it ran and loads again', async () => {
      const tenant = signal<string | undefined>('a');
      let first = true;
      const load = vi.fn(() => {
        const result = first ? { tenant: undefined } : { tenant: 'a', entries: PUMP_ATTRIBUTES };
        first = false;
        return Promise.resolve(result);
      });
      const origins = createCkAttributeOriginSource(load, { tenant });
      const origin = computed(() => origins(PUMP, 'flowRate'));
      expect(origin()).toBeUndefined();
      await flush();
      expect(origin()).toBeUndefined();
      await flush();
      expect(load).toHaveBeenCalledTimes(2);
      expect(origin()).toBe('Model.Plant');
    });

    it('normalizes type ids to the rtCkId form', () => {
      expect(toRtCkTypeId('System.Communication-4.28.0/Adapter-1')).toBe('System.Communication/Adapter');
      expect(toRtCkTypeId('Model.Plant/PumpAdapter')).toBe(PUMP);
      expect(toRtCkTypeId('garbage')).toBeNull();
      expect(toRtCkTypeId(null)).toBeNull();
    });
  });

  describe('CK_ATTRIBUTE_ORIGIN_SOURCE and the live language switch', () => {
    it('is off without an Apollo client (unit tests, hosts without GraphQL)', () => {
      expect(TestBed.inject(CK_ATTRIBUTE_ORIGIN_SOURCE)).toBeNull();
    });

    it('keys the default source by the TENANT_ID_PROVIDER tenant, read again after a navigation', async () => {
      let current = 'tenant-a';
      const events = new Subject<unknown>();
      const getCkType = vi.fn().mockResolvedValue({ attributes: [{ attributeName: 'name', ckAttributeId: 'System-2.0.0/Name' }] });
      TestBed.configureTestingModule({
        providers: [
          { provide: Apollo, useValue: {} },
          { provide: EntityFormService, useValue: { getCkType } },
          { provide: TENANT_ID_PROVIDER, useValue: () => Promise.resolve(current) },
          { provide: Router, useValue: { events } },
        ],
      });
      const origins = TestBed.inject(CK_ATTRIBUTE_ORIGIN_SOURCE) as CkAttributeOriginSource;
      expect(origins(PUMP, 'name')).toBeUndefined();
      await flush();
      expect(origins(PUMP, 'name')).toBeUndefined();
      await flush();
      expect(origins(PUMP, 'name')).toBe('System');
      expect(getCkType).toHaveBeenCalledTimes(1);

      current = 'tenant-b';
      events.next(new NavigationEnd(1, '/tenant-b', '/tenant-b'));
      await flush();
      expect(origins(PUMP, 'name')).toBeUndefined();
      await flush();
      expect(origins(PUMP, 'name')).toBe('System');
      expect(getCkType).toHaveBeenCalledTimes(2);
    });

    it('never files a load under the old tenant when the tenant switches while it runs (AB#6082 M8)', async () => {
      let current = 'tenant-a';
      const getCkType = vi.fn()
        .mockImplementationOnce(async () => {
          // The host navigates to tenant-b while the first load is in flight.
          current = 'tenant-b';
          return { attributes: [{ attributeName: 'name', ckAttributeId: 'System.Bot-1.0.0/Name' }] };
        })
        .mockResolvedValue({ attributes: [{ attributeName: 'name', ckAttributeId: 'System-2.0.0/Name' }] });
      TestBed.configureTestingModule({
        providers: [
          { provide: Apollo, useValue: {} },
          { provide: EntityFormService, useValue: { getCkType } },
          { provide: TENANT_ID_PROVIDER, useValue: () => Promise.resolve(current) },
          { provide: Router, useValue: { events: new Subject<unknown>() } },
        ],
      });
      const origins = TestBed.inject(CK_ATTRIBUTE_ORIGIN_SOURCE) as CkAttributeOriginSource;
      expect(origins(PUMP, 'name')).toBeUndefined();
      await flush();
      // The lookup still sees tenant-a: the load starts for it.
      expect(origins(PUMP, 'name')).toBeUndefined();
      await flush();
      // The tenant changed during the load: discarded (never stored under tenant-a), the signal follows.
      expect(getCkType).toHaveBeenCalledTimes(1);
      expect(origins(PUMP, 'name')).toBeUndefined();
      await flush();
      expect(getCkType).toHaveBeenCalledTimes(2);
      expect(origins(PUMP, 'name')).toBe('System');
      // No load loop: the answer stays cached.
      await flush();
      expect(origins(PUMP, 'name')).toBe('System');
      expect(getCkType).toHaveBeenCalledTimes(2);
    });

    it('maps a rejecting TENANT_ID_PROVIDER to no tenant, so origin loads still succeed (AB#6082 M8)', async () => {
      const getCkType = vi.fn().mockResolvedValue({ attributes: [{ attributeName: 'name', ckAttributeId: 'System-2.0.0/Name' }] });
      TestBed.configureTestingModule({
        providers: [
          { provide: Apollo, useValue: {} },
          { provide: EntityFormService, useValue: { getCkType } },
          { provide: TENANT_ID_PROVIDER, useValue: () => Promise.reject(new Error('no tenant yet')) },
          { provide: Router, useValue: { events: new Subject<unknown>() } },
        ],
      });
      const origins = TestBed.inject(CK_ATTRIBUTE_ORIGIN_SOURCE) as CkAttributeOriginSource;
      expect(origins(PUMP, 'name')).toBeUndefined();
      await flush();
      expect(origins(PUMP, 'name')).toBeUndefined();
      await flush();
      expect(origins(PUMP, 'name')).toBe('System');
      expect(getCkType).toHaveBeenCalledTimes(1);
    });

    it('reads the attribute ids through EntityFormService and follows EN -> DE -> EN', async () => {
      const lang = signal('en');
      const type: CkTypeInfo = {
        rtCkTypeId: PUMP, ckTypeIdFullName: 'Model.Plant-1.0.0/PumpAdapter-1', isAbstract: false,
        ancestors: ['System.Communication/Adapter', 'System/Entity'], associations: [],
        attributes: PUMP_ATTRIBUTES.map((a) => toCkAttributeInfo({
          attributeName: a.attributeName, attributeValueType: 'STRING', isOptional: true, ckAttributeId: { fullName: a.ckAttributeId ?? '' },
        })),
      };
      const getCkType = vi.fn().mockResolvedValue(type);
      TestBed.configureTestingModule({
        providers: [
          { provide: Apollo, useValue: {} },
          { provide: EntityFormService, useValue: { getCkType } },
          { provide: MM_LANGUAGE, useValue: lang },
          { provide: MM_TRANSLATE, useValue: (key: string) => lookupMmTable(lang() === 'de' ? DE : EN, key) },
        ],
      });
      const labels = TestBed.runInInjectionContext(() => injectCkLabels());
      const values = TestBed.runInInjectionContext(() => injectCkValueLabelResolver());
      const shown = computed(() => [
        labels.attribute(PUMP, 'communicationState'),
        values({ kind: 'tableCell', ckTypeId: PUMP, attribute: 'deploymentState', value: 'DEPLOYED', valueType: 'ENUM', defaultText: 'DEPLOYED' }),
        labels.attribute(PUMP, 'flowRate'),
      ]);
      expect(shown()).toEqual(['Communication state', 'Deployed', 'Flow rate']);
      await flush();
      expect(getCkType).toHaveBeenCalledWith(PUMP);
      lang.set('de');
      expect(shown()).toEqual(['Kommunikationsstatus', 'Bereitgestellt', 'Flow rate']);
      lang.set('en');
      expect(shown()).toEqual(['Communication state', 'Deployed', 'Flow rate']);
    });
  });
});
