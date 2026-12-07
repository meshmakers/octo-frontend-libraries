/** The fields {@link entityDisplayName} reads off an entity row. */
export interface EntityDisplayNameSource {
  rtId: string;
  ckTypeId: string;
  rtDisplayName?: string | null;
  rtWellKnownName?: string | null;
  attributes?: {
    items?: ({ attributeName?: string | null; value?: unknown } | null)[] | null;
  } | null;
}

/**
 * The label of a runtime entity in the runtime browser tree and in its pickers.
 *
 * A computed `rtDisplayName` wins. The backend answers a synthetic `"<ckTypeId>@<rtId>"` for entities without a
 * computed display name; that form counts as absent, and the `name` attribute is used instead (the query has to
 * select `attributes(attributeNames: ["name"])`), then `rtWellKnownName`, and the synthetic form only as the last
 * resort.
 */
export function entityDisplayName(entity: EntityDisplayNameSource): string {
  const fallback = `${entity.ckTypeId}@${entity.rtId}`;
  const computed = entity.rtDisplayName?.trim();
  if (computed && computed !== fallback) {
    return computed;
  }

  const name = entity.attributes?.items
    ?.find((a) => a?.attributeName === 'name')
    ?.value;
  // A name attribute is a scalar, not necessarily a string - a numeric name reads better
  // than the id it would otherwise fall through to.
  if (typeof name === 'string' || typeof name === 'number') {
    const text = String(name).trim();
    if (text !== '') {
      return text;
    }
  }

  return entity.rtWellKnownName?.trim() || fallback;
}
