import { Component, Directive, forwardRef, inject, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router } from '@angular/router';
import { CommandSettingsService } from '@meshmakers/shared-services';
import { Observable, of } from 'rxjs';

import { ListViewComponent } from './list-view.component';
import { DEFAULT_LIST_VIEW_MESSAGES, ListViewMessages, TableColumn } from './list-view.model';
import { DataSourceBase, FetchDataOptions } from '../data-sources/data-source-base';
import { FetchResult, FetchResultBase } from '../models/fetchResult';

const ROWS = [{ name: 'alpha', size: 12 }];

@Directive({
  selector: '[mmTestRangeDs]',
  standalone: true,
  providers: [{ provide: DataSourceBase, useExisting: forwardRef(() => RangeDataSourceDirective) }],
})
class RangeDataSourceDirective extends DataSourceBase {
  constructor() {
    super(inject(ListViewComponent));
  }

  public fetchData(_options: FetchDataOptions): Observable<FetchResult | null> {
    return of(new FetchResultBase(ROWS, ROWS.length));
  }
}

@Component({
  standalone: true,
  imports: [ListViewComponent, RangeDataSourceDirective],
  template: `
    <div style="height: 600px; display: flex;">
      <mm-list-view mmTestRangeDs [columns]="columns" [messages]="messages()" style="flex: 1"></mm-list-view>
    </div>
  `,
})
class HostComponent {
  columns: TableColumn[] = [
    { field: 'name', displayName: 'Name', dataType: 'text' },
    { field: 'size', displayName: 'Size', dataType: 'numericRange' },
  ];
  readonly messages = signal<Partial<ListViewMessages> | null>(null);
}

/** AB#6082 M8b: the bounds of a `numericRange` row filter take their placeholders from the list messages. */
describe('ListViewComponent numeric range filter placeholders (AB#6082)', () => {
  let fixture: ComponentFixture<HostComponent>;

  async function render(): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [
        provideNoopAnimations(),
        { provide: Router, useValue: { navigate: vi.fn() } },
        { provide: CommandSettingsService, useValue: { navigateRelativeToRoute: {}, commandItems: [] } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    const list = fixture.debugElement.query(By.directive(ListViewComponent)).componentInstance as unknown as { _showRowFilter: boolean };
    list._showRowFilter = true;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const placeholders = (): (string | null)[] =>
    Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLInputElement>('.numeric-range-filter input'))
      .map((input) => input.getAttribute('placeholder'));

  it('has English defaults for both bounds', () => {
    expect(DEFAULT_LIST_VIEW_MESSAGES.rangeFrom).toBe('From');
    expect(DEFAULT_LIST_VIEW_MESSAGES.rangeTo).toBe('To');
  });

  it('shows the default placeholders and the host texts after a change', async () => {
    await render();
    expect(placeholders()).toEqual(['From', 'To']);

    fixture.componentInstance.messages.set({ rangeFrom: 'Von', rangeTo: 'Bis' });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(placeholders()).toEqual(['Von', 'Bis']);
  });
});
