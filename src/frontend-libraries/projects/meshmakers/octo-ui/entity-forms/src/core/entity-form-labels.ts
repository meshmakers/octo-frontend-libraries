import { InjectionToken } from '@angular/core';
import { MmTranslate, injectMmT } from '@meshmakers/shared-ui';
import { DEFAULT_ENTITY_FORMS_MESSAGES, EntityFormsMessages } from '../entity-forms.messages';
import {
  CkAttributeInfo,
  ResolvedEntityForm,
  ResolvedField,
  ResolvedListColumn,
  ResolvedSection,
} from '../models/entity-form.models';
import { DEFAULT_GENERATED_SECTION_TITLE, GENERATED_SECTION_KEY, SYSTEM_DEFAULT_LABEL_MESSAGES, humanize } from './entity-form-resolver';
import { CkLabels, injectCkLabels } from '../ck-labels/ck-labels';
import { DEFAULT_ENTITY_FORM_SEED_LABELS } from './entity-form-seed-labels';

/**
 * What a label belongs to (AB#5623):
 * - `formTitle` / `formDescription` — the form's name and description (`key` = the form key, else
 *   the runtime CK type id);
 * - `section` / `sectionDescription` — a section title / description (`key` = section key);
 * - `field` / `help` / `placeholder` — a field's label, help text and placeholder
 *   (`key` = the field key: camelCase attribute name, `rtWellKnownName` or `assoc:<role>`);
 * - `listColumn` — a list column title (`key` = the column field);
 * - `recordColumn` — a column of a record grid (`key` = the record sub-attribute path,
 *   `attributeName` = the record attribute);
 * - `enumOption` — the display text of an enum value (`key` = the enum value name, `enumKey` = its
 *   numeric key, `attributeName` = the ENUM attribute).
 */
export type EntityFormLabelKind =
  | 'formTitle'
  | 'formDescription'
  | 'section'
  | 'sectionDescription'
  | 'field'
  | 'help'
  | 'placeholder'
  | 'listColumn'
  | 'recordColumn'
  | 'enumOption';

/** One label lookup of {@link EntityFormLabelResolver}. */
export interface EntityFormLabelRequest {
  kind: EntityFormLabelKind;
  /**
   * Runtime CK type the label belongs to (`Basic.Accounting/BankAccount`). For enum options of a
   * reference display attribute this is the reference target type.
   */
  rtCkTypeId: string;
  /** Well-known name (else rtId) of the form definition, when the form came from one. */
  formKey?: string;
  /** See {@link EntityFormLabelKind}. */
  key: string;
  /** The attribute an `enumOption` / `recordColumn` belongs to (camelCase). */
  attributeName?: string;
  /**
   * `recordColumn` (AB#6082 M7): the CK record of the record attribute (`System.UI-2.7.0/EntityFormSection-1`),
   * whose model holds the label of the sub-attribute.
   */
  ckRecordId?: string;
  /** Numeric key of an `enumOption`. */
  enumKey?: number;
  /** The text shown without a resolver (form definition text, else derived from the CK model). */
  defaultText: string;
}

/**
 * Host hook that translates the texts of an entity form (AB#5623): field labels, help texts,
 * placeholders, section titles, form title, list column titles, record columns and enum option
 * texts. Return `null`, `undefined` or `''` to keep {@link EntityFormLabelRequest.defaultText}.
 *
 * The resolver is called inside Angular `computed`s: when it reads a signal (e.g. the current
 * language), the forms re-render on a change of that signal. A resolver that reads no signal is
 * evaluated once per model; pass a new function to the `labelResolver` input to refresh it.
 * A language change never rebuilds the form controls, so unsaved edits are kept.
 *
 * Fixed UI texts (buttons, notifications, validation messages) are translated with the `messages`
 * input ({@link EntityFormsMessages}), not with this hook.
 */
export type EntityFormLabelResolver = (request: EntityFormLabelRequest) => string | null | undefined;

/** Prefix of the translation keys of the seeded form texts in `octo-ui/i18n/*.json`. */
export const ENTITY_FORM_LABELS_I18N_PREFIX = 'MM.OCTO_UI.ENTITY_FORM_LABELS';

/**
 * Id of a label in {@link DEFAULT_ENTITY_FORM_SEED_LABELS}: `<formKey>.formTitle`,
 * `<formKey>.formDescription`, else `<formKey>.<kind>.<key in lower case>` (field and column keys
 * are compared case-insensitively). `null` without a form key and for enum options and record
 * columns (the seeded forms define none).
 */
export function entityFormSeedLabelId(request: EntityFormLabelRequest): string | null {
  if (!request.formKey) {
    return null;
  }
  switch (request.kind) {
    case 'formTitle':
    case 'formDescription':
      return `${request.formKey}.${request.kind}`;
    case 'enumOption':
    case 'recordColumn':
      return null;
    default:
      return `${request.formKey}.${request.kind}.${request.key.toLowerCase()}`;
  }
}

/**
 * The language-aware default {@link EntityFormLabelResolver}: it translates the texts of the forms
 * platform-services seeds (`form-default`, the connection, AI, tenant and runtime-object forms) by
 * their form key, under `MM.OCTO_UI.ENTITY_FORM_LABELS.<id>` ({@link entityFormSeedLabelId}).
 *
 * A text is translated only while it is still exactly the seeded English text: a tenant that
 * edited a seeded form, a tenant form of its own and a derived type's title keep their wording.
 * Every other text is left to the next step (`null`). The host's translation of a key wins over
 * the package translation, the English seed text is the fallback.
 */
export function createDefaultEntityFormLabelResolver(t: MmTranslate): EntityFormLabelResolver {
  return (request) => {
    const id = entityFormSeedLabelId(request);
    // A list column without a seeded title of its own shows the text of its field: translate it like the field.
    const ids = id && request.kind === 'listColumn' ? [id, entityFormSeedLabelId({ ...request, kind: 'field' })] : [id];
    for (const candidate of ids) {
      if (candidate && Object.prototype.hasOwnProperty.call(DEFAULT_ENTITY_FORM_SEED_LABELS, candidate)
        && DEFAULT_ENTITY_FORM_SEED_LABELS[candidate] === request.defaultText) {
        return t(`${ENTITY_FORM_LABELS_I18N_PREFIX}.${candidate}`, null, request.defaultText);
      }
    }
    return null;
  };
}

/**
 * {@link EntityFormLabelResolver} for the CK-derived texts of a form (AB#6168), over {@link CkLabels}:
 * - a field, list column or record column whose text is still the humanized attribute name (no
 *   label in the form definition) shows the attribute label of the System CK models in the current
 *   language; a customer or unknown CK keeps the humanized name;
 * - an enum option whose text is still the CK value name shows its label — the translated one, else
 *   the humanized name (`RESOLVE_FAILED` → "Resolve failed"), never the raw constant.
 * Texts a form definition or an earlier resolver set are left alone (`null`).
 */
export function createCkEntityFormLabelResolver(labels: CkLabels): EntityFormLabelResolver {
  return (request) => {
    switch (request.kind) {
      case 'field':
      case 'listColumn':
      case 'recordColumn': {
        const name = request.key;
        if (SYSTEM_FIELD_KEYS.has(name) || name.includes(':') || name.includes('.') || request.defaultText !== humanize(name)) {
          return null;
        }
        // A record column belongs to the record's model first (a customer type can hold a System record).
        return (request.kind === 'recordColumn' && request.ckRecordId
          ? labels.translated({ kind: 'attribute', ckTypeId: request.ckRecordId, attributeName: name })
          : null) ?? labels.translated({ kind: 'attribute', ckTypeId: request.rtCkTypeId, attributeName: name });
      }
      case 'enumOption':
        if (request.defaultText !== request.key) {
          return null;
        }
        return labels.enumValue(request.rtCkTypeId, request.attributeName, request.key);
      default:
        return null;
    }
  };
}

/** Field keys of the system properties: their labels come from the entity-form messages, not the CK model. */
const SYSTEM_FIELD_KEYS = new Set(['rtWellKnownName', 'rtId', 'ckTypeId', 'rtCreationDateTime', 'rtChangedDateTime']);

/**
 * The default chain of the entity forms: the seeded form texts
 * ({@link createDefaultEntityFormLabelResolver}), then the CK attribute and enum labels
 * ({@link createCkEntityFormLabelResolver}).
 */
export function createDefaultEntityFormLabelChain(t: MmTranslate, labels: CkLabels): EntityFormLabelResolver {
  const seeded = createDefaultEntityFormLabelResolver(t);
  const ck = createCkEntityFormLabelResolver(labels);
  return (request) => seeded(request) ?? ck(request);
}

/**
 * {@link createDefaultEntityFormLabelChain} on the shared-ui translation hook (`MM_TRANSLATE`,
 * `MM_LANGUAGE`; injection context only). It reads the language signal, so forms relabel on a
 * language switch. A host resolver can fall back to it:
 * `const seeded = injectDefaultEntityFormLabelResolver(); return (r) => mine(r) ?? seeded(r);`
 */
export function injectDefaultEntityFormLabelResolver(): EntityFormLabelResolver {
  const t = injectMmT();
  return createDefaultEntityFormLabelChain(t, injectCkLabels());
}

/**
 * App-wide {@link EntityFormLabelResolver} for `mm-entity-form`, `mm-entity-list` and
 * `mm-entity-page`. Their `labelResolver` input wins over this token. Not provided = the
 * language-aware default ({@link injectDefaultEntityFormLabelResolver}): the seeded forms follow
 * the host language, CK attribute names and enum values of the System CK models show their labels
 * (AB#6168; enum values of other models their humanized name), every other text of the form
 * definition is shown unchanged; a host without a translation hook sees the English texts.
 */
export const ENTITY_FORM_LABEL_RESOLVER = new InjectionToken<EntityFormLabelResolver>('ENTITY_FORM_LABEL_RESOLVER', {
  providedIn: 'root',
  factory: injectDefaultEntityFormLabelResolver,
});

/** Resolvers that already threw (warned once each, not once per label). */
const failedResolvers = new WeakSet<EntityFormLabelResolver>();

/**
 * Resolves one label; falls back to the default text when there is no resolver, no translation,
 * or the resolver throws (logged once per resolver with `console.warn`).
 */
export function resolveEntityFormLabel(
  resolver: EntityFormLabelResolver | null | undefined,
  request: EntityFormLabelRequest,
): string {
  if (!resolver) {
    return request.defaultText;
  }
  let text: string | null | undefined;
  try {
    text = resolver(request);
  } catch (error) {
    if (!failedResolvers.has(resolver)) {
      failedResolvers.add(resolver);
      console.warn('entity-forms: the label resolver threw; showing the default texts', error);
    }
    return request.defaultText;
  }
  return typeof text === 'string' && text !== '' ? text : request.defaultText;
}

interface LabelContext {
  resolver: EntityFormLabelResolver | null;
  rtCkTypeId: string;
  formKey?: string;
  messages?: EntityFormsMessages | null;
}

function contextOf(
  model: ResolvedEntityForm,
  resolver: EntityFormLabelResolver | null | undefined,
  messages?: EntityFormsMessages | null,
): LabelContext {
  const formKey = model.formWellKnownName ?? model.formRtId;
  return { resolver: resolver ?? null, rtCkTypeId: model.rtCkTypeId, ...(formKey ? { formKey } : {}), messages };
}

function label(ctx: LabelContext, kind: EntityFormLabelKind, key: string, defaultText: string, extra: Partial<EntityFormLabelRequest> = {}): string {
  return resolveEntityFormLabel(ctx.resolver, {
    kind,
    rtCkTypeId: ctx.rtCkTypeId,
    ...(ctx.formKey ? { formKey: ctx.formKey } : {}),
    key,
    defaultText,
    ...extra,
  });
}

/**
 * The default label of a system property (or of the derived `name` column) in the current
 * messages: a text that is still the English default of its message (`columnWellKnownName`,
 * `columnCreated`, `columnChanged`, `columnName`) shows the message of the host's language or its
 * override. Any other text (a label of the form definition) stays.
 */
function systemDefaultText(ctx: LabelContext, key: string, text: string): string {
  const member = ctx.messages ? SYSTEM_DEFAULT_LABEL_MESSAGES[key] : undefined;
  return member && ctx.messages && text === DEFAULT_ENTITY_FORMS_MESSAGES[member] ? (ctx.messages[member] as string) : text;
}

function localizeEnumOptions(
  ctx: LabelContext,
  attributeName: string | undefined,
  options: { key: number; name: string; value?: string }[] | undefined,
): { key: number; name: string; value?: string }[] | undefined {
  if (!options) {
    return options;
  }
  return options.map((o) => {
    const value = o.value ?? o.name;
    const name = label(ctx, 'enumOption', value, o.name, { enumKey: o.key, ...(attributeName ? { attributeName } : {}) });
    // Keep the CK value name next to a changed display text: name matching and the tooltip use it (AB#6168).
    return name === value ? { key: o.key, name } : { key: o.key, name, value };
  });
}

function localizeAttributeInfo(ctx: LabelContext, info: CkAttributeInfo[] | undefined): CkAttributeInfo[] | undefined {
  if (!info) {
    return info;
  }
  return info.map((a) => (a.enumOptions?.length
    ? { ...a, enumOptions: localizeEnumOptions(ctx, a.attributeName, a.enumOptions) }
    : a));
}

function localizeField(ctx: LabelContext, field: ResolvedField): ResolvedField {
  const defaultLabel = field.kind === 'system' ? systemDefaultText(ctx, field.key, field.label) : field.label;
  const out: ResolvedField = { ...field, label: label(ctx, 'field', field.key, defaultLabel) };
  if (field.help !== undefined) {
    out.help = label(ctx, 'help', field.key, field.help);
  }
  if (field.placeholder !== undefined) {
    out.placeholder = label(ctx, 'placeholder', field.key, field.placeholder);
  }
  if (field.enumOptions) {
    out.enumOptions = localizeEnumOptions(ctx, field.attributeName ?? field.key, field.enumOptions);
  }
  if (field.record) {
    out.record = {
      ...field.record,
      columns: field.record.columns.map((c) => ({
        path: c.path,
        label: label(ctx, 'recordColumn', c.path, c.label, {
          attributeName: field.attributeName ?? field.key,
          ...(field.record?.ckRecordId ? { ckRecordId: field.record.ckRecordId } : {}),
        }),
      })),
    };
  }
  if (field.reference?.displayAttributeInfo?.length) {
    const targetCtx: LabelContext = { resolver: ctx.resolver, rtCkTypeId: field.reference.targetCkTypeId };
    out.reference = { ...field.reference, displayAttributeInfo: localizeAttributeInfo(targetCtx, field.reference.displayAttributeInfo) };
  }
  return out;
}

function sectionDefaultTitle(ctx: LabelContext, section: ResolvedSection, title: string): string {
  return ctx.messages && section.key === GENERATED_SECTION_KEY && title === DEFAULT_GENERATED_SECTION_TITLE
    ? ctx.messages.furtherAttributes
    : title;
}

function localizeSection(ctx: LabelContext, section: ResolvedSection): ResolvedSection {
  const out: ResolvedSection = {
    ...section,
    title: section.title === null ? null : label(ctx, 'section', section.key, sectionDefaultTitle(ctx, section, section.title)),
    fields: section.fields.map((f) => localizeField(ctx, f)),
  };
  if (section.description !== undefined) {
    out.description = label(ctx, 'sectionDescription', section.key, section.description);
  }
  return out;
}

function localizeColumns(ctx: LabelContext, columns: ResolvedListColumn[]): ResolvedListColumn[] {
  return columns.map((c) => {
    const defaultLabel = c.kind === 'system' || c.field === 'name' ? systemDefaultText(ctx, c.field, c.label) : c.label;
    const out: ResolvedListColumn = { ...c, label: label(ctx, 'listColumn', c.field, defaultLabel) };
    if (c.enumOptions) {
      out.enumOptions = localizeEnumOptions(ctx, c.field, c.enumOptions);
    }
    return out;
  });
}

/**
 * The list columns of a model with translated titles and enum texts. `messages` (the component's
 * current messages) relabels the default titles of the system columns; unchanged without a
 * resolver and messages.
 */
export function localizeEntityListColumns(
  model: ResolvedEntityForm,
  resolver: EntityFormLabelResolver | null | undefined,
  messages?: EntityFormsMessages | null,
): ResolvedListColumn[] {
  if (!resolver && !messages) {
    return model.listColumns;
  }
  return localizeColumns(contextOf(model, resolver, messages), model.listColumns);
}

/** Translated form title (unchanged without a resolver). */
export function localizeEntityFormTitle(model: ResolvedEntityForm, resolver: EntityFormLabelResolver | null | undefined): string {
  return resolver ? label(contextOf(model, resolver), 'formTitle', model.formWellKnownName ?? model.formRtId ?? model.rtCkTypeId, model.title) : model.title;
}

/**
 * A copy of a resolved form with every display text passed through the resolver (AB#5623). Keys,
 * attribute names and enum keys are unchanged, so form controls, change sets and queries are not
 * affected. `messages` (the component's current messages) first relabels the library's own
 * default texts: the labels of the system properties and the derived `name` column and the title
 * of the generated section. Returns the model itself without a resolver and messages.
 */
export function localizeEntityForm(
  model: ResolvedEntityForm,
  resolver: EntityFormLabelResolver | null | undefined,
  messages?: EntityFormsMessages | null,
): ResolvedEntityForm {
  if (!resolver && !messages) {
    return model;
  }
  const ctx = contextOf(model, resolver, messages);
  const out: ResolvedEntityForm = {
    ...model,
    title: localizeEntityFormTitle(model, resolver),
    sections: model.sections.map((s) => localizeSection(ctx, s)),
    listColumns: localizeColumns(ctx, model.listColumns),
  };
  if (model.description !== undefined) {
    out.description = label(ctx, 'formDescription', model.formWellKnownName ?? model.formRtId ?? model.rtCkTypeId, model.description);
  }
  return out;
}
