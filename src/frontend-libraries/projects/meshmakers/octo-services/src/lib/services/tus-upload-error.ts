/** Stable code of {@link TusUploadError}; hosts match it instead of the (translated) message. */
export const TUS_UPLOAD_FAILED = 'TUS_UPLOAD_FAILED';

/**
 * A failed tus upload (`TusUploadService`, `BotService`). `message` is the host-language text
 * (`uploadFailed`); `tusMessage` keeps the original tus-js-client message (request, response code,
 * response text) for hosts that build their own text from it. Match by `code`, never by `message`.
 */
export class TusUploadError extends Error {
  readonly code = TUS_UPLOAD_FAILED;

  constructor(message: string, readonly tusMessage: string) {
    super(message);
    // Keeps `instanceof TusUploadError` true where an Error subclass is transpiled to ES5-style
    // constructors (the prototype chain would otherwise end at Error).
    Object.setPrototypeOf(this, TusUploadError.prototype);
    this.name = 'TusUploadError';
  }
}
