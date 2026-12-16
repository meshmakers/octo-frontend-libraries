import type { MockedObject } from 'vitest';
import { signal } from '@angular/core';
import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import EN from '../../../i18n/en.json';
import DE from '../../../i18n/de.json';
import { MM_LANGUAGE, MM_TRANSLATE, interpolateMm, lookupMmTable } from '../i18n/mm-translate';
import { NotificationDisplayService } from '../services/notification-display.service';
import { CopyableTextComponent } from './copyable-text.component';
import { COPYABLE_TEXT_I18N_PREFIX, DEFAULT_COPYABLE_TEXT_MESSAGES } from './copyable-text.messages';

/** AB#6082 M8b: the copy button and its notifications follow the host language. */
describe('CopyableTextComponent texts (AB#6082)', () => {
  const language = signal('de');
  let notifications: MockedObject<NotificationDisplayService>;

  function create() {
    notifications = {
      showSuccess: vi.fn(),
      showError: vi.fn()
    } as unknown as MockedObject<NotificationDisplayService>;
    TestBed.configureTestingModule({
      imports: [CopyableTextComponent],
      providers: [
        { provide: NotificationDisplayService, useValue: notifications },
        { provide: MM_LANGUAGE, useValue: language.asReadonly() },
        {
          provide: MM_TRANSLATE,
          useValue: (key: string, params?: Record<string, unknown>) => {
            const text = language() === 'de' ? lookupMmTable(DE, key) : undefined;
            return text === undefined ? undefined : interpolateMm(text, params);
          }
        }
      ]
    });
    const fixture = TestBed.createComponent(CopyableTextComponent);
    fixture.componentInstance.value = 'abc';
    fixture.detectChanges();
    return fixture;
  }

  beforeEach(() => language.set('de'));

  it('mirrors every default in en.json and has a German text for it', () => {
    for (const [member, text] of Object.entries(DEFAULT_COPYABLE_TEXT_MESSAGES)) {
      const key = `${COPYABLE_TEXT_I18N_PREFIX}.${member}`;
      expect(lookupMmTable(EN, key), key).toBe(text);
      expect(lookupMmTable(DE, key), key).toBeTruthy();
      expect(lookupMmTable(DE, key), key).not.toBe(text);
    }
  });

  it('shows the button title and the success notification in German', fakeAsync(() => {
    const fixture = create();
    const button = fixture.debugElement.query(By.css('.copy-button')).nativeElement as HTMLButtonElement;
    expect(button.getAttribute('title')).toBe('In die Zwischenablage kopieren');

    vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    button.click();
    tick();

    expect(notifications.showSuccess).toHaveBeenCalledWith('Wert in die Zwischenablage kopiert', 2000);
  }));

  it('shows the error notification in German', fakeAsync(() => {
    const fixture = create();
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'));
    vi.spyOn(console, 'error').mockReturnValue(undefined);
    (fixture.debugElement.query(By.css('.copy-button')).nativeElement as HTMLButtonElement).click();
    tick();

    expect(notifications.showError).toHaveBeenCalledWith('Kopieren in die Zwischenablage fehlgeschlagen');
  }));

  it('keeps a title the host sets', () => {
    const fixture = create();
    fixture.componentRef.setInput('buttonTitle', 'Copy id');
    fixture.detectChanges();
    expect((fixture.debugElement.query(By.css('.copy-button')).nativeElement as HTMLElement).getAttribute('title')).toBe('Copy id');
  });
});
