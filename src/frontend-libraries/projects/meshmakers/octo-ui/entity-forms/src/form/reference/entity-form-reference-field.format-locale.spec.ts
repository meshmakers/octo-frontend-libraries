import { registerLocaleData } from '@angular/common';
import localeDeAt from '@angular/common/locales/de-AT';
import { Component, input, LOCALE_ID, output, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { EntitySelectInputComponent, MM_FORMAT_LOCALE } from '@meshmakers/shared-ui';
import { of } from 'rxjs';
import { EntityFormGetReferenceOptionsDtoGQL } from '../../graphQL/getEntityFormReferenceOptions';
import { EntityFormGetReferenceOptionsWithAttributesDtoGQL } from '../../graphQL/getEntityFormReferenceOptionsWithAttributes';
import { EntityFormReferenceFieldComponent } from './entity-form-reference-field.component';
import { formatReferenceDisplayValue } from './reference-display-format';

/** Stand-in for shared-ui `mm-entity-select-input`. */
@Component({ selector: 'mm-entity-select-input', standalone: true, template: '' })
class EntitySelectInputStubComponent {
  readonly dataSource = input<unknown>();
  readonly dialogDataSource = input<unknown>();
  readonly multiSelect = input(false);
  readonly minSearchLength = input(3);
  readonly placeholder = input('');
  readonly dialogTitle = input('');
  readonly entitySelected = output<unknown>();
  readonly entitiesSelected = output<unknown[]>();
}

const VALID_FROM = '2025-03-01T08:30:00Z';
const DATE_STYLE = { dateStyle: 'medium', timeStyle: 'short' } as const;
const dateTimeAttribute = { attributeName: 'validFrom', valueType: 'DATE_TIME', isOptional: true, defaultValues: [], secret: false };

/**
 * Dates among the display attributes of a reference (the shown value and the picker options, which share
 * `formatReferenceDisplayValue`) follow the host's MM_FORMAT_LOCALE; without it the browser's locale,
 * as before (AB#11195).
 */
describe('EntityFormReferenceFieldComponent format locale (AB#11195)', () => {
  beforeAll(() => registerLocaleData(localeDeAt, 'de-AT'));

  async function shownLabel(providers: unknown[]): Promise<string | undefined> {
    const row = {
      rtId: 'c1', ckTypeId: 'System.Communication/HelmRepositoryConfiguration', rtWellKnownName: null, rtDisplayName: null,
      attributes: { items: [{ attributeName: 'name', value: 'Contract' }, { attributeName: 'validFrom', value: VALID_FROM }] }
    };
    await TestBed.configureTestingModule({
      imports: [EntityFormReferenceFieldComponent],
      providers: [
        { provide: LOCALE_ID, useValue: 'en-US' },
        { provide: EntityFormGetReferenceOptionsDtoGQL, useValue: { fetch: vi.fn().mockReturnValue(of({ data: null })) } },
        { provide: EntityFormGetReferenceOptionsWithAttributesDtoGQL, useValue: {
          fetch: vi.fn().mockReturnValue(of({ data: { runtime: { runtimeEntities: { totalCount: 1, items: [row] } } } }))
        } },
        ...(providers as never[])
      ]
    })
      .overrideComponent(EntityFormReferenceFieldComponent, {
        remove: { imports: [EntitySelectInputComponent] },
        add: { imports: [EntitySelectInputStubComponent] }
      })
      .compileComponents();
    const f = TestBed.createComponent(EntityFormReferenceFieldComponent);
    f.componentRef.setInput('targetCkTypeId', 'System.Communication/HelmRepositoryConfiguration');
    f.componentRef.setInput('displayAttributes', ['validFrom']);
    f.componentRef.setInput('displayAttributeInfo', [dateTimeAttribute]);
    f.componentInstance.writeValue([{ rtId: 'c1', ckTypeId: 'System.Communication/HelmRepositoryConfiguration', displayName: 'Contract' }]);
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    return (f.nativeElement as HTMLElement).querySelector('.mm-efref-name')?.textContent?.trim();
  }

  it('formats a date display attribute in MM_FORMAT_LOCALE de-AT under an en-US LOCALE_ID', async () => {
    const label = await shownLabel([{ provide: MM_FORMAT_LOCALE, useValue: signal('de-AT') }]);
    expect(label).toBe(`Contract · ${new Date(VALID_FROM).toLocaleString('de-AT', DATE_STYLE)}`);
    expect(label).not.toBe(`Contract · ${new Date(VALID_FROM).toLocaleString('en-US', DATE_STYLE)}`);
  });

  it('keeps the browser locale without MM_FORMAT_LOCALE (behaviour before AB#11195)', async () => {
    expect(await shownLabel([])).toBe(`Contract · ${new Date(VALID_FROM).toLocaleString(undefined, DATE_STYLE)}`);
  });

  it('keeps the browser locale for an invalid MM_FORMAT_LOCALE', async () => {
    expect(await shownLabel([{ provide: MM_FORMAT_LOCALE, useValue: signal('de AT') }]))
      .toBe(`Contract · ${new Date(VALID_FROM).toLocaleString(undefined, DATE_STYLE)}`);
  });

  it('never hands a malformed locale to Intl (formatReferenceDisplayValue)', () => {
    expect(formatReferenceDisplayValue(VALID_FROM, dateTimeAttribute, { locale: 'de AT' }))
      .toBe(new Date(VALID_FROM).toLocaleString(undefined, DATE_STYLE));
    expect(formatReferenceDisplayValue(VALID_FROM, { ...dateTimeAttribute, valueType: 'DATE' }, { locale: 'de_AT' }))
      .toBe(new Date(VALID_FROM).toLocaleDateString('de-AT', { dateStyle: 'medium' }));
  });
});
