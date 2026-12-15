import { Component, Directive, forwardRef, inject, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router } from '@angular/router';
import { CommandSettingsService } from '@meshmakers/shared-services';
import { Observable, of } from 'rxjs';

import { ListViewComponent } from './list-view.component';
import { TableColumn } from './list-view.model';
import { MM_LANGUAGE } from '../i18n/mm-translate';
import { DataSourceBase, FetchDataOptions } from '../data-sources/data-source-base';
import { FetchResult, FetchResultBase } from '../models/fetchResult';

const ROWS = [
  { name: 'alpha', state: 'PAID', note: 'a very long note' },
  { name: 'beta', state: 'OPEN', note: 'short' },
];

/** The host's language, shared by the provider and the formatter of the test columns. */
const language = signal('en');

const STATE_LABELS: Record<string, Record<string, string>> = {
  en: { PAID: 'Paid', OPEN: 'OPEN' },
  de: { PAID: 'Bezahlt', OPEN: 'Offen' },
};

const label = (value: unknown): string => STATE_LABELS[language()][String(value)] ?? String(value);

@Directive({
  selector: '[mmTestTitleDs]',
  standalone: true,
  providers: [{ provide: DataSourceBase, useExisting: forwardRef(() => TitleDataSourceDirective) }],
})
class TitleDataSourceDirective extends DataSourceBase {
  constructor() {
    super(inject(ListViewComponent));
  }

  public fetchData(_options: FetchDataOptions): Observable<FetchResult | null> {
    return of(new FetchResultBase(ROWS, ROWS.length));
  }
}

@Component({
  standalone: true,
  imports: [ListViewComponent, TitleDataSourceDirective],
  template: `
    <div style="height: 600px; display: flex;">
      <mm-list-view mmTestTitleDs [columns]="columns" style="flex: 1"></mm-list-view>
    </div>
  `,
})
class HostComponent {
  columns: TableColumn[] = [
    { field: 'name', displayName: 'Name', dataType: 'text' },
    {
      field: 'state',
      displayName: 'State',
      dataType: 'text',
      formatter: (value: unknown) => label(value),
      // The raw identifier as tooltip, only when the label differs from it.
      cellTitle: (item: unknown) => {
        const raw = String((item as { state: unknown }).state);
        return label(raw) !== raw ? raw : null;
      },
    },
    // cellTitle returning undefined falls back to the truncate tooltip.
    { field: 'note', displayName: 'Note', dataType: 'text', truncate: true, cellTitle: () => undefined },
  ];
}

/** AB#6168: `TableColumn.cellTitle` renders the `title` attribute of a grid cell. */
describe('ListViewComponent cellTitle (AB#6168)', () => {
  let fixture: ComponentFixture<HostComponent>;

  async function render(): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [
        provideNoopAnimations(),
        { provide: Router, useValue: { navigate: vi.fn() } },
        { provide: CommandSettingsService, useValue: { navigateRelativeToRoute: {}, commandItems: [] } },
        { provide: MM_LANGUAGE, useValue: language.asReadonly() },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function switchTo(lang: string): Promise<void> {
    language.set(lang);
    TestBed.tick();
    fixture.detectChanges();
    await fixture.whenStable();
  }

  /** Text and `title` of the content span of every body cell whose text is one of `texts`. */
  const cells = (texts: string[]): { text: string; title: string | null }[] =>
    Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('tbody td span'))
      .map((span) => ({ text: (span.textContent ?? '').trim(), title: span.getAttribute('title') }))
      .filter((cell) => texts.includes(cell.text));

  beforeEach(() => language.set('en'));
  afterEach(() => language.set('en'));

  it('renders the cellTitle as title and none when it returns null', async () => {
    await render();

    expect(cells(['Paid', 'OPEN'])).toEqual([
      { text: 'Paid', title: 'PAID' },
      { text: 'OPEN', title: null },
    ]);
  });

  it('renders no title on a column without cellTitle and without truncate', async () => {
    await render();

    expect(cells(['alpha', 'beta'])).toEqual([
      { text: 'alpha', title: null },
      { text: 'beta', title: null },
    ]);
  });

  it('falls back to the truncate tooltip when cellTitle returns undefined', async () => {
    await render();

    expect(cells(['a very long note'])).toEqual([{ text: 'a very long note', title: 'a very long note' }]);
  });

  it('every column header shows its title as tooltip, so a cut header can be read (AB#6082 M8a)', async () => {
    await render();

    const headers = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('thead .k-column-title'))
      .map((span) => ({ text: (span.textContent ?? '').trim(), title: span.getAttribute('title') }));
    expect(headers).toEqual(expect.arrayContaining([
      { text: 'Name', title: 'Name' },
      { text: 'State', title: 'State' },
      { text: 'Note', title: 'Note' },
    ]));
  });

  it('after a language switch the text changes while the title stays the raw identifier', async () => {
    await render();
    await switchTo('de');

    expect(cells(['Bezahlt', 'Offen'])).toEqual([
      { text: 'Bezahlt', title: 'PAID' },
      { text: 'Offen', title: 'OPEN' },
    ]);
  });
});
