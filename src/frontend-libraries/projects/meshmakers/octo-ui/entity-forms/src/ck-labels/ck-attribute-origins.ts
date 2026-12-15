import { DestroyRef, InjectionToken, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { TENANT_ID_PROVIDER } from '@meshmakers/octo-services';
import { Apollo } from 'apollo-angular';
import { filter } from 'rxjs';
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

/** Options of {@link createCkAttributeOriginSource}. */
export interface CkAttributeOriginSourceOptions {
  /**
   * Current tenant (read on every lookup; a signal read makes `computed`s follow a tenant switch).
   * The cache is keyed by tenant and type, because a tenant may hold a newer System model than another
   * one. `undefined` while the tenant is not known yet (every lookup answers "loading"). Default: one
   * tenant (`''`).
   */
  tenant?: () => string | null | undefined;
  /** Minimum time before a failed load of a type is tried again (default 10 s). */
  retryAfterMs?: number;
  /** Clock (tests). */
  now?: () => number;
}

/**
 * A signal-backed {@link CkAttributeOriginSource} over a loader of a type's attributes, cached per tenant
 * and type. Each type is loaded once per tenant (deferred to a microtask, never inside the caller's
 * `computed`). A failed load is not cached: lookups answer `null` (humanized names) and the next lookup
 * after `retryAfterMs` loads the type again.
 */
export function createCkAttributeOriginSource(
  load: (rtCkTypeId: string, tenant: string) => Promise<readonly CkAttributeOriginEntry[] | null | undefined>,
  options: CkAttributeOriginSourceOptions = {},
): CkAttributeOriginSource {
  const currentTenant = options.tenant ?? (() => '');
  const retryAfterMs = options.retryAfterMs ?? 10_000;
  const now = options.now ?? (() => Date.now());
  const origins = signal<ReadonlyMap<string, ReadonlyMap<string, string>>>(new Map());
  /** Bumped when a load fails, so readers that saw "loading" read again and get `null`. */
  const failures = signal(0);
  const requested = new Set<string>();
  const failedAt = new Map<string, number>();
  const store = (key: string, entries: readonly CkAttributeOriginEntry[] | null | undefined): void => {
    const byName = new Map<string, string>();
    for (const entry of entries ?? []) {
      const model = attributeModel(entry?.ckAttributeId);
      if (entry?.attributeName && model) {
        byName.set(lowerFirst(entry.attributeName), model);
      }
    }
    failedAt.delete(key);
    origins.update((current) => new Map(current).set(key, byName));
  };
  const fail = (key: string): void => {
    requested.delete(key);
    failedAt.set(key, now());
    failures.update((n) => n + 1);
  };
  return (ckTypeId, attributeName) => {
    const rtCkTypeId = toRtCkTypeId(ckTypeId);
    const name = (attributeName ?? '').trim();
    if (!rtCkTypeId || !name) {
      return null;
    }
    const tenant = currentTenant();
    if (tenant === undefined) {
      return undefined;
    }
    const tenantKey = (tenant ?? '').toLowerCase();
    const key = `${tenantKey}::${rtCkTypeId.toLowerCase()}`;
    const known = origins().get(key);
    if (known) {
      return known.get(lowerFirst(name)) ?? null;
    }
    failures();
    const failed = failedAt.get(key);
    if (failed !== undefined && now() - failed < retryAfterMs) {
      return null;
    }
    if (!requested.has(key)) {
      requested.add(key);
      void Promise.resolve()
        .then(() => load(rtCkTypeId, tenantKey))
        .then((entries) => store(key, entries), () => fail(key));
    }
    return failed !== undefined ? null : undefined;
  };
}

/**
 * The default {@link CkAttributeOriginSource} of a host: the type's attributes from
 * `EntityFormService.getCkType` (cached per tenant, the query the entity forms use), keyed by the
 * tenant of `TENANT_ID_PROVIDER`, read again after every navigation. `null` (no origin lookup,
 * customer types keep humanized names) when the host provides no Apollo client - e.g. in unit
 * tests - so `injectCkLabels()` stays usable without GraphQL.
 */
export function defaultCkAttributeOriginSource(): CkAttributeOriginSource | null {
  if (!inject(Apollo, { optional: true })) {
    return null;
  }
  const forms = inject(EntityFormService);
  const tenantIdProvider = inject(TENANT_ID_PROVIDER, { optional: true });
  const tenant = signal<string | undefined>(tenantIdProvider ? undefined : '');
  if (tenantIdProvider) {
    const refresh = (): void => {
      void Promise.resolve()
        .then(() => tenantIdProvider())
        .then((id) => tenant.set(id ?? ''), () => tenant.set(''));
    };
    refresh();
    inject(Router, { optional: true })?.events
      .pipe(filter((event) => event instanceof NavigationEnd), takeUntilDestroyed(inject(DestroyRef)))
      .subscribe(refresh);
  }
  return createCkAttributeOriginSource(
    async (rtCkTypeId) => {
      const type = await forms.getCkType(rtCkTypeId);
      return type?.attributes.map((a) => ({ attributeName: a.attributeName, ckAttributeId: a.ckAttributeId ?? null })) ?? null;
    },
    { tenant },
  );
}

/**
 * App-wide {@link CkAttributeOriginSource} of the CK labels (`injectCkLabels`). Defaults to
 * {@link defaultCkAttributeOriginSource}; provide `null` to switch the lookup off, or another source.
 */
export const CK_ATTRIBUTE_ORIGIN_SOURCE = new InjectionToken<CkAttributeOriginSource | null>('CK_ATTRIBUTE_ORIGIN_SOURCE', {
  providedIn: 'root',
  factory: defaultCkAttributeOriginSource,
});
