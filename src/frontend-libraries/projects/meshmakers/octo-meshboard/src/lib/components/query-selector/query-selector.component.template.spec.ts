import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { EntitySelectDialogService, MM_LANGUAGE, MM_TRANSLATE, lookupMmTable } from '@meshmakers/shared-ui';
import DE from '../../../../i18n/de.json';
import { GetSystemPersistentQueriesDtoGQL } from '../../graphQL/getSystemPersistentQueries';
import { QuerySelectorComponent } from './query-selector.component';

/**
 * The entity search of the MeshBoard (shared-ui `mm-entity-select-input` inside the query selector)
 * rendered through its real templates (AB#6082): the placeholder, the browse button and the
 * "type at least …" hint are German for a German host and English again
 * after a switch, and the hint is singular for one character.
 */
describe('QuerySelectorComponent — entity search through the real template', () => {
  const language = signal('de');
  let fixture: ComponentFixture<QuerySelectorComponent>;

  beforeEach(() => {
    language.set('de');
    TestBed.configureTestingModule({
      imports: [QuerySelectorComponent],
      providers: [
        provideNoopAnimations(),
        { provide: MM_LANGUAGE, useValue: language.asReadonly() },
        { provide: MM_TRANSLATE, useValue: (key: string) => (language() === 'de' ? lookupMmTable(DE, key) : undefined) },
        { provide: GetSystemPersistentQueriesDtoGQL, useValue: {} },
        { provide: EntitySelectDialogService, useValue: { open: vi.fn().mockResolvedValue(null) } }
      ]
    });
    fixture = TestBed.createComponent(QuerySelectorComponent);
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
  });

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function placeholder(): string | null {
    return (host().querySelector('kendo-autocomplete input') as HTMLInputElement).getAttribute('placeholder');
  }

  function browseTitle(): string {
    return (host().querySelector('button.dialog-button') as HTMLButtonElement).title;
  }

  /**
   * The "type at least …" hint exactly as the input's no-data template computes it from the bound
   * `[messages]` and `[minSearchLength]`. (The Kendo suggestion popup itself does not open under jsdom.)
   */
  function listHint(): string {
    const input = fixture.componentInstance.entitySelect;
    return input.formatMessage(input._messages.minCharactersHint, input.minSearchLength);
  }

  it('shows the German texts, then the English ones after a language switch', () => {
    expect(placeholder()).toBe('Abfrage auswählen...');
    expect(browseTitle()).toBe('Abfragen durchsuchen...');
    expect(listHint()).toBe('Geben Sie mindestens 1 Zeichen ein, um zu suchen...');

    language.set('en');
    fixture.detectChanges();

    expect(placeholder()).toBe('Select a Query...');
    expect(browseTitle()).toBe('Browse Queries...');
    expect(listHint()).toBe('Type at least 1 character to search...');
  });
});
