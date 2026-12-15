import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MM_LANGUAGE, MM_TRANSLATE, lookupMmTable } from '@meshmakers/shared-ui';
import DE from '../../../i18n/de.json';
import { SimulationPanelComponent } from './simulation-panel.component';
import { TransformProperty } from '../primitives/models/transform-property.models';

/** The simulation panel texts follow the host language without a reload (AB#6082). */
describe('SimulationPanelComponent — language', () => {
  it('switches toolbar, toggle and reset texts from English to German', () => {
    const language = signal('en');
    TestBed.configureTestingModule({
      imports: [SimulationPanelComponent],
      providers: [
        { provide: MM_LANGUAGE, useValue: language.asReadonly() },
        { provide: MM_TRANSLATE, useValue: (key: string) => (language() === 'de' ? lookupMmTable(DE, key) : undefined) },
      ],
    });
    const fixture = TestBed.createComponent(SimulationPanelComponent);
    const property: TransformProperty = { id: 'running', name: 'Running', type: 'boolean', defaultValue: true };
    fixture.componentInstance.properties = [property];
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const resetAll = () => host.querySelector('[data-testid="simulation-reset-all"]')?.textContent?.trim();
    const resetButton = () => host.querySelector('.reset-button') as HTMLElement;
    expect(resetAll()).toBe('Reset All');
    expect(host.querySelector('.toggle-text')?.textContent?.trim()).toBe('On');
    expect(resetButton().getAttribute('title')).toBe('Reset to default');
    expect(resetButton().getAttribute('aria-label')).toBe('Reset Running to default');

    language.set('de');
    fixture.detectChanges();

    expect(resetAll()).toBe('Alle zurücksetzen');
    expect(host.querySelector('.toggle-text')?.textContent?.trim()).toBe('Ein');
    expect(resetButton().getAttribute('aria-label')).toBe('Running auf Standardwert zurücksetzen');
  });
});
