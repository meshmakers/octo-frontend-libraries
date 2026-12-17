import { registerLocaleData } from '@angular/common';
import localeDeAt from '@angular/common/locales/de-AT';
import { LOCALE_ID, signal, WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MM_FORMAT_LOCALE } from '@meshmakers/shared-ui';
import { PropertyValueDisplayComponent } from './property-value-display.component';
import { AttributeValueTypeDto } from '../models/property-grid.models';

/** Dates and numbers of the property grid follow the host's MM_FORMAT_LOCALE (AB#11195). */
describe('PropertyValueDisplayComponent format locale (AB#11195)', () => {
  beforeAll(() => registerLocaleData(localeDeAt, 'de-AT'));

  const at = '2026-03-04T05:06:07Z';

  function create(value: unknown, type: AttributeValueTypeDto, formatLocale: WritableSignal<string | null> | null, localeId = 'en-US') {
    TestBed.configureTestingModule({
      imports: [PropertyValueDisplayComponent],
      providers: [
        { provide: LOCALE_ID, useValue: localeId },
        ...(formatLocale ? [{ provide: MM_FORMAT_LOCALE, useValue: formatLocale }] : [])
      ]
    });
    const fixture = TestBed.createComponent(PropertyValueDisplayComponent);
    fixture.componentInstance.value = value;
    fixture.componentInstance.type = type;
    fixture.detectChanges();
    return fixture;
  }

  it('formats a double and a date in the host format locale and follows a switch without a reload', () => {
    const formatLocale = signal<string | null>('de-AT');
    const double = create(1234.5, AttributeValueTypeDto.DoubleDto, formatLocale);
    expect(double.componentInstance.formattedValue).toBe('1234,50');

    formatLocale.set('en-US');
    TestBed.tick();
    expect(double.componentInstance.formattedValue).toBe('1234.50');
  });

  it('recomputes when the host locale appears although the resolved locale stays the same', () => {
    // LOCALE_ID de-AT: the resolved locale is de-AT before and after, only the host value changes.
    const formatLocale = signal<string | null>(null);
    const double = create(1234.5, AttributeValueTypeDto.DoubleDto, formatLocale, 'de-AT');
    expect(double.componentInstance.formattedValue).toBe('1234.50');

    formatLocale.set('de-AT');
    TestBed.tick();
    expect(double.componentInstance.formattedValue).toBe('1234,50');
  });

  it('formats a date time in the host format locale', () => {
    const fixture = create(at, AttributeValueTypeDto.DateTimeDto, signal<string | null>('de-AT'));
    expect(fixture.componentInstance.formattedValue).toBe(new Date(at).toLocaleString('de-AT'));
  });

  it('keeps the locale-neutral number without MM_FORMAT_LOCALE (behaviour before AB#11195)', () => {
    const fixture = create(1234.5, AttributeValueTypeDto.DoubleDto, null);
    expect(fixture.componentInstance.formattedValue).toBe('1234.50');
  });
});
