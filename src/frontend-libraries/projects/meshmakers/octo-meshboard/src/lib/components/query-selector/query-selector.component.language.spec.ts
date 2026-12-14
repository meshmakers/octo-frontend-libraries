import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { EntitySelectDialogService, MM_LANGUAGE, MM_TRANSLATE, lookupMmTable } from '@meshmakers/shared-ui';
import DE from '../../../../i18n/de.json';
import { GetSystemPersistentQueriesDtoGQL } from '../../graphQL/getSystemPersistentQueries';
import { QuerySelectorComponent } from './query-selector.component';

/**
 * The query selector's browse button and the shared-ui search dialog it opens follow the host
 * language, also after a switch while the editor is open (AB#6082).
 */
describe('QuerySelectorComponent — language', () => {
  const language = signal('en');
  let fixture: ComponentFixture<QuerySelectorComponent>;
  let open: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    language.set('en');
    open = vi.fn().mockResolvedValue(null);
    TestBed.configureTestingModule({
      imports: [QuerySelectorComponent],
      providers: [
        provideNoopAnimations(),
        { provide: MM_LANGUAGE, useValue: language.asReadonly() },
        { provide: MM_TRANSLATE, useValue: (key: string) => (language() === 'de' ? lookupMmTable(DE, key) : undefined) },
        { provide: GetSystemPersistentQueriesDtoGQL, useValue: {} },
        { provide: EntitySelectDialogService, useValue: { open } }
      ]
    });
    fixture = TestBed.createComponent(QuerySelectorComponent);
    fixture.detectChanges();
  });

  function browseButton(): HTMLButtonElement {
    return (fixture.nativeElement as HTMLElement).querySelector('button.dialog-button') as HTMLButtonElement;
  }

  async function openSearchDialog(): Promise<{ title: string; messages: Record<string, string> }> {
    await fixture.componentInstance.entitySelect.openAdvancedSearch();
    return open.mock.calls.at(-1)![1];
  }

  it('names the browse button in the host language and follows a switch', () => {
    expect(browseButton().title).toBe('Browse Queries...');

    language.set('de');
    fixture.detectChanges();
    expect(browseButton().title).toBe('Abfragen durchsuchen...');

    language.set('en');
    fixture.detectChanges();
    expect(browseButton().title).toBe('Browse Queries...');
  });

  it('opens the search dialog with search box, buttons and pager in the current language', async () => {
    let options = await openSearchDialog();
    expect(options.title).toBe('Select Query');
    expect(options.messages).toMatchObject({ searchPlaceholder: 'Search...', cancelButton: 'Cancel', pagerOf: 'of', pagerNextPage: 'Go to the next page' });

    language.set('de');
    fixture.detectChanges();
    options = await openSearchDialog();
    expect(options.title).toBe('Abfrage auswählen');
    expect(options.messages).toMatchObject({ searchPlaceholder: 'Suchen...', cancelButton: 'Abbrechen', pagerOf: 'von', pagerNextPage: 'Zur nächsten Seite' });

    language.set('en');
    fixture.detectChanges();
    options = await openSearchDialog();
    expect(options.messages).toMatchObject({ searchPlaceholder: 'Search...', cancelButton: 'Cancel' });
  });

  it('gives the input the translated "no results" and minimum-length texts', () => {
    language.set('de');
    fixture.detectChanges();
    const input = fixture.componentInstance.entitySelect;
    expect(input._messages.noEntitiesFound).toBe('Keine Entitäten für „{0}“ gefunden');
    expect(input._messages.minCharactersHint).toBe('Geben Sie mindestens 1 Zeichen ein, um zu suchen...');
    expect(input._messages.advancedSearchLabel).toBe('Erweiterte Suche...');
  });
});
