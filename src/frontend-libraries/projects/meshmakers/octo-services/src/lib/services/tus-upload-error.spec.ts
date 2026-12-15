import { TUS_UPLOAD_FAILED, TusUploadError } from './tus-upload-error';

describe('TusUploadError (AB#6082)', () => {
  it('keeps the translated message, the stable code and the original tus message', () => {
    const error = new TusUploadError('Upload fehlgeschlagen: tus: x', 'tus: x');
    expect(error).toBeInstanceOf(Error);
    expect(error).toBeInstanceOf(TusUploadError);
    expect(error instanceof TusUploadError).toBe(true);
    expect(Object.getPrototypeOf(error)).toBe(TusUploadError.prototype);
    expect(error.message).toBe('Upload fehlgeschlagen: tus: x');
    expect(error.code).toBe(TUS_UPLOAD_FAILED);
    expect(error.tusMessage).toBe('tus: x');
    expect(error.name).toBe('TusUploadError');
  });
});
