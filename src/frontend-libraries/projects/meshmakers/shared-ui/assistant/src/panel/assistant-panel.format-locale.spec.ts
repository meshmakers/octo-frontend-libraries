import { registerLocaleData } from '@angular/common';
import localeDeAt from '@angular/common/locales/de-AT';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router } from '@angular/router';
import { BreadCrumbService } from '@meshmakers/shared-services';
import { MM_FORMAT_LOCALE } from '@meshmakers/shared-ui';
import { BehaviorSubject, Subject } from 'rxjs';
import { ASSISTANT_ENABLED, AssistantSessionSummary } from '@meshmakers/shared-ui/assistant-core';
import { AssistantPanelComponent } from './assistant-panel.component';

interface SessionDateApi {
  sessionDate(session: AssistantSessionSummary): string;
}

/** The session list dates follow the host's MM_FORMAT_LOCALE without a reload (AB#11195). */
describe('AssistantPanelComponent format locale (AB#11195)', () => {
  beforeAll(() => registerLocaleData(localeDeAt, 'de-AT'));
  afterEach(() => document.body.replaceChildren());

  const createdAt = '2026-03-04T05:06:00Z';
  const expected = (locale: string) =>
    new Date(createdAt).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' });

  it('formats session dates in the host format locale and follows a switch', async () => {
    const formatLocale = signal('de-AT');
    const root = { params: {}, firstChild: null } as unknown as ActivatedRouteSnapshot;
    await TestBed.configureTestingModule({
      imports: [AssistantPanelComponent],
      providers: [
        { provide: ASSISTANT_ENABLED, useValue: true },
        { provide: MM_FORMAT_LOCALE, useValue: formatLocale },
        { provide: Router, useValue: { events: new Subject(), url: '/', routerState: { snapshot: { root } } } },
        { provide: BreadCrumbService, useValue: { breadCrumbItems: new BehaviorSubject([]) } }
      ]
    }).compileComponents();
    const fixture = TestBed.createComponent(AssistantPanelComponent);
    const api = fixture.componentInstance as unknown as SessionDateApi;
    const session = { createdAt } as AssistantSessionSummary;

    expect(api.sessionDate(session)).toBe(expected('de-AT'));

    formatLocale.set('en-US');
    expect(api.sessionDate(session)).toBe(expected('en-US'));
  });
});
