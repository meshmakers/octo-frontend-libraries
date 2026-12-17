import { Component, Provider, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { CronBuilderComponent } from './cron-builder.component';
import { CronBuilderConfig } from './cron-builder.models';
import { MM_FORMAT_LOCALE } from '../i18n/mm-format-locale';
import { MM_LANGUAGE } from '../i18n/mm-translate';

@Component({
  standalone: true,
  imports: [CronBuilderComponent, ReactiveFormsModule],
  template: `
    <form (submit)="onSubmit($event)">
      <mm-cron-builder [formControl]="cron" [config]="config()"></mm-cron-builder>
      <button type="submit" class="host-submit">Save</button>
    </form>
  `
})
class HostComponent {
  readonly cron = new FormControl('0 */5 * * * *');
  readonly config = signal<CronBuilderConfig>({});
  submitted = 0;

  onSubmit(event: Event): void {
    event.preventDefault();
    this.submitted++;
  }
}

function render(config: CronBuilderConfig = {}) {
  const fixture = TestBed.configureTestingModule({ imports: [HostComponent] }).createComponent(HostComponent);
  fixture.componentInstance.config.set(config);
  fixture.detectChanges();
  return fixture;
}

describe('CronBuilderComponent', () => {
  it('never submits the form it is placed in, while the form itself still submits', () => {
    const fixture = render();
    const element = fixture.nativeElement as HTMLElement;
    const buttons = [...element.querySelectorAll('mm-cron-builder button')] as HTMLButtonElement[];

    expect(buttons.length).toBeGreaterThan(0);
    expect(buttons.filter(button => button.type !== 'button')).toEqual([]);

    buttons.forEach(button => button.click());
    expect(fixture.componentInstance.submitted).toBe(0);

    (element.querySelector('.host-submit') as HTMLButtonElement).click();
    expect(fixture.componentInstance.submitted).toBe(1);
  });

  it('offers only the schedule types it is given', () => {
    const tabs = (fixture: ReturnType<typeof render>) =>
      [...(fixture.nativeElement as HTMLElement).querySelectorAll('.k-tabstrip-item')].map(tab => tab.textContent?.trim());

    expect(tabs(render())).toEqual(['Seconds', 'Minutes', 'Hourly', 'Daily', 'Weekly', 'Monthly', 'Custom']);
    TestBed.resetTestingModule();
    expect(tabs(render({ scheduleTypes: ['daily', 'weekly', 'custom'] }))).toEqual(['Daily', 'Weekly', 'Custom']);
  });

  it('selects a tab it offers when the schedule type of its value is not offered', () => {
    const fixture = render({ scheduleTypes: ['weekly'] });
    const selected = [...(fixture.nativeElement as HTMLElement).querySelectorAll('.k-tabstrip-item[aria-selected="true"]')]
      .map(tab => tab.textContent?.trim());

    expect(selected).toEqual(['Weekly']);
    expect(fixture.componentInstance.cron.value).toBe('0 */5 * * * *');
  });
});

describe('CronBuilderComponent with a stored Quartz-style expression', () => {
  function renderWith(stored: string) {
    const fixture = TestBed.configureTestingModule({ imports: [HostComponent], providers: [provideNoopAnimations()] })
      .createComponent(HostComponent);
    fixture.componentInstance.cron.setValue(stored);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    return {
      fixture,
      selectedTab: () => [...element.querySelectorAll('.k-tabstrip-item[aria-selected="true"]')].map(tab => tab.textContent?.trim()),
      shownExpression: () => element.querySelector('.expression-value')?.textContent?.trim(),
      humanReadable: () => element.querySelector('.human-readable span')?.textContent?.trim()
    };
  }

  const cases = [
    { stored: '0 * * * * ?', tab: 'Minutes', text: 'Every minute' },
    { stored: '0 0/5 * * * ?', tab: 'Minutes', text: 'Every 5 minutes' },
    { stored: '0 0 12 ? * MON-FRI', tab: 'Daily', text: 'At 12:00, Monday through Friday' }
  ];

  for (const { stored, tab, text } of cases) {
    it(`opens "${stored}" on the ${tab} tab, describes it as "${text}" and keeps the stored text`, () => {
      const view = renderWith(stored);

      expect(view.selectedTab()).toEqual([tab]);
      expect(view.humanReadable()).toBe(text);
      expect(view.shownExpression()).toBe(stored);
      expect(view.fixture.componentInstance.cron.value).toBe(stored);
      expect(view.fixture.componentInstance.cron.dirty).toBe(false);
    });
  }

  it('opens an expression no simple tab can produce on the Custom tab and keeps the stored text', () => {
    const stored = '0 0 9-17 ? * MON-FRI';
    const view = renderWith(stored);

    expect(view.selectedTab()).toEqual(['Custom']);
    expect(view.humanReadable()).toContain('between 09:00 and 17:00');
    expect(view.humanReadable()).toContain('Monday through Friday');
    expect(view.shownExpression()).toBe(stored);
    expect(view.fixture.componentInstance.cron.value).toBe(stored);
  });

  it('opens a stored expression it cannot read on the Custom tab, shows the stored text and writes nothing', async () => {
    const stored = '*/5 * * * *';
    const view = renderWith(stored);

    expect(view.selectedTab()).toEqual(['Custom']);
    expect(view.shownExpression()).toBe(stored);
    await view.fixture.whenStable();
    view.fixture.detectChanges();
    const customFields = [...(view.fixture.nativeElement as HTMLElement).querySelectorAll('.custom-field input')]
      .map(input => (input as HTMLInputElement).value);
    expect(customFields).toEqual(['0', '*/5', '*', '*', '*', '*']);
    expect(view.fixture.componentInstance.cron.value).toBe(stored);
    expect(view.fixture.componentInstance.cron.dirty).toBe(false);
  });

  it('never replaces a stored expression written after the user worked with the builder for another value', () => {
    const view = renderWith('0 * * * * ?');
    const hourlyTab = [...(view.fixture.nativeElement as HTMLElement).querySelectorAll('.k-tabstrip-item')]
      .find(tab => tab.textContent?.trim() === 'Hourly') as HTMLElement;
    hourlyTab.click();
    view.fixture.detectChanges();
    expect(view.selectedTab()).toEqual(['Hourly']);

    const control = view.fixture.componentInstance.cron;
    const stored = '0 0 12 ? * MON-FRI';
    const emitted: (string | null)[] = [];
    control.valueChanges.subscribe(value => emitted.push(value));
    control.reset(stored);
    view.fixture.detectChanges();

    expect(view.selectedTab()).toEqual(['Daily']);
    expect(view.humanReadable()).toBe('At 12:00, Monday through Friday');
    expect(view.shownExpression()).toBe(stored);
    expect(control.value).toBe(stored);
    expect(emitted).toEqual([stored]);
    expect(control.dirty).toBe(false);
  });
});

describe('CronBuilderComponent locale', () => {
  it('describes the schedule in the locale of its config and follows a new config at once', () => {
    const fixture = TestBed.configureTestingModule({ imports: [HostComponent], providers: [provideNoopAnimations()] })
      .createComponent(HostComponent);
    fixture.componentInstance.cron.setValue('0 * * * * ?');
    fixture.componentInstance.config.set({ locale: 'de' });
    fixture.detectChanges();
    const humanReadable = () => (fixture.nativeElement as HTMLElement).querySelector('.human-readable span')?.textContent?.trim();
    expect(humanReadable()).toBe('Jede Minute');

    fixture.componentInstance.config.set({ locale: 'en' });
    fixture.detectChanges();
    expect(humanReadable()).toBe('Every minute');

    fixture.componentInstance.config.set({ locale: 'de' });
    fixture.detectChanges();
    expect(humanReadable()).toBe('Jede Minute');
    expect(fixture.componentInstance.cron.dirty).toBe(false);
  });
});

describe('CronBuilderComponent next execution dates (AB#11195)', () => {
  /**
   * The options of `formatNextExecution`. The specs compare the rendered first run with the same
   * `toLocaleString` call of its own date, so they hold for every date and every ICU version (month
   * abbreviations such as en-GB "Sept" differ between ICU releases and months).
   */
  const NEXT_EXECUTION_OPTIONS: Intl.DateTimeFormatOptions = {
    weekday: 'short', year: 'numeric', month: 'short', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
  };

  function renderWith(config: CronBuilderConfig, providers: Provider[]) {
    const fixture = TestBed.configureTestingModule({ imports: [HostComponent], providers: [provideNoopAnimations(), ...providers] })
      .createComponent(HostComponent);
    fixture.componentInstance.cron.setValue('0 0 * * * ?');
    fixture.componentInstance.config.set(config);
    fixture.detectChanges();
    const builder = fixture.debugElement.query(By.directive(CronBuilderComponent)).componentInstance as unknown as {
      dateLocale: () => string;
      nextExecutions: () => Date[];
    };
    const firstRun = () => (fixture.nativeElement as HTMLElement).querySelector('.next-executions-list li')?.textContent?.trim();
    /** The first run of the schedule as `locale` writes it with the component's options. */
    const firstRunIn = (locale: string): string => {
      const first = builder.nextExecutions()[0];
      expect(first).toBeInstanceOf(Date);
      return first.toLocaleString(locale, NEXT_EXECUTION_OPTIONS).trim();
    };
    return { fixture, dateLocale: () => builder.dateLocale(), firstRun, firstRunIn };
  }

  it('formats in the host format locale even when config.locale names the language (en-GB + en)', () => {
    const { dateLocale, firstRun, firstRunIn } = renderWith({ locale: 'en' }, [{ provide: MM_FORMAT_LOCALE, useValue: signal('en-GB') }]);
    expect(dateLocale()).toBe('en-GB');
    // en-GB puts the day before the month ("Thu, 17 Dec 2026, …"), en-US after it ("Thu, Dec 17, 2026, …").
    expect(firstRunIn('en-GB')).not.toBe(firstRunIn('en-US'));
    expect(firstRun()).toBe(firstRunIn('en-GB'));
  });

  it('follows the host format locale without config.locale', () => {
    const { dateLocale } = renderWith({}, [{ provide: MM_FORMAT_LOCALE, useValue: signal('en-GB') }]);
    expect(dateLocale()).toBe('en-GB');
  });

  it('uses config.locale when the host format locale is invalid or missing', () => {
    const host = signal<string | null>('not a locale');
    const { fixture, dateLocale } = renderWith({ locale: 'de' }, [{ provide: MM_FORMAT_LOCALE, useValue: host }]);
    expect(dateLocale()).toBe('de');
    host.set(null);
    fixture.detectChanges();
    expect(dateLocale()).toBe('de');
  });

  it('keeps the behaviour before AB#11195 without the token: config.locale, else MM_LANGUAGE, else en', () => {
    expect(renderWith({ locale: 'de' }, []).dateLocale()).toBe('de');
    TestBed.resetTestingModule();
    expect(renderWith({}, [{ provide: MM_LANGUAGE, useValue: signal('de') }]).dateLocale()).toBe('de');
    TestBed.resetTestingModule();
    const { dateLocale, firstRun, firstRunIn } = renderWith({}, []);
    expect(dateLocale()).toBe('en');
    expect(firstRun()).toBe(firstRunIn('en'));
  });

  it('never hands a malformed config.locale to toLocaleString: the dates fall back to English', () => {
    const { dateLocale, firstRun, firstRunIn } = renderWith({ locale: 'de AT' }, []);
    expect(dateLocale()).toBe('en');
    expect(firstRun()).toBe(firstRunIn('en'));
  });
});
