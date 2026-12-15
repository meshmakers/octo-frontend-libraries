import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { NotificationService } from '@progress/kendo-angular-notification';
import { CommandItemExecuteEventArgs } from '@meshmakers/shared-services';
import { ConfirmationService, InputService, MM_LANGUAGE, MM_TRANSLATE, lookupMmTable } from '@meshmakers/shared-ui';
import DE from '../../../../i18n/de.json';
import { SymbolLibraryListComponent } from './symbol-library-list.component';
import { SymbolLibraryService } from '../../services/symbol-library.service';

interface DeleteAccess { onDeleteClick: (e: CommandItemExecuteEventArgs) => Promise<void> }

/** Delete of symbol libraries confirms with the danger dialog naming the target (AB#5580). */
describe('SymbolLibraryListComponent — delete (AB#5578 danger confirmation)', () => {
  let confirmation: { showDangerConfirm: ReturnType<typeof vi.fn>; showYesNoConfirmationDialog: ReturnType<typeof vi.fn> };

  function create(): DeleteAccess {
    confirmation = { showDangerConfirm: vi.fn().mockResolvedValue(false), showYesNoConfirmationDialog: vi.fn() };
    TestBed.configureTestingModule({
      imports: [SymbolLibraryListComponent],
      providers: [
        { provide: Router, useValue: { navigate: vi.fn() } },
        { provide: ActivatedRoute, useValue: {} },
        { provide: ConfirmationService, useValue: confirmation },
        { provide: NotificationService, useValue: { show: vi.fn() } },
        { provide: InputService, useValue: {} },
        { provide: SymbolLibraryService, useValue: {} },
      ],
    });
    TestBed.overrideComponent(SymbolLibraryListComponent, { set: { template: '', imports: [] } });
    return TestBed.createComponent(SymbolLibraryListComponent).componentInstance as unknown as DeleteAccess;
  }

  it('names the library in the danger confirmation', async () => {
    const c = create();
    await c.onDeleteClick({ data: { rtId: 'l1', name: 'Valves', isReadOnly: false } } as unknown as CommandItemExecuteEventArgs);
    expect(confirmation.showDangerConfirm).toHaveBeenCalledWith(expect.objectContaining({
      title: 'Delete symbol library Valves?',
      targetName: 'Valves',
      confirmText: 'Delete symbol library',
    }));
    expect(confirmation.showYesNoConfirmationDialog).not.toHaveBeenCalled();
  });

  it('does not ask for read-only libraries', async () => {
    const c = create();
    await c.onDeleteClick({ data: { rtId: 'l1', name: 'Core', isReadOnly: true } } as unknown as CommandItemExecuteEventArgs);
    expect(confirmation.showDangerConfirm).not.toHaveBeenCalled();
  });
});

/** The symbol library list texts follow the host language without a reload (AB#6082). */
describe('SymbolLibraryListComponent — language', () => {
  interface LanguageAccess {
    columns: () => { displayName: string }[];
    emptyState: () => { title: string; text?: string | null };
    onDeleteClick: (e: CommandItemExecuteEventArgs) => Promise<void>;
  }

  it('switches the column titles, empty state and delete confirmation from English to German', async () => {
    const language = signal('en');
    const confirmation = { showDangerConfirm: vi.fn().mockResolvedValue(false), showYesNoConfirmationDialog: vi.fn() };
    TestBed.configureTestingModule({
      imports: [SymbolLibraryListComponent],
      providers: [
        { provide: Router, useValue: { navigate: vi.fn() } },
        { provide: ActivatedRoute, useValue: {} },
        { provide: ConfirmationService, useValue: confirmation },
        { provide: NotificationService, useValue: { show: vi.fn() } },
        { provide: InputService, useValue: {} },
        { provide: SymbolLibraryService, useValue: {} },
        { provide: MM_LANGUAGE, useValue: language.asReadonly() },
        { provide: MM_TRANSLATE, useValue: (key: string) => (language() === 'de' ? lookupMmTable(DE, key) : undefined) },
      ],
    });
    TestBed.overrideComponent(SymbolLibraryListComponent, { set: { template: '', imports: [] } });
    const c = TestBed.createComponent(SymbolLibraryListComponent).componentInstance as unknown as LanguageAccess;

    expect(c.columns().map(col => col.displayName)).toEqual(['Name', 'Description', 'Symbols', 'Read Only']);
    expect(c.emptyState().title).toBe('No symbol libraries yet');

    language.set('de');

    expect(c.columns().map(col => col.displayName)).toEqual(['Name', 'Beschreibung', 'Symbole', 'Schreibgeschützt']);
    expect(c.emptyState().title).toBe('Noch keine Symbolbibliotheken');
    await c.onDeleteClick({ data: { rtId: 'l1', name: 'Valves', isReadOnly: false } } as unknown as CommandItemExecuteEventArgs);
    expect(confirmation.showDangerConfirm).toHaveBeenCalledWith(expect.objectContaining({
      title: 'Symbolbibliothek Valves löschen?',
      confirmText: 'Symbolbibliothek löschen',
    }));
  });
});
