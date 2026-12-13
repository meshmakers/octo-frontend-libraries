/**
 * Method first, REST as fallback (AB#10949): the shared rule of the octo-services functions that replaced a deprecated
 * REST write by its CK method (identity users AB#8864/AB#8863, identity admin and communication AB#10949).
 *
 * - The function runs the method (GraphQL mutation of the tenant schema).
 * - A schema without the method (GraphQL validation error) or `METHOD_HANDLER_NOT_AVAILABLE` (no live handler) means the
 *   method did not run: the same request is completed through REST, and the operation uses REST for this tenant for the
 *   rest of the session. That is logged once with `console.info`, without any request value, and shown nowhere.
 * - Every other error goes to the caller (mapped by the caller's `mapError`, e.g. to a {@link CkMethodError}); it is
 *   never retried through REST.
 *
 * The fallbacks go away together with the REST endpoints (F6.2, AB#5707).
 */
import {graphQlErrorsOf, isGraphQlSchemaMismatch, isMethodHandlerNotAvailable} from './identity-method-error';
import {isHttpErrorLike} from './crossTenantGrantError';

/** Maps a method error to the error the caller sees; `null` keeps the original error. */
export type CkMethodErrorMapper = (error: unknown) => Error | null;

/**
 * A refused CK method call (a declared error or a gateway refusal such as `METHOD_FORBIDDEN`). `message` is the
 * readable text: the error's `message` parameter (the service's own failure text, e.g. why a deploy failed) when it has
 * one, else the gateway's message. The error never carries a request variable.
 */
export class CkMethodError extends Error {
  readonly code: string;
  readonly parameters: Record<string, string>;

  constructor(code: string, message: string, parameters: Record<string, string> = {}) {
    super(message);
    this.name = 'CkMethodError';
    this.code = code;
    this.parameters = parameters;
  }
}

function stringRecord(value: unknown): Record<string, string> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }
  return Object.fromEntries(Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== null && v !== undefined)
    .map(([k, v]) => [k, String(v)]));
}

/**
 * The {@link CkMethodError} of a refused method call, or `null` when the error carries no GraphQL error with a code.
 *
 * @param messages Readable texts per code that replace the gateway's language-neutral message (e.g. the text the replaced
 *   REST endpoint answered). A `message` parameter of the error always wins: it is the service's own failure text.
 */
export function ckMethodErrorOf(
  error: unknown,
  messages: Readonly<Record<string, string | ((parameters: Record<string, string>) => string)>> = {}
): CkMethodError | null {
  if (error instanceof CkMethodError) {
    return error;
  }
  const entry = graphQlErrorsOf(error).find(e => typeof e.extensions?.['code'] === 'string');
  if (!entry) {
    return null;
  }
  const code = entry.extensions!['code'] as string;
  const parameters = stringRecord(entry.extensions?.['parameters']);
  const known = messages[code];
  const message = parameters['message']
    ?? (typeof known === 'function' ? known(parameters) : known)
    ?? entry.message
    ?? code;
  return new CkMethodError(code, message, parameters);
}

/**
 * The readable text of a failed write, whichever path ran (AB#10949): the `message` of a {@link CkMethodError} (method
 * path), or of an `HttpErrorResponse` (REST path) the body's `errorMessage`, a plain-text body, `message`, `title`, else
 * `<status>: <statusText>`. `null` for any other error, which the caller reports as before.
 */
export function ckMethodOrRestErrorMessageOf(error: unknown): string | null {
  if (error instanceof CkMethodError) {
    return error.message;
  }
  if (!isHttpErrorLike(error)) {
    return null;
  }
  const body = (error as {error?: unknown}).error;
  if (typeof body === 'string' && body) {
    return body;
  }
  const record = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  for (const key of ['errorMessage', 'message', 'title']) {
    if (typeof record[key] === 'string' && record[key]) {
      return record[key] as string;
    }
  }
  return `${error.status}: ${(error as {statusText?: string}).statusText ?? ''}`.trim();
}

/** REST status of the communication method errors' `reason` parameter (deploy, debug and data flow errors). */
const REASON_STATUS: Readonly<Record<string, number>> = {
  'adapter-rejected': 422,
  'adapter-service': 404,
  'unexpected': 400
};

/**
 * The HTTP status a failed write had or would have had on the REST path (AB#10949): the status of an
 * `HttpErrorResponse`; for a {@link CkMethodError} the status of its `reason` parameter (`adapter-rejected` 422,
 * `adapter-service` 404, `unexpected` 400, as the communication REST facades answer). `null` for anything else, so a
 * page that branches on the REST status keeps its texts on both paths.
 */
export function ckMethodOrRestStatusOf(error: unknown): number | null {
  if (error instanceof CkMethodError) {
    return REASON_STATUS[error.parameters['reason'] ?? ''] ?? null;
  }
  return isHttpErrorLike(error) ? error.status : null;
}

/** One instance per service: remembers the `<tenantId>|<operation>` pairs that use REST for the rest of the session. */
export class CkMethodFallback {
  private readonly restOperations = new Set<string>();

  /** @param serviceName Prefix of the one log line per fallback, e.g. `CommunicationService`. */
  constructor(private readonly serviceName: string) {}

  /** True when the operation already uses REST for the tenant. */
  usesRest(tenantId: string, operation: string): boolean {
    return this.restOperations.has(`${tenantId}|${operation}`);
  }

  /** Runs `method`, falls back to `rest` by the rules of this file. */
  async run<T>(
    tenantId: string,
    operation: string,
    method: () => Promise<T>,
    rest: () => Promise<T>,
    mapError: CkMethodErrorMapper = error => ckMethodErrorOf(error)
  ): Promise<T> {
    const key = `${tenantId}|${operation}`;
    if (this.restOperations.has(key)) {
      return rest();
    }
    try {
      return await method();
    } catch (error) {
      const schemaMismatch = isGraphQlSchemaMismatch(error);
      if (!schemaMismatch && !isMethodHandlerNotAvailable(error)) {
        throw mapError(error) ?? error;
      }
      if (!this.restOperations.has(key)) {
        this.restOperations.add(key);
        console.info(`${this.serviceName}.${operation}: tenant '${tenantId}' uses REST for this session (${
          schemaMismatch ? 'the GraphQL schema has no such method' : 'METHOD_HANDLER_NOT_AVAILABLE'}).`);
      }
      return rest();
    }
  }
}
