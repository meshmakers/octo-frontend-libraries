import { InjectionToken } from '@angular/core';

/**
 * What a MeshBoard label belongs to (AB#5622):
 * - `tableCell` — the text of a table widget cell (enum values such as `PAID`);
 * - `chartCategory` — a category of a pie / donut chart. The resolved text is the slice's name
 *   everywhere: data labels, legend items and tooltips.
 * - `columnTitle` — the header of a table widget column whose stored title is still the generated
 *   English default of its field (AB#6168; e.g. "Communication State" for `communicationState`).
 *   `attribute` and `value` are the field, `defaultText` the stored title. The resolver returns the
 *   attribute's label in the current language (e.g. "Kommunikationsstatus"); a title the user changed
 *   is never offered. English shows the label too, in sentence case (e.g. "Communication state"), the
 *   same text as the query builder (AB#6082 M8). Resolvers that only translate values should check `kind`.
 */
export type MeshBoardLabelKind = 'tableCell' | 'chartCategory' | 'columnTitle';

/** One label lookup of {@link MeshBoardLabelResolver}. */
export interface MeshBoardLabelRequest {
  kind: MeshBoardLabelKind;
  /** Runtime CK type of the widget's data, when known (table over a runtime entity type); else undefined. */
  ckTypeId?: string;
  /** The attribute (column field / category field) the value belongs to, as configured on the widget. */
  attribute: string;
  /**
   * The raw value as delivered by the query (e.g. the enum value name `PAID`); numbers of `labelFields` columns as
   * text; for `columnTitle` the field (same as `attribute`).
   */
  value: string;
  /** CK value type of the column when the query reports it (`ENUM`, `STRING`, ...). */
  valueType?: string;
  /** The text shown without a resolver (e.g. "Paid" for `PAID` in charts, the raw value in tables). */
  defaultText: string;
}

/**
 * Host hook that translates enum values in MeshBoard tables and chart categories (AB#5622). Same
 * pattern as the entity forms' `ENTITY_FORM_LABEL_RESOLVER`: return `null`, `undefined` or `''`
 * to keep {@link MeshBoardLabelRequest.defaultText}. A resolver that throws is logged once and
 * ignored. Charts call it inside a `computed`, so a resolver that reads a signal (the current
 * language) re-labels the chart when the signal changes.
 *
 * ```ts
 * { provide: MESHBOARD_LABEL_RESOLVER, useValue: (r) => r.attribute === 'paymentState' ? i18n.enumLabel('PaymentState', r.value) : null }
 * ```
 *
 * System CK enum values (AB#6168): `injectCkValueLabelResolver` of `@meshmakers/octo-ui/entity-forms`
 * has this request shape and plugs in with one provider — German labels for the System CK models,
 * the humanized name for other `ENUM` values:
 *
 * ```ts
 * { provide: MESHBOARD_LABEL_RESOLVER, useFactory: injectCkValueLabelResolver }
 * ```
 *
 * A pie slice whose name is a label of its raw value names the raw value (the original identifier)
 * in the series tooltip.
 */
export type MeshBoardLabelResolver = (request: MeshBoardLabelRequest) => string | null | undefined;

/** App-wide {@link MeshBoardLabelResolver}. Not provided = today's texts. */
export const MESHBOARD_LABEL_RESOLVER = new InjectionToken<MeshBoardLabelResolver>('MESHBOARD_LABEL_RESOLVER');

const failedResolvers = new WeakSet<MeshBoardLabelResolver>();

/** Resolves one label; the default text when there is no resolver, no translation, or the resolver throws. */
export function resolveMeshBoardLabel(resolver: MeshBoardLabelResolver | null | undefined, request: MeshBoardLabelRequest): string {
  if (!resolver) {
    return request.defaultText;
  }
  let text: string | null | undefined;
  try {
    text = resolver(request);
  } catch (error) {
    if (!failedResolvers.has(resolver)) {
      failedResolvers.add(resolver);
      console.warn('octo-meshboard: the label resolver threw; showing the default texts', error);
    }
    return request.defaultText;
  }
  return typeof text === 'string' && text !== '' ? text : request.defaultText;
}

/**
 * Which stored author text a {@link MeshBoardTextResolver} is asked for: the name or description of a
 * board, or the title or description (info tooltip) of a widget.
 */
export type MeshBoardTextKind = 'boardName' | 'boardDescription' | 'widgetTitle' | 'widgetDescription';

/** One lookup of {@link MeshBoardTextResolver}. */
export interface MeshBoardTextRequest {
  kind: MeshBoardTextKind;
  /** Runtime id of the board (board texts) or of the widget entity (widget texts); undefined before it is saved. */
  rtId?: string;
  /** The stored single text (`name`, `description`, `title`) exactly as saved; shown when the resolver gives none. */
  text: string;
}

/**
 * Host hook for stored board and widget texts that a host knows (for example boards a platform seeds
 * into every tenant with English names): return the text to show in the current language, or `null`,
 * `undefined` or `''` to show the stored text. MeshBoard asks only when the per-language map of the
 * text (`names`, `titles`, ...) has no entry for the host language, so author translations always win.
 * A resolver should translate a text only while it still equals the text it knows (a text the user
 * changed stays as entered). Called from templates, so a resolver that reads a language signal relabels
 * on a switch. A resolver that throws is logged once and ignored.
 *
 * ```ts
 * { provide: MESHBOARD_TEXT_RESOLVER, useValue: (r) => r.rtId === SEEDED_ID && r.text === 'Overview' ? i18n.t('overview') : null }
 * ```
 */
export type MeshBoardTextResolver = (request: MeshBoardTextRequest) => string | null | undefined;

/** App-wide {@link MeshBoardTextResolver}. Not provided = the stored texts. */
export const MESHBOARD_TEXT_RESOLVER = new InjectionToken<MeshBoardTextResolver>('MESHBOARD_TEXT_RESOLVER');

const failedTextResolvers = new WeakSet<MeshBoardTextResolver>();

/** Resolves one stored text; the stored text when there is no resolver, no answer, or the resolver throws. */
export function resolveMeshBoardText(resolver: MeshBoardTextResolver | null | undefined, request: MeshBoardTextRequest): string {
  if (!resolver || !request.text) {
    return request.text;
  }
  let text: string | null | undefined;
  try {
    text = resolver(request);
  } catch (error) {
    if (!failedTextResolvers.has(resolver)) {
      failedTextResolvers.add(resolver);
      console.warn('octo-meshboard: the text resolver threw; showing the stored texts', error);
    }
    return request.text;
  }
  return typeof text === 'string' && text !== '' ? text : request.text;
}
