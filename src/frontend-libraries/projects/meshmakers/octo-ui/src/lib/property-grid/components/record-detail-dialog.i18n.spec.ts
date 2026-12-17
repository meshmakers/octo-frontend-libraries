import { registerLocaleData } from '@angular/common';
import localeDeAt from '@angular/common/locales/de-AT';
import { Component, LOCALE_ID, ViewChild, WritableSignal, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { WindowContainerDirective, WindowRef, WindowService } from '@progress/kendo-angular-dialog';
import { MM_FORMAT_LOCALE, MM_LANGUAGE, MM_TRANSLATE, MmTranslationTable, lookupMmTable } from '@meshmakers/shared-ui';
import EN from '../../../../i18n/en.json';
import DE from '../../../../i18n/de.json';
import { octoUiTextKey } from '../../texts/octo-ui-texts';
import { AttributeValueTypeDto } from '../models/property-grid.models';
import { DEFAULT_PROPERTY_GRID_MESSAGES, PROPERTY_GRID_I18N_AREA } from '../property-grid.messages';
import { RecordDetailDialogComponent } from './record-detail-dialog.component';
import { PropertyValueDisplayComponent } from './property-value-display.component';

/** A host translation store as ngx-translate would answer it: `undefined` for unknown keys and in English. */
function host(table: MmTranslationTable, language: () => string) {
  return (key: string): string | undefined => (language() === 'de' ? lookupMmTable(table, key) : undefined);
}

/**
 * The property count in the header of a record ("2 properties") and the window title come from the octo-ui
 * texts, follow a language switch and format the number in the host's format locale (AB#11208).
 */
describe('RecordDetailDialogComponent texts (AB#11208)', () => {
  beforeAll(() => registerLocaleData(localeDeAt, 'de-AT'));

  function create(value: unknown, options: { language?: WritableSignal<string>; formatLocale?: WritableSignal<string> } = {}) {
    const { language, formatLocale } = options;
    const languageProviders = language
      ? [{ provide: MM_LANGUAGE, useValue: language.asReadonly() }, { provide: MM_TRANSLATE, useValue: host(DE, language) }]
      : [];
    TestBed.configureTestingModule({
      imports: [RecordDetailDialogComponent],
      providers: [
        { provide: LOCALE_ID, useValue: 'en-US' },
        ...languageProviders,
        ...(formatLocale ? [{ provide: MM_FORMAT_LOCALE, useValue: formatLocale }] : []),
      ],
    });
    const fixture = TestBed.createComponent(RecordDetailDialogComponent);
    fixture.componentInstance.attributeName = 'meterReadings';
    fixture.componentInstance.value = value;
    fixture.componentInstance.type = AttributeValueTypeDto.RecordArrayDto;
    fixture.componentInstance.recompute();
    fixture.detectChanges();
    return fixture;
  }

  const headers = (fixture: ReturnType<typeof create>): string[] =>
    Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('.array-item-summary')).map(e => e.textContent?.trim() ?? '');

  const records = [{ a: 1 }, { a: 1, b: 2 }];

  it('en.json mirrors the new English defaults, de.json translates them with both plural forms', () => {
    for (const member of ['recordPropertiesOne', 'recordPropertiesMany'] as const) {
      const key = octoUiTextKey(PROPERTY_GRID_I18N_AREA, member);
      expect(lookupMmTable(EN, key), key).toBe(DEFAULT_PROPERTY_GRID_MESSAGES[member]);
    }
    expect(lookupMmTable(DE, octoUiTextKey(PROPERTY_GRID_I18N_AREA, 'recordPropertiesOne'))).toBe('{count} Eigenschaft');
    expect(lookupMmTable(DE, octoUiTextKey(PROPERTY_GRID_I18N_AREA, 'recordPropertiesMany'))).toBe('{count} Eigenschaften');
  });

  it('shows the English singular and plural without a host translation', () => {
    const fixture = create(records);
    expect(headers(fixture)).toEqual(['1 property', '2 properties']);
  });

  it('shows the German texts and follows a language switch while open', () => {
    const language = signal('de');
    const fixture = create(records, { language });
    expect(headers(fixture)).toEqual(['1 Eigenschaft', '2 Eigenschaften']);

    language.set('en');
    fixture.detectChanges();
    expect(headers(fixture)).toEqual(['1 property', '2 properties']);
  });

  it('formats the count in the host format locale and follows a switch', () => {
    // Only the header is read: the record stays collapsed, because jsdom needs many seconds for a grid of 1234 rows.
    vi.spyOn(RecordDetailDialogComponent.prototype, 'isRecordExpanded').mockReturnValue(false);
    const many = Object.fromEntries(Array.from({ length: 1234 }, (_, i) => [`p${i}`, i]));
    const formatLocale = signal('de-AT');
    const fixture = create([many, { a: 1 }], { language: signal('de'), formatLocale });
    expect(headers(fixture)[0]).toBe(`${new Intl.NumberFormat('de-AT').format(1234)} Eigenschaften`);

    formatLocale.set('en-US');
    fixture.detectChanges();
    expect(headers(fixture)[0]).toBe('1,234 Eigenschaften');
  });
});

/**
 * The title users see: the record detail window is opened from a property value display through the real Kendo
 * `WindowService`, and the title bar of the window in the DOM is read. Kendo takes the title once at open; the
 * display keeps it in the current language and format locale while the window is open (AB#11208).
 */
@Component({
  selector: 'mm-test-window-host',
  standalone: true,
  imports: [PropertyValueDisplayComponent, WindowContainerDirective],
  template: `<mm-property-value-display /><div kendoWindowContainer></div>`,
})
class WindowHostComponent {
  @ViewChild(PropertyValueDisplayComponent, { static: true }) display!: PropertyValueDisplayComponent;
}

describe('record detail window title (AB#11208)', () => {
  beforeAll(() => registerLocaleData(localeDeAt, 'de-AT'));

  afterEach(() => TestBed.resetTestingModule());

  function open(value: unknown[], options: { language: WritableSignal<string>; formatLocale?: WritableSignal<string> }) {
    TestBed.configureTestingModule({
      imports: [WindowHostComponent],
      providers: [
        provideNoopAnimations(),
        { provide: LOCALE_ID, useValue: 'en-US' },
        { provide: MM_LANGUAGE, useValue: options.language.asReadonly() },
        { provide: MM_TRANSLATE, useValue: host(DE, options.language) },
        ...(options.formatLocale ? [{ provide: MM_FORMAT_LOCALE, useValue: options.formatLocale }] : []),
      ],
    });
    const fixture = TestBed.createComponent(WindowHostComponent);
    const display = fixture.componentInstance.display;
    display.attributeName = 'sorting';
    display.value = value;
    display.type = AttributeValueTypeDto.RecordArrayDto;
    fixture.detectChanges();
    const opened = vi.spyOn(TestBed.inject(WindowService), 'open');
    display.openDetailDialog(new Event('click'));
    fixture.detectChanges();
    const ref = opened.mock.results[0].value as WindowRef;
    return { fixture, ref };
  }

  /** The text in the title bar of the open window. */
  const shownTitle = (): string | undefined =>
    document.querySelector('kendo-window .k-window-title')?.textContent?.trim();

  it('follows a language switch while the window is open', () => {
    const language = signal('de');
    const { fixture } = open([{ a: 1 }, { b: 2 }], { language });
    expect(shownTitle()).toBe('Sorting (2 Records)');

    language.set('en');
    fixture.detectChanges();
    expect(shownTitle()).toBe('Sorting (2 records)');

    language.set('de');
    fixture.detectChanges();
    expect(shownTitle()).toBe('Sorting (2 Records)');
  });

  it('formats the count in the format locale and follows a switch', () => {
    const formatLocale = signal('de-AT');
    // Only the title is read: the window lists no records, because jsdom needs far too long to render 1234 of them.
    vi.spyOn(RecordDetailDialogComponent.prototype, 'visibleRecords', 'get').mockReturnValue([]);
    const records = Array.from({ length: 1234 }, (_, i) => ({ i }));
    const { fixture } = open(records, { language: signal('en'), formatLocale });
    expect(shownTitle()).toBe(`Sorting (${new Intl.NumberFormat('de-AT').format(1234)} records)`);

    formatLocale.set('en-US');
    fixture.detectChanges();
    expect(shownTitle()).toBe('Sorting (1,234 records)');
  });

  it('stops following once the window is closed', () => {
    const language = signal('de');
    const { fixture, ref } = open([{ a: 1 }, { b: 2 }], { language });
    const setInput = vi.spyOn(ref.window, 'setInput');
    language.set('en');
    fixture.detectChanges();
    expect(setInput).toHaveBeenCalledWith('title', 'Sorting (2 records)');
    setInput.mockClear();

    language.set('de');
    ref.close();
    fixture.detectChanges();

    language.set('en');
    fixture.detectChanges();
    expect(setInput).not.toHaveBeenCalled();
  });
});
