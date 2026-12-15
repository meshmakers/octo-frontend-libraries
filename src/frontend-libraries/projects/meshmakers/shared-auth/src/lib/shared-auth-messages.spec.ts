import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import EN from '../../i18n/en.json';
import DE from '../../i18n/de.json';
import { AuthorizeService } from './authorize.service';
import { TenantMismatchComponent } from './tenant-mismatch.component';
import {
  DEFAULT_LOGIN_APP_BAR_MESSAGES,
  DEFAULT_TENANT_MISMATCH_MESSAGES,
  LOGIN_APP_BAR_MESSAGE_KEYS,
  SharedAuthMessagesSource,
  TENANT_MISMATCH_MESSAGES,
  TENANT_MISMATCH_MESSAGE_KEYS,
  TenantMismatchMessages,
  resolveSharedAuthMessages,
} from './shared-auth-messages';

type Table = Record<string, unknown>;
function lookup(table: Table, key: string): string | undefined {
  const value = key.split('.').reduce<unknown>((node, part) => (node as Table | undefined)?.[part], table);
  return typeof value === 'string' ? value : undefined;
}

/** A host answer for the given keys in German (as `messagesFromTranslate` with ngx-translate would give it). */
function german<K extends string>(keys: Readonly<Record<K, string>>): Partial<Record<K, string>> {
  return Object.fromEntries(Object.entries(keys).map(([m, k]) => [m, lookup(DE, k as string)])) as Partial<Record<K, string>>;
}

describe('shared-auth messages', () => {
  it('en.json mirrors the English defaults key by key, de.json translates every key', () => {
    const areas: [Readonly<Record<string, string>>, Record<string, string>, string][] = [
      [TENANT_MISMATCH_MESSAGE_KEYS, DEFAULT_TENANT_MISMATCH_MESSAGES, 'TENANT_MISMATCH'],
      [LOGIN_APP_BAR_MESSAGE_KEYS, DEFAULT_LOGIN_APP_BAR_MESSAGES, 'LOGIN_APP_BAR'],
    ];
    for (const [keys, defaults, area] of areas) {
      expect(Object.keys(keys).sort()).toEqual(Object.keys(defaults).sort());
      for (const [member, key] of Object.entries(keys)) {
        expect(lookup(EN, key), key).toBe(defaults[member]);
        expect(lookup(DE, key), key).toBeTruthy();
      }
      const enArea = (EN as unknown as { MM: { SHARED_AUTH: Record<string, object> } }).MM.SHARED_AUTH[area];
      expect(Object.keys(enArea).sort()).toEqual(Object.keys(defaults).sort());
    }
  });

  it('host members win over the English defaults; missing or empty members keep English', () => {
    const resolved = resolveSharedAuthMessages<TenantMismatchMessages>(
      { title: 'Kein Zugriff auf {tenant}', signIn: '' }, DEFAULT_TENANT_MISMATCH_MESSAGES);
    expect(resolved.title).toBe('Kein Zugriff auf {tenant}');
    expect(resolved.signIn).toBe(DEFAULT_TENANT_MISMATCH_MESSAGES.signIn);
    expect(resolveSharedAuthMessages<TenantMismatchMessages>(null, DEFAULT_TENANT_MISMATCH_MESSAGES))
      .toEqual(DEFAULT_TENANT_MISMATCH_MESSAGES);
  });

  describe('mm-tenant-mismatch', () => {
    function create(source?: SharedAuthMessagesSource<TenantMismatchMessages>) {
      TestBed.configureTestingModule({
        providers: [
          provideRouter([]),
          { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => 'sbeg' } } } },
          {
            provide: AuthorizeService,
            useValue: {
              tokenTenantId: signal('octosystem'),
              allowedTenants: signal(['octosystem', 'other']),
              isTenantSignInRetried: () => false,
              retryTenantSignIn: vi.fn(),
            },
          },
          ...(source ? [{ provide: TENANT_MISMATCH_MESSAGES, useValue: source }] : []),
        ],
      });
      const fixture = TestBed.createComponent(TenantMismatchComponent);
      fixture.detectChanges();
      return fixture;
    }

    it('a consumer without TENANT_MISMATCH_MESSAGES sees the English texts', () => {
      const el = create().nativeElement as HTMLElement;
      expect(el.textContent).toContain('No access to tenant sbeg');
      expect(el.textContent).toContain('You are signed in to octosystem.');
      expect(el.querySelector('code')?.textContent).toBe('sbeg');
    });

    it('relabels on a language switch of a signal source (DE, then EN) without a reload', () => {
      const language = signal('de');
      const fixture = create(() => (language() === 'de' ? german(TENANT_MISMATCH_MESSAGE_KEYS) : {}));
      const el = fixture.nativeElement as HTMLElement;
      expect(el.textContent).toContain('Kein Zugriff auf den Tenant sbeg');
      expect(el.textContent).toContain('Sie sind bei octosystem angemeldet.');
      expect(el.querySelector('button')?.textContent?.trim()).toBe('Bei sbeg anmelden');
      expect(el.querySelector('code')?.textContent).toBe('sbeg');

      language.set('en');
      fixture.detectChanges();
      expect(el.textContent).toContain('No access to tenant sbeg');
      expect(el.querySelector('button')?.textContent?.trim()).toBe('Sign in to sbeg');
    });

    it('a host override of a single text wins and the rest stays in the default language', () => {
      const el = create({ backTo: 'Return to {tenant}' }).nativeElement as HTMLElement;
      const links = Array.from(el.querySelectorAll('a')).map(a => a.textContent?.trim());
      expect(links).toContain('Return to octosystem');
      expect(el.textContent).toContain('No access to tenant sbeg');
    });
  });
});
