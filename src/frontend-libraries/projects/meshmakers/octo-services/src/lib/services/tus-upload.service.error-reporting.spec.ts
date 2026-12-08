import { TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { HTTP_INTERCEPTORS, provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { MessageService, MmHttpErrorInterceptor } from '@meshmakers/shared-services';
import { AuthorizeService } from '@meshmakers/shared-auth';
import { TusUploadService, TusUploadOptions } from './tus-upload.service';
import { CONFIGURATION_SERVICE } from './configuration.service';

/**
 * How many error messages the user gets when the bot refuses the restore job start with 403. The
 * start is retried, and the real HTTP error interceptor runs for every attempt, so only the
 * interceptor's own reporting can tell one message from one per attempt.
 */
describe('TusUploadService (errors the user sees for a refused restore start)', () => {
  const baseUrl = 'https://bot.example.com/';
  const startUrl = `${baseUrl}child-tenant/v1/jobs/restore-from-upload`;

  let service: TusUploadService;
  let httpMock: HttpTestingController;
  let messageService: { showError: ReturnType<typeof vi.fn>; showErrorWithDetails: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    messageService = { showError: vi.fn(), showErrorWithDetails: vi.fn() };

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptorsFromDi()),
        provideHttpClientTesting(),
        { provide: HTTP_INTERCEPTORS, useClass: MmHttpErrorInterceptor, multi: true },
        { provide: MessageService, useValue: messageService },
        TusUploadService,
        { provide: CONFIGURATION_SERVICE, useValue: { config: { botServices: baseUrl }, loadConfigAsync: vi.fn() } },
        { provide: AuthorizeService, useValue: { getAccessTokenSync: vi.fn().mockReturnValue('token') } }
      ]
    });

    service = TestBed.inject(TusUploadService);
    httpMock = TestBed.inject(HttpTestingController);
    const internals = service as unknown as {
      performTusUpload: (botServicesUrl: string, options: TusUploadOptions) => Promise<string>;
    };
    vi.spyOn(internals, 'performTusUpload').mockResolvedValue('tus-file');
    service.restoreForbiddenRetryDelaysMs = [0, 0];
  });

  afterEach(() => {
    httpMock.verify();
  });

  const options: TusUploadOptions = {
    file: new File(['backup'], 'backup.octobak.zip'),
    tenantId: 'child-tenant',
    databaseName: 'child_db'
  };

  function errorsShown(): number {
    return messageService.showError.mock.calls.length + messageService.showErrorWithDetails.mock.calls.length;
  }

  async function refuseNextStart(): Promise<void> {
    await settle();
    httpMock.expectOne(request => request.url === startUrl)
      .flush({ message: 'not an existing child tenant' }, { status: 403, statusText: 'Forbidden' });
    await settle();
    await settle();
  }

  it('shows one error for a start refused on every attempt, with the server reason', async () => {
    const rejection = expect(service.startUpload(options)).rejects.toMatchObject({ status: 403 });

    await refuseNextStart();
    await refuseNextStart();
    await refuseNextStart();
    await rejection;

    expect(errorsShown()).toBe(1);
    expect(messageService.showError).toHaveBeenCalledWith('not an existing child tenant');
  });

  it('shows no error for a start refused once and accepted on the retry', async () => {
    const result = service.startUpload(options);

    await refuseNextStart();
    httpMock.expectOne(request => request.url === startUrl).flush({ jobId: 'job-1' });

    expect((await result).jobId).toBe('job-1');
    expect(errorsShown()).toBe(0);
  });

  it('still reports a non-403 failure of the first attempt at once', async () => {
    const rejection = expect(service.startUpload(options)).rejects.toMatchObject({ status: 400 });

    await settle();
    httpMock.expectOne(request => request.url === startUrl)
      .flush({ statusCode: 400, message: 'Database name is not available.' }, { status: 400, statusText: 'Bad Request' });
    await rejection;

    expect(errorsShown()).toBe(1);
  });

  it.each([
    { status: 403, body: { message: 'not an existing child tenant' }, shown: 1 },
    { status: 400, body: { statusCode: 400, message: 'Database name is not available.' }, shown: 1 },
    { status: 409, body: { message: 'A restore is already running.' }, shown: 1 },
    { status: 500, body: { message: 'System.IO.IOException' }, shown: 0 },
    { status: 404, body: 'Not Found', shown: 0 }
  ])('shows an error for a refused start with $status exactly when reportsToUser says it does', async ({ status, body, shown }) => {
    service.restoreForbiddenRetryDelaysMs = [];
    let rejection: unknown;
    const result = service.startUpload(options).catch(error => { rejection = error; });

    await settle();
    httpMock.expectOne(request => request.url === startUrl).flush(body, { status, statusText: 'Refused' });
    await result;

    expect(errorsShown()).toBe(shown);
    expect(MmHttpErrorInterceptor.reportsToUser(rejection)).toBe(shown === 1);
  });

  function settle(): Promise<void> {
    return new Promise<void>(resolve => setTimeout(resolve, 0));
  }
});
