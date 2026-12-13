/**
 * A refused CK method call (a declared error or a gateway refusal such as `METHOD_FORBIDDEN`), AB#10949. `message` is the
 * readable text: the error's `message` parameter (the service's own failure text, e.g. why a deploy failed) when it has
 * one, a text worded like the replaced REST endpoint when the library knows one, else the gateway's message. The error
 * never carries a request variable.
 *
 * `IdentityMethodError` (identity methods) extends it, so `ckMethodOrRestErrorMessageOf` reads every method error the
 * same way. Own file, so `identity-method-error.ts` and `ck-method-fallback.ts` can both use it without an import cycle.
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
