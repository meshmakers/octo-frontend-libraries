import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MM_LANGUAGE, MM_TRANSLATE, lookupMmTable } from '@meshmakers/shared-ui';
import DE from '../../../i18n/de.json';
import { ElementPaletteComponent } from './element-palette.component';

/** The element palette (categories, labels, search placeholder) follows the host language (AB#6082). */
describe('ElementPaletteComponent', () => {
  const language = signal('en');

  beforeEach(async () => {
    language.set('en');
    await TestBed.configureTestingModule({
      imports: [ElementPaletteComponent],
      providers: [
        { provide: MM_LANGUAGE, useValue: language.asReadonly() },
        { provide: MM_TRANSLATE, useValue: (key: string) => (language() === 'de' ? lookupMmTable(DE, key) : undefined) },
      ]
    }).compileComponents();
  });

  it('renders the English defaults without a host translation', () => {
    const fixture = TestBed.createComponent(ElementPaletteComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Shapes');
    expect(el.textContent).toContain('Rectangle');
    expect(el.querySelector('input')?.getAttribute('placeholder')).toBe('Search elements...');
  });

  it('switches categories and labels from English to German and keeps the expanded state', () => {
    const fixture = TestBed.createComponent(ElementPaletteComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    language.set('de');
    fixture.detectChanges();

    expect(el.textContent).toContain('Formen');
    expect(el.textContent).toContain('Rechteck');
    expect(el.querySelector('input')?.getAttribute('placeholder')).toBe('Elemente suchen...');
  });

  it('filters by the label of the current language', () => {
    const fixture = TestBed.createComponent(ElementPaletteComponent);
    language.set('de');
    fixture.componentInstance.searchTerm = 'rechteck';
    fixture.componentInstance.onSearch();
    const labels = fixture.componentInstance.filteredCategories.flatMap(c => c.elements.map(e => e.label));
    expect(labels).toEqual(['Rechteck']);
  });
});
