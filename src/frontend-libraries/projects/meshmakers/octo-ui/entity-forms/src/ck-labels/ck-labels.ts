import { InjectionToken, inject } from '@angular/core';
import { MmTranslate, injectMmT } from '@meshmakers/shared-ui';
import { humanize } from '../core/entity-form-resolver';
import { CK_LABEL_ENUM_ATTRIBUTES, CK_LABEL_MODELS } from './ck-labels.generated';
import { CK_ATTRIBUTE_ORIGIN_SOURCE, CkAttributeOriginSource } from './ck-attribute-origins';

/**
 * Display labels of CK attribute names and enum values (AB#6168).
 *
 * Identifiers stay as they are (queries, change sets, filters keep `deploymentState` / `DEPLOYED`);
 * only the text a person reads changes. The chain for one label:
 *
 * 1. {@link CK_DISPLAY_NAME_SOURCE} — a display name that comes with the CK model itself. Empty
 *    today; the extension point for a later CK YAML `displayName` (it wins over the translation map).
 * 2. The translation map of the System CK models in `octo-ui/i18n` (`MM.OCTO_UI.CK_ATTR` /
 *    `MM.OCTO_UI.CK_ENUM`), read through the host's `MM_TRANSLATE` in the current language.
 * 3. The humanized identifier (`maxConcurrentConnections` → "Max concurrent connections",
 *    `RESOLVE_FAILED` → "Resolve failed") — for customer CK models, unknown models and every
 *    name the map does not hold. Never the raw constant, never an error.
 *
 * Step 2 for a type of a customer (or other unlabelled) model: an attribute the type inherits from a
 * System type (`name`, `communicationState`) is looked up under the model that declares it, as the
 * {@link CkAttributeOriginSource} reports it (AB#6082 M7); the customer's own attributes stay humanized.
 *
 * CK descriptions are not translated: they stay English.
 */

/**
 * Runtime meta fields every runtime entity carries (AB#6082 M8, Ariadne O1). They are no CK attributes, so no
 * `CK_ATTR` label exists; their labels are `MM.OCTO_UI.CK_META.<name>` and apply to every type.
 */
export const CK_RUNTIME_META_FIELDS: readonly string[] = ['rtCreationDateTime', 'rtChangedDateTime', 'rtWellKnownName', 'rtCreatedBy', 'rtVersion'];

/** Prefix of the runtime meta field labels (`MM.OCTO_UI.CK_META.rtCreationDateTime`). */
export const CK_RUNTIME_META_LABELS_I18N_PREFIX = 'MM.OCTO_UI.CK_META';

/** Label key of a runtime meta field (`rtVersion`, also `RtVersion`); `null` for every other name. */
export function ckRuntimeMetaLabelKey(attributeName: string | null | undefined): string | null {
  const name = (attributeName ?? '').trim();
  const key = name.charAt(0).toLowerCase() + name.slice(1);
  return CK_RUNTIME_META_FIELDS.includes(key) ? `${CK_RUNTIME_META_LABELS_I18N_PREFIX}.${key}` : null;
}

/** Prefix of the attribute labels: `MM.OCTO_UI.CK_ATTR.<model id, dots as _>.<camelCase attribute name>`. */
export const CK_ATTRIBUTE_LABELS_I18N_PREFIX = 'MM.OCTO_UI.CK_ATTR';

/** Prefix of the enum value labels: `MM.OCTO_UI.CK_ENUM.<model id, dots as _>.<EnumName>.<VALUE>`. */
export const CK_ENUM_LABELS_I18N_PREFIX = 'MM.OCTO_UI.CK_ENUM';

/** What a {@link CkLabelRequest} asks for: the label of an attribute name or of one enum value. */
export type CkLabelKind = 'attribute' | 'enumValue';

/** One CK label lookup. */
export interface CkLabelRequest {
  kind: CkLabelKind;
  /**
   * The CK type (or record) the attribute belongs to, in any common form: `System.Communication/Adapter`,
   * `System.Communication-4.28.0/Adapter-1`. Selects the model of the label. Unknown = humanized fallback.
   */
  ckTypeId?: string | null;
  /** camelCase attribute name as the CK API returns it (`deploymentState`); for `enumValue` the ENUM attribute. */
  attributeName?: string | null;
  /** `enumValue`: enum id `System.Communication/DeploymentState` (any version suffix); else found from the attribute. */
  ckEnumId?: string | null;
  /** `enumValue`: the value name in any form (`DEPLOYED`, `Deployed`, `ResolveFailed`). */
  value?: string | null;
}

/**
 * Extension point (step 1 of the chain): a display name that the CK model itself provides, e.g. a
 * future CK YAML `displayName` in the language of the host. Return `null`, `undefined` or `''` to
 * pass to the translation map. Not provided today.
 */
export type CkDisplayNameSource = (request: CkLabelRequest) => string | null | undefined;

/** App-wide {@link CkDisplayNameSource}. Not provided = the chain starts with the translation map. */
export const CK_DISPLAY_NAME_SOURCE = new InjectionToken<CkDisplayNameSource>('CK_DISPLAY_NAME_SOURCE');

/** The resolved CK labels in the current language. Every method reads the language (use in `computed`/templates). */
export interface CkLabels {
  /** Label of one attribute or enum value along the chain; the humanized identifier when nothing else is known. */
  label(request: CkLabelRequest): string;
  /** Label of an attribute name of a CK type. */
  attribute(ckTypeId: string | null | undefined, attributeName: string): string;
  /** Label of an enum value of an ENUM attribute of a CK type (or of `ckEnumId` when the caller knows it). */
  enumValue(ckTypeId: string | null | undefined, attributeName: string | null | undefined, value: string, ckEnumId?: string | null): string;
  /** The map entry (or display name) of a request, without the humanized fallback; `null` when there is none. */
  translated(request: CkLabelRequest): string | null;
  /**
   * The System enum id of an ENUM attribute of a type (AB#6082 M7): from the type's own model, else — for a
   * customer type that inherits the attribute from a System type — from the model that declares it.
   * `null` when unknown or still loading.
   */
  enumIdOfAttribute?: (ckTypeId: string | null | undefined, attributeName: string | null | undefined) => string | null;
}

const knownModels = new Set(CK_LABEL_MODELS);

/** `System.Communication-4.28.0/Adapter-1` → `System.Communication`; `null` without a model part. */
export function ckModelIdOf(ckId: string | null | undefined): string | null {
  const id = (ckId ?? '').trim();
  const slash = id.indexOf('/');
  if (slash <= 0) {
    return null;
  }
  return id.substring(0, slash).replace(/-\d+(\.\d+)*$/, '');
}

/** `System.Communication/DeploymentState-1` → `System.Communication/DeploymentState` (no versions). */
export function normalizeCkEnumId(ckEnumId: string | null | undefined): string | null {
  const model = ckModelIdOf(ckEnumId);
  if (!model) {
    return null;
  }
  const name = (ckEnumId as string).trim();
  return `${model}/${name.substring(name.indexOf('/') + 1).replace(/-\d+(\.\d+)*$/, '')}`;
}

/** Enum value name in the GraphQL form the map uses: `ResolveFailed` / `resolve-failed` → `RESOLVE_FAILED`. */
export function normalizeCkEnumValue(value: string): string {
  const v = (value ?? '').trim();
  if (/^[A-Z0-9_]+$/.test(v)) {
    return v;
  }
  return v
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/([A-Z])([A-Z][a-z])/g, '$1_$2')
    .replace(/[\s.-]+/g, '_')
    .toUpperCase();
}

/** The humanized identifier (step 3): `maxConcurrentConnections` → "Max concurrent connections", `RESOLVE_FAILED` → "Resolve failed". */
export function humanizeCkIdentifier(identifier: string | null | undefined): string {
  return identifier ? humanize(identifier) : '';
}

const modelSegment = (model: string): string => model.replace(/\./g, '_');

/**
 * Translation key of an attribute label, or `null` when the model ships no labels (customer and
 * unknown CK models) or the name is no plain attribute name (paths such as `address.city`).
 */
export function ckAttributeLabelKey(ckTypeId: string | null | undefined, attributeName: string | null | undefined): string | null {
  const model = ckModelIdOf(ckTypeId);
  const name = (attributeName ?? '').trim();
  if (!model || !knownModels.has(model) || !/^[A-Za-z][A-Za-z0-9]*$/.test(name)) {
    return null;
  }
  return `${CK_ATTRIBUTE_LABELS_I18N_PREFIX}.${modelSegment(model)}.${name.charAt(0).toLowerCase()}${name.slice(1)}`;
}

/** The enum id of an ENUM attribute of a System CK type (`null` when unknown). */
export function ckEnumIdOfAttribute(ckTypeId: string | null | undefined, attributeName: string | null | undefined): string | null {
  const model = ckModelIdOf(ckTypeId);
  const name = (attributeName ?? '').trim();
  if (!model || !name) {
    return null;
  }
  const index = CK_LABEL_ENUM_ATTRIBUTES[model];
  return index ? (index[name.charAt(0).toLowerCase() + name.slice(1)] ?? null) : null;
}

/**
 * The enum id of an ENUM attribute name when the type is unknown: the one enum all System CK models
 * that have an ENUM attribute of that name agree on, else `null` (ambiguous or unknown name).
 */
export function uniqueCkEnumIdOfAttribute(attributeName: string | null | undefined): string | null {
  const name = (attributeName ?? '').trim();
  if (!name) {
    return null;
  }
  const key = name.charAt(0).toLowerCase() + name.slice(1);
  const ids = new Set(Object.values(CK_LABEL_ENUM_ATTRIBUTES).map((index) => index[key]).filter((id): id is string => !!id));
  return ids.size === 1 ? [...ids][0] : null;
}

/**
 * Translation key of an enum value label, or `null` when the enum belongs to no model with labels.
 * The enum comes from `ckEnumId`, else from the ENUM attribute of the type.
 */
export function ckEnumValueLabelKey(request: Pick<CkLabelRequest, 'ckTypeId' | 'attributeName' | 'ckEnumId' | 'value'>): string | null {
  const enumId = normalizeCkEnumId(request.ckEnumId) ?? ckEnumIdOfAttribute(request.ckTypeId, request.attributeName);
  const model = ckModelIdOf(enumId);
  const value = normalizeCkEnumValue(request.value ?? '');
  if (!enumId || !model || !knownModels.has(model) || !/^[A-Z][A-Z0-9_]*$/.test(value)) {
    return null;
  }
  return `${CK_ENUM_LABELS_I18N_PREFIX}.${modelSegment(model)}.${enumId.substring(enumId.indexOf('/') + 1)}.${value}`;
}

function fromSource(source: CkDisplayNameSource | null | undefined, request: CkLabelRequest): string | null {
  if (!source) {
    return null;
  }
  try {
    const text = source(request);
    return typeof text === 'string' && text !== '' ? text : null;
  } catch {
    // Fail-safe: a broken display-name source must not break a grid or form.
    return null;
  }
}

/** True for a type id whose model ships no labels (customer and unknown CK models): only then the origin is asked. */
function isUnlabelledModel(ckTypeId: string | null | undefined): boolean {
  const model = ckModelIdOf(ckTypeId);
  return !!model && !knownModels.has(model);
}

const isPlainAttributeName = (name: string | null | undefined): name is string => /^[A-Za-z][A-Za-z0-9]*$/.test((name ?? '').trim());

/**
 * {@link CkLabels} over a translate function (the chain above). `t` should read the language signal
 * (`injectMmT()`), so labels follow a language switch. Without a host translation for a key the
 * English text is the humanized identifier — the same text `en.json` holds. `origins` (optional,
 * AB#6082 M7) names the declaring model of an attribute of a customer type, so inherited System
 * attributes get their System label.
 */
export function createCkLabels(t: MmTranslate, source?: CkDisplayNameSource | null, origins?: CkAttributeOriginSource | null): CkLabels {
  const textOf = (key: string | null): string | null => {
    if (!key) {
      return null;
    }
    const text = t(key, null, '');
    return text && text !== key ? text : null;
  };
  /** The labels the System models hold for an attribute name (empty when none has one). */
  const systemTexts = (attributeName: string): Set<string> => {
    const texts = new Set<string>();
    for (const model of CK_LABEL_MODELS) {
      const text = textOf(ckAttributeLabelKey(`${model}/_`, attributeName));
      if (text) {
        texts.add(text);
      }
    }
    return texts;
  };
  /** Declaring model of an attribute of a customer type; `null` without origins, for unknown names and while loading. */
  const originModel = (ckTypeId: string | null | undefined, attributeName: string): string | null => {
    if (!origins || !isUnlabelledModel(ckTypeId)) {
      return null;
    }
    try {
      return origins(ckTypeId as string, attributeName) ?? null;
    } catch {
      // Fail-safe like the display-name source: no origin, humanized label.
      return null;
    }
  };
  const inheritedAttributeText = (ckTypeId: string | null | undefined, attributeName: string | null | undefined): string | null => {
    if (!origins || !isUnlabelledModel(ckTypeId) || !isPlainAttributeName(attributeName)) {
      return null;
    }
    const name = attributeName.trim();
    // No System model knows the name: a customer attribute, no metadata needed.
    const texts = systemTexts(name);
    if (!texts.size) {
      return null;
    }
    const model = originModel(ckTypeId, name);
    if (!model || !knownModels.has(model)) {
      return null;
    }
    // The declaring model's label; an attribute definition used only by another System model's types: the agreed label.
    return textOf(ckAttributeLabelKey(`${model}/_`, name)) ?? (texts.size === 1 ? [...texts][0] : null);
  };
  const enumIdOfAttribute = (ckTypeId: string | null | undefined, attributeName: string | null | undefined): string | null => {
    const own = ckEnumIdOfAttribute(ckTypeId, attributeName);
    if (own || !origins || !isPlainAttributeName(attributeName) || !isUnlabelledModel(ckTypeId)) {
      return own;
    }
    const name = attributeName.trim();
    const key = name.charAt(0).toLowerCase() + name.slice(1);
    // Ask for the origin only when some System model has an ENUM attribute of that name.
    if (!Object.values(CK_LABEL_ENUM_ATTRIBUTES).some((index) => !!index[key])) {
      return null;
    }
    const model = originModel(ckTypeId, name);
    return model ? ckEnumIdOfAttribute(`${model}/_`, name) : null;
  };
  const translated = (request: CkLabelRequest): string | null => {
    const named = fromSource(source, request);
    if (named) {
      return named;
    }
    if (request.kind === 'attribute') {
      return textOf(ckAttributeLabelKey(request.ckTypeId, request.attributeName))
        ?? inheritedAttributeText(request.ckTypeId, request.attributeName)
        ?? textOf(ckRuntimeMetaLabelKey(request.attributeName));
    }
    const direct = textOf(ckEnumValueLabelKey(request));
    if (direct || request.ckEnumId) {
      return direct;
    }
    const inheritedEnumId = enumIdOfAttribute(request.ckTypeId, request.attributeName);
    return inheritedEnumId ? textOf(ckEnumValueLabelKey({ ...request, ckEnumId: inheritedEnumId })) : null;
  };
  const label = (request: CkLabelRequest): string =>
    translated(request) ?? humanizeCkIdentifier(request.kind === 'attribute' ? request.attributeName : request.value);
  return {
    label,
    translated,
    enumIdOfAttribute,
    attribute: (ckTypeId, attributeName) => label({ kind: 'attribute', ckTypeId, attributeName }),
    enumValue: (ckTypeId, attributeName, value, ckEnumId) => label({ kind: 'enumValue', ckTypeId, attributeName, value, ckEnumId }),
  };
}

/**
 * {@link CkLabels} on the shared-ui translation hook (`MM_TRANSLATE`, `MM_LANGUAGE`), the optional
 * {@link CK_DISPLAY_NAME_SOURCE} and the {@link CK_ATTRIBUTE_ORIGIN_SOURCE} (inherited System attributes
 * of customer types; off without an Apollo client). Injection context only.
 */
export function injectCkLabels(): CkLabels {
  return createCkLabels(
    injectMmT(),
    inject(CK_DISPLAY_NAME_SOURCE, { optional: true }),
    inject(CK_ATTRIBUTE_ORIGIN_SOURCE, { optional: true }),
  );
}

/**
 * A value label request in the shape of `@meshmakers/octo-meshboard`'s `MeshBoardLabelRequest`
 * (structurally compatible, so octo-ui needs no MeshBoard dependency).
 */
export interface CkValueLabelRequest {
  kind?: string;
  ckTypeId?: string;
  attribute: string;
  value: string;
  valueType?: string;
  defaultText: string;
}

/** Resolver for enum values in grids and charts; `null` = keep the caller's default text. */
export type CkValueLabelResolver = (request: CkValueLabelRequest) => string | null | undefined;

/**
 * Label of a table column header (MeshBoard `kind: 'columnTitle'`, AB#6168): the translated attribute label of
 * the column's field. With a type its model decides; without one (persistent queries) the one label all System
 * CK models with that attribute agree on. `null` (keep the stored header) for paths, customer attributes and
 * attribute names whose models disagree.
 */
function ckAttributeColumnTitle(labels: CkLabels, ckTypeId: string | undefined, attribute: string): string | null {
  const attributeName = (attribute ?? '').trim();
  if (!attributeName) {
    return null;
  }
  if (ckTypeId) {
    return labels.translated({ kind: 'attribute', ckTypeId, attributeName });
  }
  const texts = new Set<string>();
  for (const model of CK_LABEL_MODELS) {
    const text = labels.translated({ kind: 'attribute', ckTypeId: `${model}/_`, attributeName });
    if (text) {
      texts.add(text);
    }
  }
  return texts.size === 1 ? [...texts][0] : null;
}

/**
 * {@link CkValueLabelResolver} over {@link CkLabels}: a column header request (`kind: 'columnTitle'`) gets the
 * attribute label ({@link ckAttributeColumnTitle}); an enum value of a System CK attribute shows
 * its translated label; any other value of an `ENUM` column (customer CK, unknown type) its
 * humanized name instead of the raw constant. A value without the `ENUM` value type (MeshBoard pie
 * categories, persistent queries) gets only an exact label of the System enum found for its
 * attribute and is otherwise left alone (`null`), so customer values such as `OK` keep their text in
 * every language.
 */
export function createCkValueLabelResolver(labels: CkLabels): CkValueLabelResolver {
  return (request) => {
    if (request.kind === 'columnTitle') {
      return ckAttributeColumnTitle(labels, request.ckTypeId, request.attribute);
    }
    const value = request.value;
    if (value === null || value === undefined || value === '') {
      return null;
    }
    const isEnum = (request.valueType ?? '').toUpperCase() === 'ENUM';
    // Without a type (persistent queries, charts) an attribute name that only one System enum uses still finds it.
    // A customer type's inherited System attribute finds its enum through the declaring model (AB#6082 M7).
    const enumId = request.ckTypeId
      ? (labels.enumIdOfAttribute ?? ckEnumIdOfAttribute)(request.ckTypeId, request.attribute)
      : uniqueCkEnumIdOfAttribute(request.attribute);
    if (!isEnum && !enumId) {
      return null;
    }
    const translated = labels.translated({ kind: 'enumValue', ckTypeId: request.ckTypeId, attributeName: request.attribute, ckEnumId: enumId, value });
    if (translated) {
      return translated;
    }
    return isEnum && /^[A-Z][A-Z0-9_]*$/.test(value) ? humanizeCkIdentifier(value) : null;
  };
}

/**
 * {@link createCkValueLabelResolver} on {@link injectCkLabels} (injection context only). Plugs into
 * MeshBoard with one provider: `{ provide: MESHBOARD_LABEL_RESOLVER, useFactory: injectCkValueLabelResolver }`.
 */
export function injectCkValueLabelResolver(): CkValueLabelResolver {
  return createCkValueLabelResolver(injectCkLabels());
}
