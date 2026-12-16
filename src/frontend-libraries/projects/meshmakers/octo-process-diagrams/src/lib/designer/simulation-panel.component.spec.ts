import { signal } from '@angular/core';
import { registerLocaleData } from '@angular/common';
import localeDeAt from '@angular/common/locales/de-AT';
import { TestBed } from '@angular/core/testing';
import { MM_FORMAT_LOCALE, MM_LANGUAGE, MM_TRANSLATE, lookupMmTable } from '@meshmakers/shared-ui';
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

/** The range bounds of a number property follow the host's MM_FORMAT_LOCALE without a reload (AB#11195). */
describe('SimulationPanelComponent — format locale', () => {
  beforeAll(() => registerLocaleData(localeDeAt, 'de-AT'));

  it('formats the range bounds in the host format locale and follows a switch', () => {
    const formatLocale = signal('de-AT');
    TestBed.configureTestingModule({
      imports: [SimulationPanelComponent],
      providers: [{ provide: MM_FORMAT_LOCALE, useValue: formatLocale }],
    });
    const fixture = TestBed.createComponent(SimulationPanelComponent);
    const property: TransformProperty = { id: 'level', name: 'Level', type: 'number', defaultValue: 0, min: 0, max: 150.5 };
    fixture.componentInstance.properties = [property];
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const max = () => host.querySelectorAll('.value-range span')[1]?.textContent?.trim();
    expect(max()).toBe('150,5');

    formatLocale.set('en-US');
    fixture.detectChanges();
    expect(max()).toBe('150.5');
  });

  it('keeps the configured precision of fine range bounds in de-AT and en-US', () => {
    const formatLocale = signal('de-AT');
    TestBed.configureTestingModule({
      imports: [SimulationPanelComponent],
      providers: [{ provide: MM_FORMAT_LOCALE, useValue: formatLocale }],
    });
    const fixture = TestBed.createComponent(SimulationPanelComponent);
    const property: TransformProperty = { id: 'flow', name: 'Flow', type: 'number', defaultValue: 0.001, min: 0.0005, max: 0.0015, step: 0.0001 };
    fixture.componentInstance.properties = [property];
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const bounds = () => Array.from(host.querySelectorAll('.value-range span')).map(span => span.textContent?.trim());
    expect(bounds()).toEqual(['0,0005', '0,0015']);

    formatLocale.set('en-US');
    fixture.detectChanges();
    expect(bounds()).toEqual(['0.0005', '0.0015']);
  });

  it('interpolates the range bounds raw without MM_FORMAT_LOCALE (behaviour before AB#11195)', () => {
    TestBed.configureTestingModule({ imports: [SimulationPanelComponent] });
    const fixture = TestBed.createComponent(SimulationPanelComponent);
    const property: TransformProperty = { id: 'level', name: 'Level', type: 'number', defaultValue: 0, min: 0, max: 12345.5 };
    fixture.componentInstance.properties = [property];
    fixture.detectChanges();

    const spans = (fixture.nativeElement as HTMLElement).querySelectorAll('.value-range span');
    expect(spans[0]?.textContent?.trim()).toBe('0');
    expect(spans[1]?.textContent?.trim()).toBe('12345.5');
  });

  it('interpolates fine range bounds raw without MM_FORMAT_LOCALE', () => {
    TestBed.configureTestingModule({ imports: [SimulationPanelComponent] });
    const fixture = TestBed.createComponent(SimulationPanelComponent);
    const property: TransformProperty = { id: 'flow', name: 'Flow', type: 'number', defaultValue: 0.001, min: 0.0005, max: 0.0015 };
    fixture.componentInstance.properties = [property];
    fixture.detectChanges();

    const spans = (fixture.nativeElement as HTMLElement).querySelectorAll('.value-range span');
    expect(Array.from(spans).map(span => span.textContent?.trim())).toEqual(['0.0005', '0.0015']);
  });
});
