import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MM_LANGUAGE, MM_TRANSLATE, lookupMmTable } from '@meshmakers/shared-ui';
import DE from '../../../../i18n/de.json';
import { SettingsPanelComponent } from './settings-panel.component';

/** The symbol settings panel texts follow the host language (AB#6082). */
describe('SettingsPanelComponent', () => {
  const language = signal('en');

  beforeEach(async () => {
    language.set('en');
    await TestBed.configureTestingModule({
      imports: [SettingsPanelComponent],
      providers: [
        { provide: MM_LANGUAGE, useValue: language.asReadonly() },
        { provide: MM_TRANSLATE, useValue: (key: string) => (language() === 'de' ? lookupMmTable(DE, key) : undefined) },
      ]
    }).compileComponents();
  });

  it('switches section headers from English to German', () => {
    const fixture = TestBed.createComponent(SettingsPanelComponent);
    fixture.detectChanges();
    const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text()).toContain('Canvas');
    expect(text()).toContain('Metadata');

    language.set('de');
    fixture.detectChanges();

    expect(text()).toContain('Zeichenfläche');
    expect(text()).toContain('Metadaten');
  });
});
