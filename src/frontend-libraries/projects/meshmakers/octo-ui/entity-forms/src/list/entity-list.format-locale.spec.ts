import { formatDate, registerLocaleData } from '@angular/common';
import localeDeAt from '@angular/common/locales/de-AT';
import { Component, Directive, forwardRef, inject, LOCALE_ID, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router } from '@angular/router';
import { CommandSettingsService } from '@meshmakers/shared-services';
import {
  DataSourceBase,
  FetchDataOptions,
  FetchResult,
  FetchResultBase,
  ListViewComponent,
  MM_FORMAT_LOCALE,
  TableColumn,
} from '@meshmakers/shared-ui';
import { Observable, of } from 'rxjs';
import { toEntityListColumn } from './entity-list.component';

const VALID_UNTIL = new Date(2025, 0, 31, 14, 5, 0).toISOString();
const ROWS = [{ validUntil: VALID_UNTIL }];

@Directive({
  selector: '[mmTestEntityListDs]',
  standalone: true,
  providers: [{ provide: DataSourceBase, useExisting: forwardRef(() => RowsDataSourceDirective) }],
})
class RowsDataSourceDirective extends DataSourceBase {
  constructor() {
    super(inject(ListViewComponent));
  }

  public fetchData(_options: FetchDataOptions): Observable<FetchResult | null> {
    return of(new FetchResultBase(ROWS, ROWS.length));
  }
}

@Component({
  standalone: true,
  imports: [ListViewComponent, RowsDataSourceDirective],
  template: `
    <div style="height: 400px; display: flex;">
      <mm-list-view mmTestEntityListDs [columns]="columns" [persistListState]="false" style="flex: 1"></mm-list-view>
    </div>
  `,
})
class HostComponent {
  // The column `mm-entity-list` builds for a DATE_TIME attribute (display `date` is the default for dates).
  columns: TableColumn[] = [
    toEntityListColumn({ field: 'validUntil', label: 'Valid until', display: 'date', kind: 'attribute', valueType: 'DATE_TIME' }),
  ];
}

/**
 * Date cells of `mm-entity-list` follow the host's MM_FORMAT_LOCALE (AB#11195): its date columns are
 * `iso8601` cells of `mm-list-view`, which formats them in the library format locale; without the token
 * they keep `LOCALE_ID`, as before.
 */
describe('EntityListComponent date cells, format locale (AB#11195)', () => {
  beforeAll(() => registerLocaleData(localeDeAt, 'de-AT'));

  async function cellText(providers: unknown[]): Promise<string> {
    await TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [
        provideNoopAnimations(),
        { provide: LOCALE_ID, useValue: 'en-US' },
        { provide: Router, useValue: { navigate: vi.fn() } },
        { provide: CommandSettingsService, useValue: { navigateRelativeToRoute: {}, commandItems: [] } },
        ...(providers as never[]),
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return ((fixture.nativeElement as HTMLElement).querySelector('tbody')?.textContent ?? '').replace(/\s+/g, ' ');
  }

  const normalised = (text: string) => text.replace(/\s+/g, ' ');

  it('renders a date cell in MM_FORMAT_LOCALE de-AT under an en-US LOCALE_ID', async () => {
    const text = await cellText([{ provide: MM_FORMAT_LOCALE, useValue: signal('de-AT') }]);
    expect(text).toContain(normalised(formatDate(VALID_UNTIL, 'medium', 'de-AT')));
    expect(text).not.toContain(normalised(formatDate(VALID_UNTIL, 'medium', 'en-US')));
  });

  it('keeps LOCALE_ID without MM_FORMAT_LOCALE (behaviour before AB#11195)', async () => {
    const text = await cellText([]);
    expect(text).toContain(normalised(formatDate(VALID_UNTIL, 'medium', 'en-US')));
  });
});
