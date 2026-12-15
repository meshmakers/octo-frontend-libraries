import { InjectionToken, inject, signal } from '@angular/core';
import { Apollo } from 'apollo-angular';
import { EntityFormService } from '../services/entity-form.service';

/**
 * Declaring CK model of the attributes of a CK type (AB#6082 M7): a customer type that derives from
 * a System type (`System/Entity`, `System.Communication/Adapter`, …) inherits System attributes such
 * as `name` or `communicationState`. Their CK attribute id (`System.Communication-4.28.0/CommunicationState`)
 * names the model that declares the attribute, so the System label applies, while the customer's own
 * attributes (attribute ids of the customer model) keep their humanized names.
 *
 * Returns the model id of the attribute's CK attribute id (`System.Communication`), `null` when the type
 * has no such attribute or the metadata cannot be loaded, and `undefined` while it is still loading.
 * A source that reads a signal makes `computed`s and templates relabel once the metadata arrives.
 */
export type CkAttributeOriginSource = (ckTypeId: string, attributeName: string) => string | null | undefined;

/** One attribute of a type with its CK attribute id (`System-2.0.0/Name`), as the CK API returns it. */
export interface CkAttributeOriginEntry {
  attributeName: string;
  ckAttributeId?: string | null;
}

/** `System.Communication-4.28.0/Adapter-1` → `System.Communication/Adapter` (the `rtCkId` form); `null` without a model part. */
export function toRtCkTypeId(ckTypeId: string | null | undefined): string | null {
  const id = (ckTypeId ?? '').trim();
  const slash = id.indexOf('/');
  if (slash <= 0) {
    return null;
  }
  const model = id.substring(0, slash).replace(/-\d+(\.\d+)*$/, '');
  const name = id.substring(slash + 1).replace(/-\d+$/, '');
  return name ? `${model}/${name}` : null;
}

const lowerFirst = (name: string): string => name.charAt(0).toLowerCase() + name.slice(1);

/** Model id of a CK attribute id (`System-2.0.0/Name` → `System`); `null` without a model part. */
function attributeModel(ckAttributeId: string | null | undefined): string | null {
  const id = (ckAttributeId ?? '').trim();
  const slash = id.indexOf('/');
  return slash > 0 ? id.substring(0, slash).replace(/-\d+(\.\d+)*$/, '') : null;
}

/**
 * A signal-backed {@link CkAttributeOriginSource} over a loader of a type's attributes. Each type is
 * loaded once (deferred to a microtask, never inside the caller's `computed`); a failed load counts as
 * "no attributes" (`null` for every name), it is not retried.
 */
export function createCkAttributeOriginSource(
  load: (rtCkTypeId: string) => Promise<readonly CkAttributeOriginEntry[] | null | undefined>,
): CkAttributeOriginSource {
  const origins = signal<ReadonlyMap<string, ReadonlyMap<string, string>>>(new Map());
  const requested = new Set<string>();
  const store = (key: string, entries: readonly CkAttributeOriginEntry[] | null | undefined): void => {
    const byName = new Map<string, string>();
    for (const entry of entries ?? []) {
      const model = attributeModel(entry?.ckAttributeId);
      if (entry?.attributeName && model) {
        byName.set(lowerFirst(entry.attributeName), model);
      }
    }
    origins.update((current) => new Map(current).set(key, byName));
  };
  return (ckTypeId, attributeName) => {
    const rtCkTypeId = toRtCkTypeId(ckTypeId);
    const name = (attributeName ?? '').trim();
    if (!rtCkTypeId || !name) {
      return null;
    }
    const key = rtCkTypeId.toLowerCase();
    const known = origins().get(key);
    if (known) {
      return known.get(lowerFirst(name)) ?? null;
    }
    if (!requested.has(key)) {
      requested.add(key);
      void Promise.resolve()
        .then(() => load(rtCkTypeId))
        .then((entries) => store(key, entries), () => store(key, null));
    }
    return undefined;
  };
}

/**
 * The default {@link CkAttributeOriginSource} of a host: the type's attributes from
 * `EntityFormService.getCkType` (cached per tenant, the query the entity forms use). `null` (no origin
 * lookup, customer types keep humanized names) when the host provides no Apollo client — e.g. in unit
 * tests — so `injectCkLabels()` stays usable without GraphQL.
 */
export function defaultCkAttributeOriginSource(): CkAttributeOriginSource | null {
  if (!inject(Apollo, { optional: true })) {
    return null;
  }
  const forms = inject(EntityFormService);
  return createCkAttributeOriginSource(async (rtCkTypeId) => {
    const type = await forms.getCkType(rtCkTypeId);
    return type?.attributes.map((a) => ({ attributeName: a.attributeName, ckAttributeId: a.ckAttributeId ?? null })) ?? null;
  });
}

/**
 * App-wide {@link CkAttributeOriginSource} of the CK labels (`injectCkLabels`). Defaults to
 * {@link defaultCkAttributeOriginSource}; provide `null` to switch the lookup off, or another source.
 */
export const CK_ATTRIBUTE_ORIGIN_SOURCE = new InjectionToken<CkAttributeOriginSource | null>('CK_ATTRIBUTE_ORIGIN_SOURCE', {
  providedIn: 'root',
  factory: defaultCkAttributeOriginSource,
});
