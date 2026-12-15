import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { MM_LANGUAGE, MM_TRANSLATE, lookupMmTable } from '@meshmakers/shared-ui';
import DE from '../../../../i18n/de.json';
import { EditWidgetDialogComponent } from './edit-widget-dialog.component';
import { MeshBoardGridService } from '../../services/meshboard-grid.service';
import { AnyWidgetConfig } from '../../models/meshboard.models';

/**
 * The edit-widget dialog during a live language switch (AB#6082): a validation error stays and is
 * shown in the new language, the selected zone stays selected with its translated label.
 */
describe('EditWidgetDialogComponent — language switch', () => {
  const language = signal('en');
  let fixture: ComponentFixture<EditWidgetDialogComponent>;
  let grid: { wouldCauseOverlap: ReturnType<typeof vi.fn>; isOutOfBounds: ReturnType<typeof vi.fn> };

  const widget = (extra: Partial<AnyWidgetConfig> = {}): AnyWidgetConfig => ({
    id: 'w1', type: 'kpi', title: 'Output', col: 1, row: 1, colSpan: 2, rowSpan: 1,
    dataSource: { type: 'static' }, ...extra
  } as unknown as AnyWidgetConfig);

  function render(config: AnyWidgetConfig): HTMLElement {
    fixture = TestBed.createComponent(EditWidgetDialogComponent);
    fixture.componentInstance.widget = config;
    fixture.componentInstance.widgets = [config];
    fixture.componentInstance.gridService = grid as unknown as MeshBoardGridService;
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  function switchTo(lang: string): void {
    language.set(lang);
    fixture.detectChanges();
  }

  function errorText(el: HTMLElement): string | undefined {
    return el.querySelector('.form-error')?.textContent?.trim();
  }

  function zoneShown(el: HTMLElement): string | undefined {
    return el.querySelector('#editWidgetZone .k-input-value-text')?.textContent?.trim();
  }

  beforeEach(() => {
    language.set('en');
    grid = { wouldCauseOverlap: vi.fn().mockReturnValue(false), isOutOfBounds: vi.fn().mockReturnValue(false) };
    TestBed.configureTestingModule({
      imports: [EditWidgetDialogComponent],
      providers: [
        provideNoopAnimations(),
        { provide: MM_LANGUAGE, useValue: language.asReadonly() },
        { provide: MM_TRANSLATE, useValue: (key: string) => (language() === 'de' ? lookupMmTable(DE, key) : undefined) }
      ]
    });
  });

  it('keeps an overlap error across a switch and shows it in the new language', () => {
    grid.wouldCauseOverlap.mockReturnValue(true);
    const el = render(widget());
    const save = vi.fn();
    fixture.componentInstance.save.subscribe(save);

    fixture.componentInstance.onSave();
    fixture.detectChanges();
    expect(errorText(el)).toBe('Position overlaps with another widget. Please choose a different position.');

    switchTo('de');
    expect(fixture.componentInstance.error).toBe('overlap');
    expect(errorText(el)).toBe('Die Position überschneidet sich mit einem anderen Widget. Bitte wählen Sie eine andere Position.');

    switchTo('en');
    expect(errorText(el)).toBe('Position overlaps with another widget. Please choose a different position.');
    expect(save).not.toHaveBeenCalled();
  });

  it('keeps an out-of-bounds error across a switch', () => {
    grid.isOutOfBounds.mockReturnValue(true);
    const el = render(widget());

    fixture.componentInstance.onSave();
    switchTo('de');
    expect(errorText(el)).toBe('Das Widget reicht über das Raster hinaus. Verringern Sie Spalte oder Breite.');
  });

  it('keeps the selected zone across a switch, relabelled, and saves it unchanged', () => {
    const el = render(widget());
    expect(zoneShown(el)).toBe('Grid');

    fixture.componentInstance.onZoneChange(fixture.componentInstance.zoneOptions()[1]);
    fixture.detectChanges();
    expect(zoneShown(el)).toBe('Banner');

    switchTo('de');
    expect(fixture.componentInstance.form.zone).toBe('banner');
    expect(fixture.componentInstance.selectedZoneOption).toEqual({ text: 'Banner', value: 'banner' });

    fixture.componentInstance.onZoneChange(fixture.componentInstance.zoneOptions()[0]);
    fixture.detectChanges();
    expect(zoneShown(el)).toBe('Raster');

    switchTo('en');
    expect(zoneShown(el)).toBe('Grid');
    const save = vi.fn();
    fixture.componentInstance.save.subscribe(save);
    fixture.componentInstance.onSave();
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ id: 'w1', zone: 'grid' }));
  });

  it('a stored banner widget opens with the translated banner zone and skips grid validation', () => {
    language.set('de');
    const el = render(widget({ zone: 'banner' } as Partial<AnyWidgetConfig>));
    expect(zoneShown(el)).toBe('Banner');
    expect(el.textContent).toContain('Banner-Widgets werden als Stapel in voller Breite über dem Raster angezeigt.');

    switchTo('en');
    expect(el.textContent).toContain('Banner widgets are rendered as a full-width stack above the grid.');
    grid.wouldCauseOverlap.mockReturnValue(true);
    const save = vi.fn();
    fixture.componentInstance.save.subscribe(save);
    fixture.componentInstance.onSave();
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ zone: 'banner' }));
  });

  it('keeps the overlap error, the user-chosen zone and the edited position together across EN -> DE -> EN', () => {
    grid.wouldCauseOverlap.mockReturnValue(true);
    const el = render(widget({ zone: 'banner' } as Partial<AnyWidgetConfig>));
    const component = fixture.componentInstance;
    const save = vi.fn();
    component.save.subscribe(save);

    // The user moves the banner widget into the grid, edits its position and tries to save.
    component.onZoneChange(component.zoneOptions()[0]);
    component.form.col = 3;
    component.form.title = 'Line 2 output';
    component.onSave();
    fixture.detectChanges();
    expect(errorText(el)).toBe('Position overlaps with another widget. Please choose a different position.');
    expect(zoneShown(el)).toBe('Grid');

    switchTo('de');
    expect(component.error).toBe('overlap');
    expect(errorText(el)).toBe('Die Position überschneidet sich mit einem anderen Widget. Bitte wählen Sie eine andere Position.');
    expect(component.form.zone).toBe('grid');
    expect(zoneShown(el)).toBe('Raster');
    expect(component.form.col).toBe(3);
    expect(component.form.title).toBe('Line 2 output');

    switchTo('en');
    expect(errorText(el)).toBe('Position overlaps with another widget. Please choose a different position.');
    expect(zoneShown(el)).toBe('Grid');
    expect(component.form).toEqual(expect.objectContaining({ zone: 'grid', col: 3, title: 'Line 2 output' }));
    expect(save).not.toHaveBeenCalled();
  });
});
