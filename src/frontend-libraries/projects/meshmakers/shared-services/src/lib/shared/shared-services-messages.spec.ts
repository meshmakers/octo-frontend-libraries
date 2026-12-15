import type { MockedObject } from 'vitest';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse, HttpHandler, HttpRequest } from '@angular/common/http';
import { throwError } from 'rxjs';
import EN from '../../../i18n/en.json';
import DE from '../../../i18n/de.json';
import { MessageService } from '../services/message.service';
import { MmHttpErrorInterceptor } from './mm-http-error-interceptor.service';
import {
  DEFAULT_SHARED_SERVICES_MESSAGES,
  SHARED_SERVICES_MESSAGES,
  SHARED_SERVICES_MESSAGE_KEYS,
  SharedServicesMessages,
  SharedServicesMessagesSource,
  resolveSharedServicesMessages,
} from './shared-services-messages';

type Table = Record<string, unknown>;
function lookup(table: Table, key: string): string | undefined {
  const value = key.split('.').reduce<unknown>((node, part) => (node as Table | undefined)?.[part], table);
  return typeof value === 'string' ? value : undefined;
}

describe('shared-services messages', () => {
  it('en.json mirrors the English defaults key by key, de.json translates every key', () => {
    const members = Object.keys(DEFAULT_SHARED_SERVICES_MESSAGES) as (keyof SharedServicesMessages)[];
    expect(Object.keys(SHARED_SERVICES_MESSAGE_KEYS).sort()).toEqual([...members].sort());
    for (const member of members) {
      const key = SHARED_SERVICES_MESSAGE_KEYS[member];
      expect(lookup(EN, key)).toBe(DEFAULT_SHARED_SERVICES_MESSAGES[member]);
      expect(lookup(DE, key)).toBeTruthy();
    }
    expect(Object.keys((EN as { MM: { SHARED_SERVICES: { HTTP_ERRORS: object } } }).MM.SHARED_SERVICES.HTTP_ERRORS).sort())
      .toEqual([...members].sort());
  });

  it('a host member wins, a missing or empty member keeps the English default', () => {
    const resolved = resolveSharedServicesMessages({ accessDenied: 'Kein Zugriff', requestRejected: '' });
    expect(resolved.accessDenied).toBe('Kein Zugriff');
    expect(resolved.requestRejected).toBe(DEFAULT_SHARED_SERVICES_MESSAGES.requestRejected);
    expect(resolveSharedServicesMessages(null)).toEqual(DEFAULT_SHARED_SERVICES_MESSAGES);
  });

  describe('MmHttpErrorInterceptor texts', () => {
    let messageService: MockedObject<MessageService>;
    let handler: MockedObject<HttpHandler>;

    function intercept(source: SharedServicesMessagesSource | null, error: HttpErrorResponse): void {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          MmHttpErrorInterceptor,
          { provide: MessageService, useValue: messageService },
          ...(source ? [{ provide: SHARED_SERVICES_MESSAGES, useValue: source }] : []),
        ],
      });
      handler.handle.mockReturnValue(throwError(() => error));
      TestBed.inject(MmHttpErrorInterceptor).intercept(new HttpRequest('GET', '/api/x'), handler).subscribe({ error: () => undefined });
    }

    beforeEach(() => {
      messageService = { showError: vi.fn(), showErrorWithDetails: vi.fn() } as unknown as MockedObject<MessageService>;
      handler = { handle: vi.fn() } as unknown as MockedObject<HttpHandler>;
    });

    it('a consumer without SHARED_SERVICES_MESSAGES sees the English texts', () => {
      intercept(null, new HttpErrorResponse({ status: 0, url: '/api/x' }));
      expect(messageService.showError).toHaveBeenCalledWith(DEFAULT_SHARED_SERVICES_MESSAGES.connectionLost);
    });

    it('follows a language switch of a signal source (DE, then EN) and keeps a server reason as sent', () => {
      const language = signal('de');
      const source = () => (language() === 'de'
        ? { accessDenied: lookup(DE, SHARED_SERVICES_MESSAGE_KEYS.accessDenied) }
        : {});
      intercept(source, new HttpErrorResponse({ status: 403, url: '/api/x' }));
      expect(messageService.showError).toHaveBeenLastCalledWith(lookup(DE, SHARED_SERVICES_MESSAGE_KEYS.accessDenied));

      language.set('en');
      intercept(source, new HttpErrorResponse({ status: 403, url: '/api/x' }));
      expect(messageService.showError).toHaveBeenLastCalledWith(DEFAULT_SHARED_SERVICES_MESSAGES.accessDenied);

      language.set('de');
      intercept(source, new HttpErrorResponse({ status: 403, url: '/api/x', error: { message: 'tenant was deleted' } }));
      expect(messageService.showError).toHaveBeenLastCalledWith('tenant was deleted');
    });
  });
});
