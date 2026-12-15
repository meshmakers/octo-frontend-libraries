import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { WindowRef } from '@progress/kendo-angular-dialog';
import { of } from 'rxjs';
import {
  EntitySelectDialogComponent,
  EntitySelectDialogDataSource,
  MM_LANGUAGE,
  MM_TRANSLATE,
  lookupMmTable
} from '@meshmakers/shared-ui';
import DE from '../../../i18n/de.json';
import { injectEntitySelectTexts } from './entity-select-texts';

interface Row { rtId: string; name: string }

const dataSource: EntitySelectDialogDataSource<Row> = {
  getColumns: () => ['name'],
  fetchData: () => of({ data: [{ rtId: 'r1', name: 'Pump 1' }], totalCount: 1 }),
  onDisplayEntity: (row) => row.name,
  getIdEntity: (row) => row.rtId
};

/**
 * Binds the MeshBoard's entity select texts the way `mm-entity-select-input` hands them on: the
 * window title falls back to the input's `dialogTitle`, the dialog gets `dialogMessages`. The dialog
 * itself is shared-ui's real `mm-entity-select-dialog`, not a stub.
 */
@Component({
  selector: 'mm-test-entity-select-dialog-host',
  standalone: true,
  imports: [EntitySelectDialogComponent],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <h2 class="dialog-title">{{ texts.input().dialogTitle }}</h2>
    <mm-entity-select-dialog [dataSource]="dataSource" [messages]="texts.dialog()"></mm-entity-select-dialog>
  `
})
class EntitySelectDialogHostComponent {
  readonly texts = injectEntitySelectTexts();
  readonly dataSource = dataSource;
}

/** The real MeshBoard entity select dialog follows a live language switch EN -> DE -> EN (AB#6082). */
describe('MeshBoard entity select dialog — rendered texts across a language switch', () => {
  const language = signal('en');
  let fixture: ComponentFixture<EntitySelectDialogHostComponent>;

  beforeEach(() => {
    language.set('en');
    TestBed.configureTestingModule({
      imports: [EntitySelectDialogHostComponent],
      providers: [
        provideNoopAnimations(),
        { provide: WindowRef, useValue: { close: vi.fn() } },
        { provide: MM_LANGUAGE, useValue: language.asReadonly() },
        { provide: MM_TRANSLATE, useValue: (key: string) => (language() === 'de' ? lookupMmTable(DE, key) : undefined) }
      ]
    });
    fixture = TestBed.createComponent(EntitySelectDialogHostComponent);
    fixture.detectChanges();
  });

  function shown() {
    const el = fixture.nativeElement as HTMLElement;
    return {
      title: el.querySelector('.dialog-title')?.textContent?.trim(),
      placeholder: el.querySelector('.search-toolbar input')?.getAttribute('placeholder'),
      buttons: Array.from(el.querySelectorAll('.mm-dialog-actions button')).map((b) => b.textContent?.trim()),
      selection: el.querySelector('.selection-info')?.textContent?.replace(/\s+/g, ' ').trim()
    };
  }

  function switchTo(lang: string): void {
    language.set(lang);
    fixture.detectChanges();
  }

  it('shows title, search placeholder, buttons and selection count in EN, DE and EN again', () => {
    const dialog = fixture.debugElement.query(By.directive(EntitySelectDialogComponent))
      .componentInstance as EntitySelectDialogComponent<Row>;
    dialog.selectedEntities = [{ rtId: 'r1', name: 'Pump 1' }];
    fixture.detectChanges();

    expect(shown()).toEqual({
      title: 'Select Entity',
      placeholder: 'Search...',
      buttons: ['Cancel', 'OK'],
      selection: '1 selected'
    });
    expect(dialog._messages.pagerItemsPerPage).toBe('items per page');

    switchTo('de');
    expect(shown()).toEqual({
      title: 'Entität auswählen',
      placeholder: 'Suchen...',
      buttons: ['Abbrechen', 'OK'],
      selection: '1 ausgewählt'
    });
    expect(dialog._messages.pagerItemsPerPage).toBe('Einträge pro Seite');
    // The selection survives the switch.
    expect(dialog.selectedEntities).toEqual([{ rtId: 'r1', name: 'Pump 1' }]);

    switchTo('en');
    expect(shown()).toEqual({
      title: 'Select Entity',
      placeholder: 'Search...',
      buttons: ['Cancel', 'OK'],
      selection: '1 selected'
    });
  });
});
