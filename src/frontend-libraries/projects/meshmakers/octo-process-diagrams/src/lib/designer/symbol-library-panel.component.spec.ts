import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MM_LANGUAGE, MM_TRANSLATE, lookupMmTable } from '@meshmakers/shared-ui';
import DE from '../../../i18n/de.json';
import { SymbolLibraryPanelComponent } from './symbol-library-panel.component';
import { SymbolLibraryService } from '../services/symbol-library.service';

/** The symbol library panel texts, including the load error, follow the host language (AB#6082). */
describe('SymbolLibraryPanelComponent', () => {
  const language = signal('en');

  function setup(loadLibraryList: () => Promise<unknown[]>) {
    language.set('en');
    TestBed.configureTestingModule({
      imports: [SymbolLibraryPanelComponent],
      providers: [
        { provide: SymbolLibraryService, useValue: { loadLibraryList, loadLibrary: () => Promise.reject(new Error('unused')), clearCache: () => undefined } },
        { provide: MM_LANGUAGE, useValue: language.asReadonly() },
        { provide: MM_TRANSLATE, useValue: (key: string) => (language() === 'de' ? lookupMmTable(DE, key) : undefined) },
      ]
    });
    return TestBed.createComponent(SymbolLibraryPanelComponent);
  }

  it('switches the empty state from English to German', async () => {
    const fixture = setup(() => Promise.resolve([]));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text()).toContain('No symbol libraries available');

    language.set('de');
    fixture.detectChanges();

    expect(text()).toContain('Keine Symbolbibliotheken verfügbar');
  });

  it('shows the load error in the current language', async () => {
    const fixture = setup(() => Promise.reject(new Error('offline')));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.componentInstance.error()).toBe('Failed to load symbol libraries');

    language.set('de');
    fixture.detectChanges();

    expect(fixture.componentInstance.error()).toBe('Symbolbibliotheken konnten nicht geladen werden');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Erneut versuchen');
  });
});
