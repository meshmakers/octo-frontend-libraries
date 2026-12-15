import { WritableSignal, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse, provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { DetailedError, Upload } from 'tus-js-client';
import type { HttpRequest, HttpResponse } from 'tus-js-client';
import { AuthorizeService } from '@meshmakers/shared-auth';
import { liveMessages, lookupMmTable } from '@meshmakers/shared-ui';
import DE from '../../../i18n/de.json';
import { TusUploadService } from './tus-upload.service';
import { BotService } from './bot-service';
import { TUS_UPLOAD_FAILED, TusUploadError } from './tus-upload-error';
import { CONFIGURATION_SERVICE } from './configuration.service';
import { OCTO_SERVICES_MESSAGES, OCTO_SERVICES_MESSAGE_KEYS } from '../texts/octo-services-texts';
import { ImportStrategyDto } from '../shared/importStrategyDto';

/**
 * AB#6082: a failed tus transfer reaches the host as a typed {@link TusUploadError} — translated
 * frame (`uploadFailed`) around the tus/server detail, the detail itself passed through unchanged in
 * `tusMessage`, stable `code` — while every error outside the tus phase is passed through as is.
 *
 * The real tus transfer needs a tus server, so `start()` of the real `Upload` class is replaced: the
 * replacement drives the callbacks the service passed to the constructor (`onError` / `onSuccess`),
 * exactly as tus-js-client would.
 */
describe('tus upload error pass-through (AB#6082)', () => {
  const baseUrl = 'https://bot.example.com/';
  const serverDetail = 'Upload-Length exceeds the tenant quota (max 10 GB)';
  let language: WritableSignal<string>;
  let httpMock: HttpTestingController;

  /** A tus `DetailedError` as tus-js-client builds it for a refused PATCH: request + response detail. */
  function tusServerError(): DetailedError {
    const req = {
      getHeader: () => 'req-42',
      getMethod: () => 'PATCH',
      getURL: () => `${baseUrl}tenant-1/v1/tus-upload/abc`,
    } as unknown as HttpRequest;
    const res = { getStatus: () => 413, getBody: () => serverDetail } as unknown as HttpResponse;
    // The typings only declare Error's constructor; tus-js-client's runtime takes (message, cause, req, res).
    const TusDetailedError = DetailedError as unknown as new (
      message: string, causingErr: Error | null, req: HttpRequest, res: HttpResponse) => DetailedError;
    return new TusDetailedError('tus: unexpected response while uploading chunk', null, req, res);
  }

  /** Replaces the transfer of the real tus `Upload` with one that calls the given callback. */
  function driveTus(behaviour: (options: Upload['options'], upload: Upload) => void): void {
    let proto: object = Upload.prototype;
    while (!Object.prototype.hasOwnProperty.call(proto, 'start')) {
      proto = Object.getPrototypeOf(proto);
    }
    vi.spyOn(proto as { start: () => void }, 'start').mockImplementation(function (this: Upload) {
      behaviour(this.options, this);
    });
  }

  function settle(): Promise<void> {
    return new Promise<void>((resolve) => setTimeout(resolve, 0));
  }

  beforeEach(() => {
    language = signal('de');
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        {
          provide: CONFIGURATION_SERVICE,
          useValue: { config: { botServices: baseUrl }, loadConfigAsync: vi.fn().mockResolvedValue(undefined) },
        },
        { provide: AuthorizeService, useValue: { getAccessTokenSync: vi.fn().mockReturnValue('test-token') } },
        {
          provide: OCTO_SERVICES_MESSAGES,
          useValue: liveMessages(OCTO_SERVICES_MESSAGE_KEYS, (key) =>
            language() === 'de' ? lookupMmTable(DE, key) : undefined),
        },
      ],
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    vi.restoreAllMocks();
  });

  function restoreOptions() {
    return {
      file: new File(['backup data'], 'backup.tar.gz', { type: 'application/gzip' }),
      tenantId: 'tenant-1',
      databaseName: 'db-1',
    };
  }

  describe('TusUploadService', () => {
    it('wraps a tus onError in a TusUploadError with code, translated frame and the server detail unchanged (DE -> EN)', async () => {
      const service = TestBed.inject(TusUploadService);
      const tusError = tusServerError();
      driveTus((options) => options.onError?.(tusError));

      const de = await service.startUpload(restoreOptions()).then(() => null, (e: unknown) => e);
      expect(de).toBeInstanceOf(TusUploadError);
      expect(de).toBeInstanceOf(Error);
      const deError = de as TusUploadError;
      expect(deError.code).toBe(TUS_UPLOAD_FAILED);
      expect(deError.tusMessage).toBe(tusError.message);
      expect(deError.tusMessage).toContain(`response code: 413, response text: ${serverDetail}`);
      expect(deError.message).toBe(`Upload fehlgeschlagen: ${tusError.message}`);

      language.set('en');
      const en = await service.startUpload(restoreOptions()).then(() => null, (e: unknown) => e) as TusUploadError;
      expect(en).toBeInstanceOf(TusUploadError);
      expect(en.code).toBe(TUS_UPLOAD_FAILED);
      expect(en.tusMessage).toBe(tusError.message);
      expect(en.message).toBe(`Upload failed: ${tusError.message}`);
    });

    it('passes a non-tus error (restore-job start) through as is, not as a TusUploadError', async () => {
      const service = TestBed.inject(TusUploadService);
      service.restoreForbiddenRetryDelaysMs = [];
      driveTus((options, upload) => {
        upload.url = `${baseUrl}tenant-1/v1/tus-upload/tus-file-1`;
        options.onSuccess?.({ lastResponse: null as unknown as HttpResponse });
      });

      const result = service.startUpload(restoreOptions()).then(() => null, (e: unknown) => e);
      await settle();
      httpMock.expectOne((r) => r.url === `${baseUrl}tenant-1/v1/jobs/restore-from-upload`)
        .flush({ message: 'database busy' }, { status: 500, statusText: 'Internal Server Error' });

      const error = await result;
      expect(error).toBeInstanceOf(HttpErrorResponse);
      expect(error).not.toBeInstanceOf(TusUploadError);
      expect((error as HttpErrorResponse).status).toBe(500);
      expect((error as HttpErrorResponse).error).toEqual({ message: 'database busy' });
    });
  });

  describe('BotService', () => {
    it('wraps a tus onError of the archive-data upload the same way (DE -> EN)', async () => {
      const service = TestBed.inject(BotService);
      const tusError = tusServerError();
      driveTus((options) => options.onError?.(tusError));
      const file = new File(['zip'], 'archive.zip', { type: 'application/zip' });

      const de = await service.startImportArchiveDataWithUpload('tenant-1', 'archive-1', file, ImportStrategyDto.Upsert)
        .then(() => null, (e: unknown) => e) as TusUploadError;
      expect(de).toBeInstanceOf(TusUploadError);
      expect(de.code).toBe(TUS_UPLOAD_FAILED);
      expect(de.tusMessage).toBe(tusError.message);
      expect(de.message).toBe(`Upload fehlgeschlagen: ${tusError.message}`);

      language.set('en');
      const en = await service.startImportArchiveDataWithUpload('tenant-1', 'archive-1', file, ImportStrategyDto.Upsert)
        .then(() => null, (e: unknown) => e) as TusUploadError;
      expect(en).toBeInstanceOf(TusUploadError);
      expect(en.message).toBe(`Upload failed: ${tusError.message}`);
      expect(en.tusMessage).toBe(tusError.message);
    });
  });
});
