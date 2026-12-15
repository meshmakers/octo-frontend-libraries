import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MM_LANGUAGE, MM_TRANSLATE, lookupMmTable } from '@meshmakers/shared-ui';
import DE from '../../../i18n/de.json';
import { SymbolLibraryAdminComponent } from './symbol-library-admin.component';
import { SymbolLibraryService } from '../services/symbol-library.service';
import { CircularDependencyCheckResult } from '../primitives/models/symbol.model';

/** The symbol library admin texts follow the host language without a reload (AB#6082). */
describe('SymbolLibraryAdminComponent — language', () => {
  async function setup(initial: string) {
    const language = signal(initial);
    TestBed.configureTestingModule({
      imports: [SymbolLibraryAdminComponent],
      providers: [
        { provide: SymbolLibraryService, useValue: { loadLibraryList: vi.fn().mockResolvedValue([]), loadLibrary: vi.fn() } },
        { provide: MM_LANGUAGE, useValue: language.asReadonly() },
        { provide: MM_TRANSLATE, useValue: (key: string) => (language() === 'de' ? lookupMmTable(DE, key) : undefined) },
      ],
    });
    const fixture = TestBed.createComponent(SymbolLibraryAdminComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, language, text: () => (fixture.nativeElement as HTMLElement).textContent ?? '' };
  }

  it('switches the panel texts from English to German', async () => {
    const { fixture, language, text } = await setup('en');
    expect(text()).toContain('Symbol Library Admin');
    expect(text()).toContain('No libraries found. Create one to get started.');
    expect(text()).toContain('Select a library to view its symbols.');

    language.set('de');
    fixture.detectChanges();

    expect(text()).toContain('Verwaltung der Symbolbibliotheken');
    expect(text()).toContain('Keine Bibliotheken gefunden. Legen Sie eine an, um zu beginnen.');
    expect(text()).not.toContain('No libraries found.');
  });

  it('splits the delete confirmation around the symbol name in the host language', async () => {
    const { fixture, language } = await setup('en');
    const parts = () => (fixture.componentInstance as unknown as { deleteConfirmParts: () => string[] }).deleteConfirmParts();
    expect(parts()).toEqual(['Are you sure you want to delete the symbol ', '?']);

    language.set('de');

    expect(parts()).toEqual(['Möchten Sie das Symbol ', ' wirklich löschen?']);
  });

  it('frames the circular-dependency message in the host language and keeps a raw message only as detail', async () => {
    const { language, fixture } = await setup('en');
    const message = (result: CircularDependencyCheckResult) =>
      (fixture.componentInstance as unknown as { circularDependencyMessage(r: CircularDependencyCheckResult): string })
        .circularDependencyMessage(result);
    const withPath: CircularDependencyCheckResult = { hasCircularDependency: true, cyclePath: ['a', 'b', 'a'], errorMessage: 'raw' };
    const withoutPath: CircularDependencyCheckResult = { hasCircularDependency: true, errorMessage: 'Raw check message' };
    const bare: CircularDependencyCheckResult = { hasCircularDependency: true };

    expect(message(withPath)).toBe('Circular dependency detected: Symbol cannot contain itself (directly or indirectly). Path: a → b → a');
    expect(message(withoutPath)).toBe('Circular dependency detected. Cannot save symbol that references itself. Details: Raw check message');
    expect(message(bare)).toBe('Circular dependency detected. Cannot save symbol that references itself.');

    language.set('de');

    expect(message(withPath)).toBe('Zirkuläre Abhängigkeit erkannt: Ein Symbol kann sich nicht (direkt oder indirekt) selbst enthalten. Pfad: a → b → a');
    expect(message(withoutPath)).toBe(
      'Zirkuläre Abhängigkeit erkannt. Ein Symbol, das sich selbst referenziert, kann nicht gespeichert werden. Details: Raw check message');
    expect(message(withoutPath)).not.toBe('Raw check message');

    language.set('en');

    expect(message(bare)).toBe('Circular dependency detected. Cannot save symbol that references itself.');
  });
});
