import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { WindowRef } from '@progress/kendo-angular-dialog';
import { MM_LANGUAGE, MM_TRANSLATE, lookupMmTable } from '@meshmakers/shared-ui';
import DE from '../../../../i18n/de.json';
import { SummaryCardConfigDialogComponent } from './summary-card-config-dialog.component';
import { MeshBoardStateService } from '../../services/meshboard-state.service';
import { SummaryCardTile } from '../../models/meshboard.models';

/**
 * Editing an existing summary card while the language switches (AB#6082): the option labels are
 * translated, the stored values (color, size, source) are what was there before.
 */
describe('SummaryCardConfigDialogComponent — language switch', () => {
  const language = signal('en');
  let fixture: ComponentFixture<SummaryCardConfigDialogComponent>;
  let close: ReturnType<typeof vi.fn>;

  const tiles: SummaryCardTile[] = [
    {
      id: 'meters', label: 'Meters', labels: { de: 'Zähler' }, suffix: 'pcs',
      color: 'warning', size: 'full',
      aggregationSource: { ckTypeId: 'Test/Meter', aggregation: 'sum', attribute: 'reading' }
    },
    {
      id: 'plant', label: 'Plant power', prefix: '~',
      color: 'success', size: 'normal',
      entitySource: { rtId: '65a0', ckTypeId: 'Test/Plant', attributePath: 'power' }
    }
  ];

  beforeEach(async () => {
    language.set('en');
    close = vi.fn();
    TestBed.configureTestingModule({
      imports: [SummaryCardConfigDialogComponent],
      providers: [
        provideNoopAnimations(),
        { provide: MM_LANGUAGE, useValue: language.asReadonly() },
        { provide: MM_TRANSLATE, useValue: (key: string) => (language() === 'de' ? lookupMmTable(DE, key) : undefined) },
        { provide: MeshBoardStateService, useValue: { getEntitySelectors: () => [] } },
        { provide: WindowRef, useValue: { close } }
      ]
    });
    fixture = TestBed.createComponent(SummaryCardConfigDialogComponent);
    fixture.componentInstance.initialColumns = 3;
    fixture.componentInstance.initialTiles = structuredClone(tiles);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  function shownValues(): string[] {
    return Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('kendo-dropdownlist .k-input-value-text'))
      .map(e => e.textContent?.trim() ?? '');
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent?.replace(/\s+/g, ' ') ?? '';
  }

  it('relabels the options of the open tiles and saves the stored values unchanged', async () => {
    expect(shownValues()).toEqual(expect.arrayContaining(['warning', 'full', 'aggregation', 'sum', 'success', 'normal', 'entity']));

    language.set('de');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(shownValues()).toEqual(expect.arrayContaining(['Warnung', 'Volle Breite', 'Aggregation', 'Summe', 'Erfolg', 'Normal', 'Entität']));
    expect(text()).toContain('Kacheln');
    expect(text()).toContain('Rasterspalten');
    expect(text()).toContain('Speichern');

    fixture.componentInstance.onSave();

    expect(close).toHaveBeenCalledTimes(1);
    const result = close.mock.calls[0][0] as { columns: number; tiles: SummaryCardTile[] };
    expect(result.columns).toBe(3);
    expect(result.tiles.map(t => ({ color: t.color, size: t.size }))).toEqual([
      { color: 'warning', size: 'full' },
      { color: 'success', size: 'normal' }
    ]);
    expect(result.tiles[0].aggregationSource).toEqual(tiles[0].aggregationSource);
    expect(result.tiles[0].entitySource).toBeUndefined();
    expect(result.tiles[1].entitySource).toEqual(tiles[1].entitySource);
    expect(result.tiles[1].aggregationSource).toBeUndefined();
    expect(result.tiles[0].labels).toEqual({ de: 'Zähler' });
    expect(result.tiles[0].label).toBe('Meters');
  });
});
