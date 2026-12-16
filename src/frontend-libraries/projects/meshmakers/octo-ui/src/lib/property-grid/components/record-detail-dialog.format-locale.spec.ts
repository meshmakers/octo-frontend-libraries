import { registerLocaleData } from '@angular/common';
import localeDeAt from '@angular/common/locales/de-AT';
import { LOCALE_ID, signal, WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MM_FORMAT_LOCALE } from '@meshmakers/shared-ui';
import { RecordDetailDialogComponent } from './record-detail-dialog.component';
import { AttributeValueTypeDto } from '../models/property-grid.models';

interface Shown { key: string; formattedValue: string }

/** The record detail dialog follows the host's MM_FORMAT_LOCALE, also while it is open (AB#11195). */
describe('RecordDetailDialogComponent format locale (AB#11195)', () => {
  beforeAll(() => registerLocaleData(localeDeAt, 'de-AT'));

  const at = '2026-03-04T05:06:07Z';

  function create(value: unknown, type: AttributeValueTypeDto, formatLocale: WritableSignal<string> | null) {
    TestBed.configureTestingModule({
      imports: [RecordDetailDialogComponent],
      providers: [
        { provide: LOCALE_ID, useValue: 'en-US' },
        ...(formatLocale ? [{ provide: MM_FORMAT_LOCALE, useValue: formatLocale }] : [])
      ]
    });
    const fixture = TestBed.createComponent(RecordDetailDialogComponent);
    fixture.componentInstance.value = value;
    fixture.componentInstance.type = type;
    fixture.detectChanges();
    return fixture;
  }

  const shown = (props: Shown[], key: string): string | undefined => props.find(p => p.key === key)?.formattedValue;

  it('formats a record in the host locale and reformats it on a switch while open', () => {
    const formatLocale = signal('de-AT');
    const fixture = create({ amount: 1234.5, when: at }, AttributeValueTypeDto.RecordDto, formatLocale);
    const dialog = fixture.componentInstance;
    expect(shown(dialog.singleRecordProperties, 'amount')).toBe('1234,50');
    expect(shown(dialog.singleRecordProperties, 'when')).toBe(new Date(at).toLocaleString('de-AT'));

    formatLocale.set('en-US');
    TestBed.tick();
    expect(shown(dialog.singleRecordProperties, 'amount')).toBe('1234.50');
    expect(shown(dialog.singleRecordProperties, 'when')).toBe(new Date(at).toLocaleString('en-US'));
  });

  it('reformats a record array on a switch and keeps the search term and the expanded state', () => {
    const formatLocale = signal('en-US');
    const fixture = create([{ amount: 1.5 }, { amount: 2.25 }], AttributeValueTypeDto.RecordArrayDto, formatLocale);
    const dialog = fixture.componentInstance;
    dialog.searchTerm = 'amount';
    dialog.recordItems[1].expanded = false;

    formatLocale.set('de-AT');
    TestBed.tick();
    expect(dialog.recordItems.map(r => shown(r.properties, 'amount'))).toEqual(['1,50', '2,25']);
    expect(dialog.recordItems.map(r => r.expanded)).toEqual([true, false]);
    expect(dialog.searchTerm).toBe('amount');
  });

  it('keeps the locale-neutral number without MM_FORMAT_LOCALE (behaviour before AB#11195)', () => {
    const fixture = create({ amount: 1234.5 }, AttributeValueTypeDto.RecordDto, null);
    expect(shown(fixture.componentInstance.singleRecordProperties, 'amount')).toBe('1234.50');
  });
});
