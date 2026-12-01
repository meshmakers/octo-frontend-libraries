import {Component, signal} from '@angular/core';
import {TestBed} from '@angular/core/testing';
import {provideNoopAnimations} from '@angular/platform-browser/animations';
import {provideRouter, Router} from '@angular/router';
import {CONFIGURATION_SERVICE} from '@meshmakers/octo-services';
import {ThemeModeService} from '@meshmakers/octo-ui';
import {provideBrandingTesting} from '@meshmakers/octo-ui/branding';
import {AuthorizeService} from '@meshmakers/shared-auth';
import {BreadCrumbData, BreadCrumbService, CommandService, CommandSettingsService} from '@meshmakers/shared-services';
import {ShellNavNode} from '@meshmakers/shared-ui/shell';
import {provideTranslateService, TranslateService} from '@ngx-translate/core';
import {of} from 'rxjs';
import {AppComponent} from './app.component';

@Component({template: 'page'})
class PageStubComponent {}

const area: ShellNavNode = {
  id: 'area-data', text: 'Data', separator: false, selected: true, active: true, navigable: true, external: false,
  children: []
};

describe('AppComponent', () => {
  let configuration: {defaultTenant: string | null; connectionError: ReturnType<typeof signal<string | null>>; config: object};
  let allowedTenants: ReturnType<typeof signal<string[]>>;

  beforeEach(() => {
    configuration = {defaultTenant: 'starter-1', connectionError: signal<string | null>(null), config: {}};
    allowedTenants = signal<string[]>([]);
    const authorizeService = {
      isAuthenticated: signal(true),
      allowedTenants,
      user: signal({name: 'ada'}),
      issuer: signal('https://identity.local/'),
      tokenTenantId: signal('starter-1'),
      userInitials: signal('AL'),
      displayName: signal('Ada Lovelace'),
      sessionLoading: signal(false),
      roles: signal<string[]>([]),
      login: vi.fn(),
      logout: vi.fn(),
    };

    TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [
        provideNoopAnimations(),
        provideRouter([{path: ':tenantId', component: PageStubComponent}]),
        provideTranslateService(),
        provideBrandingTesting(),
        {provide: CONFIGURATION_SERVICE, useValue: configuration},
        {provide: AuthorizeService, useValue: authorizeService},
        {provide: BreadCrumbService, useValue: {breadCrumbItems: of([])}},
        {provide: CommandService, useValue: {drawerItems: of([])}},
        {provide: CommandSettingsService, useValue: {commandItems: [], navigateRelativeToRoute: null}},
        {provide: ThemeModeService, useValue: {preference: signal('system'), setPreference: vi.fn()}},
      ]
    });
  });

  async function render(url: string): Promise<HTMLElement> {
    await TestBed.inject(Router).navigateByUrl(url);
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('frames the page with the shell top bar', async () => {
    const element = await render('/starter-1');

    expect(element.querySelector('mm-shell-top-bar')).not.toBeNull();
    expect(element.querySelector('kendo-appbar')).toBeNull();
    expect(element.querySelector('kendo-drawer')).toBeNull();
  });

  it('shows the tenant read-only in data-app mode', async () => {
    const element = await render('/starter-1');

    expect(element.querySelector('.shell-tenant-name')?.textContent?.trim()).toBe('starter-1');
    expect(element.querySelector('mm-tenant-switcher')).toBeNull();
  });

  it('offers the tenant switcher in demo mode', async () => {
    configuration.defaultTenant = null;

    const element = await render('/octosystem');

    expect(element.querySelector('mm-tenant-switcher')).not.toBeNull();
    expect(element.querySelector('.shell-tenant-name')).toBeNull();
  });

  it('shows the connection-error panel instead of the shell when the platform cannot be reached', async () => {
    TestBed.inject(TranslateService).setTranslation('en', {STATUS: {CONNECTION: {DETAIL: 'Technische Angabe: {{detail}}'}}});
    TestBed.inject(TranslateService).use('en');
    configuration.connectionError.set('https://platform.local/');

    const element = await render('/starter-1');

    expect(element.querySelector('mm-shell-top-bar')).toBeNull();
    expect(element.querySelector('app-status-panel #connection-error-title')).not.toBeNull();
    expect(element.textContent).toContain('Technische Angabe: https://platform.local/');
  });

  it('shows the connection-error panel also without a technical detail', async () => {
    configuration.connectionError.set('');

    const element = await render('/starter-1');

    expect(element.querySelector('mm-shell-top-bar')).toBeNull();
    expect(element.querySelector('app-status-panel #connection-error-title')).not.toBeNull();
  });

  it('shows the no-access panel instead of the page for a tenant the user may not open', async () => {
    allowedTenants.set(['other']);

    const element = await render('/starter-1');

    expect(element.querySelector('#tenant-denied-title')).not.toBeNull();
    expect(element.querySelector('router-outlet')).toBeNull();
  });
});

function crumb(text: string): BreadCrumbData {
  return {text, labelTemplate: text, url: ''};
}

describe('AppComponent.beyondArea', () => {
  it('leaves out a trail that only repeats the space title', () => {
    expect(AppComponent.beyondArea([crumb('Data')], area)).toBe(false);
  });

  it('keeps a trail that goes deeper than the space', () => {
    expect(AppComponent.beyondArea([crumb('Data'), crumb('Entity details')], area)).toBe(true);
  });

  it('keeps any trail outside a space', () => {
    expect(AppComponent.beyondArea([crumb('Somewhere')], null)).toBe(true);
  });

  it('shows nothing for an empty trail', () => {
    expect(AppComponent.beyondArea([], area)).toBe(false);
  });
});
