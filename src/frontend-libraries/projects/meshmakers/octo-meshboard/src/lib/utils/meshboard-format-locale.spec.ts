import { registerLocaleData } from '@angular/common';
import localeDeAt from '@angular/common/locales/de-AT';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MM_FORMAT_LOCALE } from '@meshmakers/shared-ui';
import { MESHBOARD_LANGUAGE, injectMeshBoardFormatLocale } from './meshboard-language';
import { formatTableCellValue } from './meshboard-datetime';
import { formatWidgetNumber, WIDGET_NUMBER_LOCALE } from './widget-data-utils';
import { injectCockpitWidgetMessages } from '../cockpit/cockpit-messages';

/**
 * AB#11195: widget and cockpit formats follow the host's MM_FORMAT_LOCALE (the Studio's en-US / en-GB /
 * de-AT), ahead of the host language of MESHBOARD_LANGUAGE (`en` / `de`); without the token nothing changes.
 */
describe('MeshBoard format locale (AB#11195)', () => {
  beforeAll(() => registerLocaleData(localeDeAt, 'de-AT'));

  function formatLocaleWith(providers: unknown[]) {
    TestBed.configureTestingModule({ providers: providers as never[] });
    return TestBed.runInInjectionContext(() => injectMeshBoardFormatLocale());
  }

  it('prefers MM_FORMAT_LOCALE over MESHBOARD_LANGUAGE and follows a switch without a reload', () => {
    const formatLocale = signal('en-GB');
    const locale = formatLocaleWith([
      { provide: MM_FORMAT_LOCALE, useValue: formatLocale },
      { provide: MESHBOARD_LANGUAGE, useValue: signal('en') }
    ]);
    expect(locale()).toBe('en-GB');
    expect(formatTableCellValue('2026-09-28T10:45:30Z', 'Europe/Vienna', locale())).toBe('28/09/2026 12:45:30');

    formatLocale.set('de-AT');
    expect(locale()).toBe('de-AT');
    expect(formatWidgetNumber(1234.5, 1, 'exact', locale())).toBe(formatWidgetNumber(1234.5, 1, 'exact', 'de-AT'));
  });

  it('keeps the host language without MM_FORMAT_LOCALE (behaviour before AB#11195)', () => {
    expect(formatLocaleWith([{ provide: MESHBOARD_LANGUAGE, useValue: 'en' }])()).toBe('en');
  });

  it('is null without either token, so widgets keep their fixed default', () => {
    expect(formatLocaleWith([])()).toBeNull();
    expect(WIDGET_NUMBER_LOCALE).toBe('de-AT');
  });

  it('ignores an invalid MM_FORMAT_LOCALE and falls back to the host language', () => {
    expect(formatLocaleWith([
      { provide: MM_FORMAT_LOCALE, useValue: signal('de AT') },
      { provide: MESHBOARD_LANGUAGE, useValue: 'de' }
    ])()).toBe('de');
  });

  it('gives the cockpit widgets the format locale as numberLocale', () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: MM_FORMAT_LOCALE, useValue: signal('en-US') },
        { provide: MESHBOARD_LANGUAGE, useValue: 'en' }
      ]
    });
    const messages = TestBed.runInInjectionContext(() => injectCockpitWidgetMessages());
    expect(messages().numberLocale).toBe('en-US');
  });
});
