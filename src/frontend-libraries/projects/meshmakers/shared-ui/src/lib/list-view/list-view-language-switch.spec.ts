import { Component, Directive, forwardRef, inject, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router } from '@angular/router';
import { CommandSettingsService } from '@meshmakers/shared-services';
import { Observable, of } from 'rxjs';

import { ListViewComponent } from './list-view.component';
import { ListViewMessages, MM_LIST_VIEW_MESSAGES, TableColumn } from './list-view.model';
import { MM_LANGUAGE } from '../i18n/mm-translate';
import { DataSourceBase, FetchDataOptions } from '../data-sources/data-source-base';
import { FetchResult, FetchResultBase } from '../models/fetchResult';

const ROWS = [
  { name: 'alpha', state: 'PAID', enabled: true },
  { name: 'beta', state: 'OPEN', enabled: false },
];

/** The host's language, shared by the providers and the formatter of the test columns. */
const language = signal('en');

const STATE_LABELS: Record<string, Record<string, string>> = {
  en: { PAID: 'Paid', OPEN: 'Open' },
  de: { PAID: 'Bezahlt', OPEN: 'Offen' },
};

let fetchCount = 0;

@Directive({
  selector: '[mmTestLangDs]',
  standalone: true,
  providers: [{ provide: DataSourceBase, useExisting: forwardRef(() => LangDataSourceDirective) }],
})
class LangDataSourceDirective extends DataSourceBase {
  constructor() {
    super(inject(ListViewComponent));
  }

  public fetchData(_options: FetchDataOptions): Observable<FetchResult | null> {
    fetchCount++;
    return of(new FetchResultBase(ROWS, ROWS.length));
  }
}

@Component({
  standalone: true,
  imports: [ListViewComponent, LangDataSourceDirective],
  template: `
    <div style="height: 600px; display: flex;">
      <mm-list-view mmTestLangDs [columns]="columns" [messages]="messages()" style="flex: 1"></mm-list-view>
    </div>
  `,
})
class HostComponent {
  columns: TableColumn[] = [
    { field: 'name', displayName: 'Name', dataType: 'text' },
    // A host formatter that derives the cell text in the current language (enum display name).
    { field: 'state', displayName: 'State', dataType: 'text', formatter: (value: unknown) => STATE_LABELS[language()][String(value)] ?? String(value) },
    { field: 'enabled', displayName: 'Enabled', dataType: 'booleanIcon' },
  ];
  readonly messages = signal<Partial<ListViewMessages> | null>(null);
}

/**
 * AB#6156: a language change relabels the visible cells at once (formatter texts, Yes / No of boolean
 * cells), without a new request to the data source.
 */
describe('ListViewComponent language switch (AB#6156)', () => {
  let fixture: ComponentFixture<HostComponent>;

  async function render(appMessages: unknown): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [
        provideNoopAnimations(),
        { provide: Router, useValue: { navigate: vi.fn() } },
        { provide: CommandSettingsService, useValue: { navigateRelativeToRoute: {}, commandItems: [] } },
        { provide: MM_LANGUAGE, useValue: language.asReadonly() },
        ...(appMessages ? [{ provide: MM_LIST_VIEW_MESSAGES, useValue: appMessages }] : []),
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

  const KNOWN = new Set(['Paid', 'Open', 'Bezahlt', 'Offen', 'PAID', 'OPEN']);
  const stateCells = (): string[] =>
    Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('tbody td'))
      .map((td) => (td.textContent ?? '').trim())
      .filter((text) => KNOWN.has(text));
  const booleanLabels = (): (string | null)[] =>
    Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('.boolean-icon')).map((c) => c.getAttribute('aria-label'));

  beforeEach(() => {
    language.set('en');
    fetchCount = 0;
  });

  it('relabels formatter cells and Yes / No without a refetch', async () => {
    const appMessages = () => (language() === 'de' ? { booleanYes: 'Ja', booleanNo: 'Nein' } : {});
    await render(appMessages);
    expect(stateCells()).toEqual(['Paid', 'Open']);
    expect(booleanLabels()).toEqual(['Enabled: Yes', 'Enabled: No']);
    const fetchesBefore = fetchCount;

    await switchTo('de');

    expect(stateCells()).toEqual(['Bezahlt', 'Offen']);
    expect(booleanLabels()).toEqual(['Enabled: Ja', 'Enabled: Nein']);
    expect(fetchCount).toBe(fetchesBefore);
  });

  it('relabels formatter cells also when the host provides fixed list messages', async () => {
    await render({ booleanYes: 'Yes', booleanNo: 'No' });
    expect(stateCells()).toEqual(['Paid', 'Open']);
    const fetchesBefore = fetchCount;

    await switchTo('de');

    expect(stateCells()).toEqual(['Bezahlt', 'Offen']);
    expect(fetchCount).toBe(fetchesBefore);
  });

  it('takes changed own messages into the rendered cells', async () => {
    await render(null);
    expect(booleanLabels()).toEqual(['Enabled: Yes', 'Enabled: No']);

    fixture.componentInstance.messages.set({ booleanYes: 'Ja', booleanNo: 'Nein' });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const list = fixture.debugElement.query(By.directive(ListViewComponent)).componentInstance as ListViewComponent;
    expect(list.messages.booleanYes).toBe('Ja');
    expect(booleanLabels()).toEqual(['Enabled: Ja', 'Enabled: Nein']);
  });
});
