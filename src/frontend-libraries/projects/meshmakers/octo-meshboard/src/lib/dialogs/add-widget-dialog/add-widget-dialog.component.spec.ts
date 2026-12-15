import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DialogRef, WindowService } from '@progress/kendo-angular-dialog';
import { MM_LANGUAGE, MM_TRANSLATE, lookupMmTable } from '@meshmakers/shared-ui';
import DE from '../../../../i18n/de.json';
import { AddWidgetDialogComponent } from './add-widget-dialog.component';
import { WidgetRegistryService } from '../../services/widget-registry.service';
import { registerDefaultWidgets } from '../../registrations/default-widget-registrations';
import { WidgetType } from '../../models/meshboard.models';

/** The add-widget dialog in English and German, with a language switch while it is open. */
describe('AddWidgetDialogComponent texts', () => {
  const language = signal('en');
  let fixture: ComponentFixture<AddWidgetDialogComponent>;

  function render(translate: boolean): HTMLElement {
    TestBed.configureTestingModule({
      imports: [AddWidgetDialogComponent],
      providers: [
        { provide: DialogRef, useValue: { close: vi.fn() } },
        { provide: WindowService, useValue: { open: vi.fn() } },
        ...(translate
          ? [
            { provide: MM_LANGUAGE, useValue: language.asReadonly() },
            { provide: MM_TRANSLATE, useValue: (key: string) => (language() === 'de' ? lookupMmTable(DE, key) : undefined) },
          ]
          : []),
      ],
    });
    const registry = TestBed.inject(WidgetRegistryService);
    registerDefaultWidgets(registry);
    // A host's own widget type keeps its own name.
    registry.registerWidget({
      type: 'hostGadget' as WidgetType,
      label: 'Host Gadget',
      component: AddWidgetDialogComponent,
      defaultSize: { colSpan: 1, rowSpan: 1 },
      createDefaultConfig: base => base as never,
      toPersistedConfig: () => ({ dataSourceType: 'static', config: {} }),
      fromPersistedConfig: (_data, base) => base as never,
    });
    fixture = TestBed.createComponent(AddWidgetDialogComponent);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  function item(el: HTMLElement, label: string): Element | undefined {
    return Array.from(el.querySelectorAll('.widget-type-item'))
      .find(row => row.querySelector('.widget-label')?.textContent?.trim() === label);
  }

  function buttons(el: HTMLElement): string[] {
    return Array.from(el.querySelectorAll('.dialog-actions button')).map(b => b.textContent?.trim() ?? '');
  }

  beforeEach(() => language.set('en'));
  afterEach(() => TestBed.resetTestingModule());

  it('a host without translation shows the English texts', () => {
    const el = render(false);

    expect(el.querySelector('.dialog-description')?.textContent?.trim()).toBe('Select a widget type to add to your MeshBoard:');
    expect(el.querySelector('.list-header')?.textContent?.trim()).toBe('Available Widgets');
    expect(buttons(el)).toEqual(['Cancel', 'Add Widget']);
    expect(item(el, 'Line Chart')?.querySelector('.widget-description')?.textContent?.trim())
      .toBe('Display time-series data as a multi-series line chart with optional multiple Y-axes');
    expect(item(el, 'Status List')?.querySelector('.widget-description')?.textContent?.trim())
      .toBe('Display a list of entities with a colored status per row');
    // Only a host's own type without a description key gets the generic text.
    expect(item(el, 'Host Gadget')?.querySelector('.widget-description')?.textContent?.trim()).toBe('Widget for displaying data');
  });

  it('every built-in widget type has its own description, in English and German', () => {
    render(true);
    const generic = new Set(['Widget for displaying data', 'Widget zur Anzeige von Daten']);
    const descriptions = (): Map<string, string> => new Map(
      Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('.widget-type-item'))
        .map(row => [row.querySelector('.widget-label')?.textContent?.trim() ?? '', row.querySelector('.widget-description')?.textContent?.trim() ?? ''])
    );

    for (const lang of ['en', 'de']) {
      language.set(lang);
      fixture.detectChanges();
      const shown = descriptions();
      shown.delete('Host Gadget');
      expect(shown.size, lang).toBeGreaterThan(0);
      for (const [label, description] of shown) {
        expect(generic.has(description), `${lang}: ${label}`).toBe(false);
      }
    }
    expect(descriptions().get('KI-Einblicke')).toBe('Lässt die KI die Daten des MeshBoards zusammenfassen und erklären');
    expect(descriptions().get('Übersichtskarte')).toBe('Fasst Werte mehrerer Entitäten in einer Karte zusammen (Anzahl, Summe, Durchschnitt, Minimum, Maximum)');
  });

  it('a German host lists German names and descriptions and relabels on a language switch, keeping the selection', () => {
    const el = render(true);
    item(el, 'Pie Chart')?.dispatchEvent(new MouseEvent('click'));
    fixture.detectChanges();

    language.set('de');
    fixture.detectChanges();

    expect(el.querySelector('.dialog-description')?.textContent?.trim()).toBe('Wählen Sie den Widget-Typ, den Sie Ihrem MeshBoard hinzufügen möchten:');
    expect(el.querySelector('.list-header')?.textContent?.trim()).toBe('Verfügbare Widgets');
    expect(buttons(el)).toEqual(['Abbrechen', 'Widget hinzufügen']);
    expect(item(el, 'Pie Chart')).toBeUndefined();
    const pie = item(el, 'Kreisdiagramm');
    expect(pie?.querySelector('.widget-description')?.textContent?.trim()).toBe('Zeigt die Verteilung von Daten als Kreis- oder Ringdiagramm an');
    expect(pie?.classList.contains('selected')).toBe(true);
    expect(item(el, 'Tabelle')).toBeTruthy();
    expect(item(el, 'Statusliste')?.querySelector('.widget-description')?.textContent?.trim()).toBe('Zeigt eine Liste von Entitäten mit farbigem Status pro Zeile an');
    expect(item(el, 'Host Gadget')?.querySelector('.widget-description')?.textContent?.trim()).toBe('Widget zur Anzeige von Daten');
    // The host's own type keeps its name.
    expect(item(el, 'Host Gadget')).toBeTruthy();

    language.set('en');
    fixture.detectChanges();
    expect(item(el, 'Pie Chart')?.classList.contains('selected')).toBe(true);
    expect(buttons(el)).toEqual(['Cancel', 'Add Widget']);
  });

  it('a host that registers its own label for a built-in type keeps that label', () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: WindowService, useValue: { open: vi.fn() } },
        { provide: MM_LANGUAGE, useValue: language.asReadonly() },
        { provide: MM_TRANSLATE, useValue: (key: string) => (language() === 'de' ? lookupMmTable(DE, key) : undefined) },
      ],
    });
    const registry = TestBed.inject(WidgetRegistryService);
    registerDefaultWidgets(registry);
    const kpi = registry.getRegistration('kpi');
    registry.registerWidget({ ...kpi!, label: 'Kennzahl (Host)' });
    language.set('de');

    expect(registry.getWidgetLabel('kpi')).toBe('Kennzahl (Host)');
    expect(registry.getWidgetLabel('gauge')).toBe('Messanzeige');
  });
});
