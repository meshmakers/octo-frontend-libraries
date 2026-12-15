import {onError} from '@apollo/client/link/error';
import { inject, Injectable, Injector } from '@angular/core';
import {MessageService} from '@meshmakers/shared-services';
import {ApolloLink} from '@apollo/client/core';
import { CombinedGraphQLErrors, ErrorLike } from '@apollo/client';
import { CK_UPGRADE_BLOCKED_CODE } from './ck-model-catalog.dto';
import { OCTO_SERVICES_MESSAGES, resolveOctoServicesMessage } from '../texts/octo-services-texts';

/**
 * Operation context flag: errors of an operation with `context: { [OCTO_SILENT_ERRORS]: true }`
 * are logged to the console only, never shown as a toast. For best-effort background reads whose
 * caller handles the failure itself (e.g. the Settings counts, AB#5523).
 */
export const OCTO_SILENT_ERRORS = 'octoSilentErrors';

/**
 * Operation context flag (AB#6903): the caller of the operation shows a tenant upgrade guard refusal
 * (`extensions.code = CK_UPGRADE_BLOCKED`) itself, with its blockers. Such errors get no toast; every other error of
 * the operation is toasted as usual. Opt-in on purpose: a caller that does not handle the refusal keeps the toast.
 */
export const OCTO_HANDLES_CK_UPGRADE_BLOCKED = 'octoHandlesCkUpgradeBlocked';

/**
 * Operation context flag (AB#8805): the caller of a paged query recovers from a page window that lies beyond the
 * result set itself (e.g. `mm-list-view` and the MeshBoard table widget reload page 1). The asset repository answers
 * such a window with `extensions.code = 'ASSET1002'` and `extensions.codes = ['ASSET1002', 'INCOMPLETE_SLICE']`.
 * Errors carrying `INCOMPLETE_SLICE` (in `code` or `codes`) get no console error and no toast; every other error of
 * the operation is logged and toasted as usual. ASSET1002 alone is the asset repository's generic code and is not
 * skipped. Opt-in on purpose: a caller that does not recover keeps the toast. `OctoGraphQlDataSource`
 * (`@meshmakers/octo-ui`) offers the context as `pageOutOfRangeContext` for its subclasses.
 */
export const OCTO_HANDLES_PAGE_OUT_OF_RANGE = 'octoHandlesPageOutOfRange';

/** Error code the asset repository adds when a page window lies beyond the result set (AB#8805). */
export const INCOMPLETE_SLICE_CODE = 'INCOMPLETE_SLICE';

/** True when a GraphQL error entry carries `INCOMPLETE_SLICE` in `extensions.code` or `extensions.codes`. */
export function isIncompleteSliceGraphQlError(error: { extensions?: Record<string, unknown> | null } | null | undefined): boolean {
  const extensions = error?.extensions;
  if (!extensions) {
    return false;
  }
  const codes = extensions['codes'];
  return extensions['code'] === INCOMPLETE_SLICE_CODE || (Array.isArray(codes) && codes.includes(INCOMPLETE_SLICE_CODE));
}

@Injectable()
export class OctoErrorLink extends ApolloLink {
  private errorLink: ApolloLink;
  private readonly injector: Injector = inject(Injector);

  constructor() {
    super();

    // There is currently no other way to inject a service into an Apollo Link,
    // because Apollo deprecated without replacement
    this.errorLink = onError(({error, operation}) => {

      if (error) {
        if (OctoErrorLink.isSilent(operation)) {
          console.warn(`GraphQL error in ${operation?.operationName ?? 'operation'} (not shown)`, error);
          return;
        }

        if (error instanceof CombinedGraphQLErrors) {
          this.showError(
            error,
            OctoErrorLink.handlesCkUpgradeBlocked(operation),
            OctoErrorLink.handlesPageOutOfRange(operation)
          );
        } else if (OctoErrorLink.handlesPageOutOfRange(operation) && OctoErrorLink.isOnlyPageOutOfRangeBody(error)) {
          // Non-2xx answer with media type application/json: Apollo 4 keeps the GraphQL errors only as the
          // ServerError's body text. The caller recovers from them like from the CombinedGraphQLErrors shape.
          console.warn('GraphQL page window out of range (recovered by the caller)', error);
        } else {
          this.showErrorLike(error);
        }
      }

      // Display-only link: do NOT return forward(operation). Returning it re-runs the failed
      // operation (re-submitting the mutation) and re-invokes this handler, so the same error
      // toast appears twice — observed on the AB#4289 rollup-activation reject. Returning nothing
      // lets the original error propagate to the caller's own error handling.
    });
  }

  /** True when the operation opted out of error toasts ({@link OCTO_SILENT_ERRORS}). */
  static isSilent(operation: ApolloLink.Operation | undefined): boolean {
    try {
      return operation?.getContext?.()?.[OCTO_SILENT_ERRORS] === true;
    } catch {
      return false;
    }
  }

  /** True when the operation shows a guard refusal itself ({@link OCTO_HANDLES_CK_UPGRADE_BLOCKED}). */
  static handlesCkUpgradeBlocked(operation: ApolloLink.Operation | undefined): boolean {
    try {
      return operation?.getContext?.()?.[OCTO_HANDLES_CK_UPGRADE_BLOCKED] === true;
    } catch {
      return false;
    }
  }

  /** True when the operation recovers from a page-out-of-range answer itself ({@link OCTO_HANDLES_PAGE_OUT_OF_RANGE}). */
  static handlesPageOutOfRange(operation: ApolloLink.Operation | undefined): boolean {
    try {
      return operation?.getContext?.()?.[OCTO_HANDLES_PAGE_OUT_OF_RANGE] === true;
    } catch {
      return false;
    }
  }

  /**
   * True when the error is an Apollo 4 `ServerError` (structurally: a string `bodyText`) whose JSON body holds GraphQL
   * errors that ALL carry `INCOMPLETE_SLICE` (AB#8805). Any other error in the body, or a body that is no GraphQL
   * response, keeps the normal log and toast.
   */
  static isOnlyPageOutOfRangeBody(error: unknown): boolean {
    const bodyText = (error as { bodyText?: unknown } | null | undefined)?.bodyText;
    if (typeof bodyText !== 'string') {
      return false;
    }
    let body: unknown;
    try {
      body = JSON.parse(bodyText);
    } catch {
      return false;
    }
    const errors = (body as { errors?: unknown } | null)?.errors;
    return Array.isArray(errors)
      && errors.length > 0
      && errors.every(e => typeof e === 'object' && e !== null && isIncompleteSliceGraphQlError(e as { extensions?: Record<string, unknown> }));
  }

  private showErrorLike(error: ErrorLike): void {
    // Network connectivity errors (HTTP status 0) are already handled by MmHttpErrorInterceptor
    // which either shows the connection error overlay (via ON_CONNECTION_LOST) or a toast.
    // Suppress the raw "Http failure response for ...: 0 Unknown Error" message here.
    if ('status' in error && (error as Record<string, unknown>)['status'] === 0) {
      return;
    }

    const messageService = this.injector.get(MessageService);

    console.error(error);

    // Non-GraphQL failure (e.g. HTTP 500 without a GraphQL body, AB#6169): Apollo's own text
    // ("Response not successful: Received status code 500") is English client wording. Show the
    // host-language frame and keep that technical text as the details, like the other service errors.
    // The source is read when the toast is shown, so a host source with getters follows a language switch.
    const frame = resolveOctoServicesMessage(this.injector.get(OCTO_SERVICES_MESSAGES, null), 'requestFailed');
    const detail = typeof error.message === 'string' ? error.message.trim() : '';
    messageService.showErrorWithDetails(frame, detail);
  }

  private showError(
    combinedGraphQLErrors: CombinedGraphQLErrors,
    skipCkUpgradeBlocked = false,
    skipPageOutOfRange = false
  ): void{
    const messageService = this.injector.get(MessageService);

    const afterGuard = skipCkUpgradeBlocked
      ? combinedGraphQLErrors.errors.filter(e => e.extensions?.['code'] !== CK_UPGRADE_BLOCKED_CODE)
      : combinedGraphQLErrors.errors;
    const errors = skipPageOutOfRange
      ? afterGuard.filter(e => !isIncompleteSliceGraphQlError(e))
      : afterGuard;
    if (errors.length === 0) {
      if (afterGuard.length > 0) {
        // Only page-out-of-range answers, and the caller reloads page 1 itself.
        console.warn('GraphQL page window out of range (recovered by the caller)', afterGuard);
      } else {
        // Only guard refusals, and the caller shows them with their blockers.
        console.warn('GraphQL operation refused by the tenant upgrade guard (shown by the caller)', combinedGraphQLErrors.errors);
      }
      return;
    }

    // Dedupe identical errors before rendering. A list query with one broken field produces one
    // error PER ROW (observed on AB#4771: 13 rollup rows each yielded the same "Error trying to
    // resolve field 'columns'" / INVALID_OPERATION), which used to flood the toast with the same
    // message N times. Identical (message, code, OctoDetails) tuples collapse into one entry with
    // an "(× N)" suffix; every raw error is still logged to the console individually.
    const deduped = new Map<string, { error: (typeof errors)[number]; count: number }>();
    for (const error of errors) {
      console.error(error);

      const key = JSON.stringify([
        error.message,
        error.extensions?.['code'] ?? null,
        error.extensions?.['OctoDetails'] ?? null,
      ]);
      const entry = deduped.get(key);
      if (entry) {
        entry.count++;
      } else {
        deduped.set(key, { error, count: 1 });
      }
    }

    let title = 'GraphQL error';
    let details = '';
    for (const { error, count } of deduped.values()) {

      const message = count > 1 ? `${error.message} (× ${count})` : `${error.message}`;
      if (title == 'GraphQL error') {
        title = message;
      } else {
        details += `======================`;
        details += message;
      }

      if (error.extensions) {
        // check for custom error properties, OctoDetails should be an array of MessageDetails
        if (error.extensions['code']) {
          details += `Global Result Code: ${error.extensions['code']}`;
        }

        if (error.extensions['OctoDetails'] && Array.isArray(error.extensions['OctoDetails'])) {

          // iterate over the details and add them to the message
          for (const detail of error.extensions['OctoDetails']) {
            if (detail.message) {
              details += `\n\n✗ ${detail.message}`;
            }

            if (detail.details && Array.isArray(detail.details)) {
              for (const subDetail of detail.details) {
                if (subDetail) {
                  details += `\n  • ${subDetail}`;
                }
              }
            }
          }
        }
      }
    }

    // Show ONE toast after accumulating every error into title + details. Calling this inside the
    // loop showed one toast per error in the array — and since `title` is only set by the first
    // error, a multi-error response (e.g. a domain error + GraphQL's generic "Error trying to
    // resolve field …" wrapper) surfaced the same title twice (the AB#4289 reject appeared doubled).
    messageService.showErrorWithDetails(title, details);
  }

  override request(operation: ApolloLink.Operation, forward: ApolloLink.ForwardFunction) {
    return this.errorLink.request(operation, forward);
  }
}
