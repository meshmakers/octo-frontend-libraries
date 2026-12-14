import { ChangeDetectionStrategy, Component, Input, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  AuthorizeService,
  LOGIN_APP_BAR_MESSAGES,
  LoginAppBarMessages,
  SharedAuthMessagesSource,
} from '@meshmakers/shared-auth';
import { LoginAppBarSectionComponent } from './login-app-bar-section.component';

// eslint-disable-next-line @angular-eslint/component-selector
@Component({ selector: 'button[kendoButton]', template: '<ng-content></ng-content>', changeDetection: ChangeDetectionStrategy.Eager })
class MockButtonComponent {
  @Input() themeColor: string | undefined;
  @Input() size: string | undefined;
  @Input() fillMode: string | undefined;
}

describe('LoginAppBarSectionComponent texts', () => {
  function create(source?: SharedAuthMessagesSource<LoginAppBarMessages>) {
    TestBed.configureTestingModule({
      imports: [LoginAppBarSectionComponent],
      providers: [
        {
          provide: AuthorizeService,
          useValue: { sessionLoading: signal(false), isAuthenticated: signal(false), user: signal(null), issuer: signal(null) },
        },
        ...(source ? [{ provide: LOGIN_APP_BAR_MESSAGES, useValue: source }] : []),
      ],
    }).overrideComponent(LoginAppBarSectionComponent, { set: { imports: [MockButtonComponent] } });
    const fixture = TestBed.createComponent(LoginAppBarSectionComponent);
    fixture.componentInstance.showRegister = true;
    fixture.detectChanges();
    return fixture;
  }

  const labels = (el: HTMLElement) => Array.from(el.querySelectorAll('button')).map(b => b.textContent?.trim());

  it('a consumer without LOGIN_APP_BAR_MESSAGES sees the English labels', () => {
    expect(labels(create().nativeElement)).toEqual(['Register', 'Login']);
  });

  it('follows a language switch (DE, then EN)', () => {
    const language = signal('de');
    const fixture = create(() => (language() === 'de' ? { register: 'Registrieren', login: 'Anmelden' } : {}));
    expect(labels(fixture.nativeElement)).toEqual(['Registrieren', 'Anmelden']);

    language.set('en');
    fixture.detectChanges();
    expect(labels(fixture.nativeElement)).toEqual(['Register', 'Login']);
  });

  it('a host override of one label wins, the others keep their default', () => {
    expect(labels(create({ login: 'Sign in' }).nativeElement)).toEqual(['Register', 'Sign in']);
  });
});
