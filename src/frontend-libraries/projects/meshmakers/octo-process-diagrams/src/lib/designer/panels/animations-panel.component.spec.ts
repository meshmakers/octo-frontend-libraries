import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MM_LANGUAGE, MM_TRANSLATE, lookupMmTable } from '@meshmakers/shared-ui';
import DE from '../../../../i18n/de.json';
import { AnimationsPanelComponent } from './animations-panel.component';
import { SimulationPanelWrapperComponent } from './simulation-panel.component';

/** The empty-state texts of the animations and simulation panels follow the host language (AB#6082). */
describe('Designer panels — language', () => {
  const language = signal('en');

  beforeEach(() => {
    language.set('en');
    TestBed.configureTestingModule({
      imports: [AnimationsPanelComponent, SimulationPanelWrapperComponent],
      providers: [
        { provide: MM_LANGUAGE, useValue: language.asReadonly() },
        { provide: MM_TRANSLATE, useValue: (key: string) => (language() === 'de' ? lookupMmTable(DE, key) : undefined) },
      ],
    });
  });

  it('switches the animations panel empty state from English to German', () => {
    const fixture = TestBed.createComponent(AnimationsPanelComponent);
    fixture.detectChanges();
    const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text()).toContain('No primitive selected');

    language.set('de');
    fixture.detectChanges();

    expect(text()).toContain('Kein Grundelement ausgewählt');
  });

  it('switches the simulation panel empty state from English to German', () => {
    const fixture = TestBed.createComponent(SimulationPanelWrapperComponent);
    fixture.detectChanges();
    const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text()).toContain('No exposed properties defined');

    language.set('de');
    fixture.detectChanges();

    expect(text()).toContain('Keine freigegebenen Eigenschaften definiert');
  });
});
