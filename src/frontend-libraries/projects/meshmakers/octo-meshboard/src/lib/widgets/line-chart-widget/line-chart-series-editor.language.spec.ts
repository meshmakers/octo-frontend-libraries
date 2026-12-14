import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of } from 'rxjs';
import { MM_LANGUAGE, MM_TRANSLATE, lookupMmTable } from '@meshmakers/shared-ui';
import DE from '../../../../i18n/de.json';
import { LineChartSeriesEditorComponent } from './line-chart-series-editor.component';
import { QueryExecutorService } from '../../services/query-executor.service';
import { MeshBoardStateService } from '../../services/meshboard-state.service';
import { GetSystemPersistentQueriesDtoGQL } from '../../graphQL/getSystemPersistentQueries';
import { LineChartFormulaSeries, LineChartQuerySeries } from '../../models/meshboard.models';

/**
 * The series editor of the line chart follows a language switch while it is open (AB#6082): the
 * row messages of an invalid query row and of a formula row, and the labels and shown values of
 * missing values, line style and aggregation.
 */
describe('LineChartSeriesEditorComponent — language switch', () => {
  const language = signal('en');
  let fixture: ComponentFixture<LineChartSeriesEditorComponent>;

  /** A query row without value field (invalid), aggregated by the resolution. */
  const CHARGE: LineChartQuerySeries = {
    kind: 'query', key: 'charge', valueField: '', categoryField: 'timestamp',
    dataSource: { type: 'persistentQuery', queryRtId: 'q-bat', queryFamily: 'streamData', resolutionAware: true, requiredAggregation: 'SUM' }
  };
  /** A formula row without formula. */
  const LINE: LineChartFormulaSeries = { kind: 'formula', key: 'line', formula: '' };

  function el(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function rowMessages(): string[] {
    return Array.from(el().querySelectorAll('.row-error')).map(e => e.textContent?.trim() ?? '');
  }

  function labelOf(id: string): string {
    return el().querySelector(`label[for="${id}"]`)?.textContent?.trim() ?? '';
  }

  function shownValue(selector: string): string {
    return el().querySelector(`${selector} .k-input-value-text`)?.textContent?.trim() ?? '';
  }

  async function settle(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(async () => {
    language.set('en');
    TestBed.configureTestingModule({
      imports: [LineChartSeriesEditorComponent],
      providers: [
        provideNoopAnimations(),
        { provide: MM_LANGUAGE, useValue: language.asReadonly() },
        { provide: MM_TRANSLATE, useValue: (key: string) => (language() === 'de' ? lookupMmTable(DE, key) : undefined) },
        { provide: QueryExecutorService, useValue: { fetchStreamDataColumns: vi.fn().mockResolvedValue([]) } },
        { provide: MeshBoardStateService, useValue: { resolveStreamDataTimeArgs: vi.fn(() => undefined), getEntitySelectors: vi.fn(() => []) } },
        { provide: GetSystemPersistentQueriesDtoGQL, useValue: { fetch: vi.fn(() => of({ data: { runtime: { systemPersistentQuery: { items: [] } } } })) } }
      ]
    });
    fixture = TestBed.createComponent(LineChartSeriesEditorComponent);
    fixture.componentRef.setInput('series', [structuredClone(CHARGE), structuredClone(LINE)]);
    await settle();
  });

  it('switches row messages, option labels and shown option values to German and back', async () => {
    const missingId = el().querySelector('[data-series-missing="0"]')?.getAttribute('id') ?? '';
    const dashId = el().querySelector('[data-series-dash="1"]')?.getAttribute('id') ?? '';
    // "Aggregation" is the same word in German; the shown function proves the switch.
    const aggregation = (): HTMLElement | null => el().querySelector('kendo-dropdownlist[aria-label="Aggregation"]');

    expect(rowMessages()).toEqual(['Select a value field.', 'Enter a formula.']);
    expect(labelOf(missingId)).toBe('Missing values');
    expect(labelOf(dashId)).toBe('Line style');
    expect(shownValue('[data-series-missing="0"]')).toBe('No value (gap)');
    expect(shownValue('[data-series-dash="1"]')).toBe('Solid');
    expect(aggregation()?.querySelector('.k-input-value-text')?.textContent?.trim()).toBe('Sum');

    language.set('de');
    await settle();

    expect(rowMessages()).toEqual(['Wählen Sie ein Wertfeld aus.', 'Geben Sie eine Formel ein.']);
    expect(labelOf(missingId)).toBe('Fehlende Werte');
    expect(labelOf(dashId)).toBe('Linienstil');
    expect(shownValue('[data-series-missing="0"]')).toBe('Kein Wert (Lücke)');
    expect(shownValue('[data-series-dash="1"]')).toBe('Durchgezogen');
    expect(aggregation()?.querySelector('.k-input-value-text')?.textContent?.trim()).toBe('Summe');

    language.set('en');
    await settle();

    expect(rowMessages()).toEqual(['Select a value field.', 'Enter a formula.']);
    expect(labelOf(missingId)).toBe('Missing values');
    expect(shownValue('[data-series-dash="1"]')).toBe('Solid');
  });
});
