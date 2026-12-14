import { Provider, Signal, WritableSignal, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { WindowRef } from '@progress/kendo-angular-dialog';
import { MM_LANGUAGE, MM_TRANSLATE, lookupMmTable } from '@meshmakers/shared-ui';
import DE from '../../../../i18n/de.json';
import { meshBoardTextKey } from '../../texts/meshboard-texts';
import { GetRuntimeQueryColumnsDtoGQL } from '../../graphQL/getRuntimeQueryColumns';
import { QueryExecutorService } from '../../services/query-executor.service';
import { MeshBoardStateService } from '../../services/meshboard-state.service';
import {
  DEFAULT_PIE_CHART_CONFIG_MESSAGES,
  PIE_CHART_CONFIG_I18N_AREA,
  PieChartConfigDialogComponent
} from './pie-chart-config-dialog.component';

type Texts = typeof DEFAULT_PIE_CHART_CONFIG_MESSAGES;

/** German text of a member, read from i18n/de.json. */
function de(member: keyof Texts): unknown {
  return lookupMmTable(DE, meshBoardTextKey(PIE_CHART_CONFIG_I18N_AREA, member));
}

/** The pie chart configuration dialog follows the host language and keeps the unsaved form on a switch. */
describe('PieChartConfigDialogComponent language', () => {
  let close: ReturnType<typeof vi.fn>;

  function configure(extraProviders: Provider[] = []): void {
    close = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        { provide: WindowRef, useValue: { close } },
        { provide: MeshBoardStateService, useValue: { getVariables: () => [], getEntitySelectors: () => [] } },
        { provide: QueryExecutorService, useValue: {} },
        { provide: GetRuntimeQueryColumnsDtoGQL, useValue: {} },
        ...extraProviders
      ]
    });
    TestBed.overrideComponent(PieChartConfigDialogComponent, { set: { template: '', imports: [] } });
  }

  async function open(): Promise<PieChartConfigDialogComponent> {
    const cmp = TestBed.createComponent(PieChartConfigDialogComponent).componentInstance;
    await cmp.ngOnInit();
    return cmp;
  }

  function texts(cmp: PieChartConfigDialogComponent): Signal<Texts> {
    return (cmp as unknown as { texts: Signal<Texts> }).texts;
  }

  it('keeps the English defaults without a host translation', async () => {
    configure();
    const cmp = await open();

    expect(texts(cmp)()).toEqual(DEFAULT_PIE_CHART_CONFIG_MESSAGES);
    expect(cmp.legendPositions().map(o => o.label)).toEqual(['Top', 'Bottom', 'Left', 'Right']);
    expect(cmp.dataSourceTypes().map(o => o.label)).toEqual(['Query', 'Construction Kit Query']);
  });

  describe('with a host translation', () => {
    let language: WritableSignal<string>;

    beforeEach(() => {
      language = signal('de');
      configure([
        { provide: MM_LANGUAGE, useValue: language.asReadonly() },
        { provide: MM_TRANSLATE, useValue: (key: string) => (language() === 'de' ? lookupMmTable(DE, key) : undefined) }
      ]);
    });

    it('shows the German texts of i18n/de.json', async () => {
      const cmp = await open();

      expect(texts(cmp)().dataSourceSection).toBe('Datenquelle');
      for (const member of Object.keys(DEFAULT_PIE_CHART_CONFIG_MESSAGES) as (keyof Texts)[]) {
        expect(texts(cmp)()[member], member).toBe(de(member));
      }
      expect(cmp.legendPositions().map(o => o.label)).toEqual(
        [de('positionTop'), de('positionBottom'), de('positionLeft'), de('positionRight')]);
    });

    it('relabels on a language switch and keeps the unsaved configuration', async () => {
      language.set('en');
      const cmp = await open();
      cmp.form.chartType = 'donut';
      cmp.form.categoryField = 'status';
      cmp.form.valueField = 'count';
      cmp.form.legendPosition = 'top';
      const valuesBefore = cmp.legendPositions().map(o => o.value);
      expect(texts(cmp)().chartTypeDonut).toBe(DEFAULT_PIE_CHART_CONFIG_MESSAGES.chartTypeDonut);

      language.set('de');

      expect(texts(cmp)().chartTypeDonut).toBe(de('chartTypeDonut'));
      expect(texts(cmp)().chartTypeDonut).not.toBe(DEFAULT_PIE_CHART_CONFIG_MESSAGES.chartTypeDonut);
      expect(cmp.legendPositions()[0].label).toBe(de('positionTop'));
      expect(cmp.legendPositions().map(o => o.value)).toEqual(valuesBefore);
      expect(cmp.form).toMatchObject({ chartType: 'donut', categoryField: 'status', valueField: 'count', legendPosition: 'top' });
    });
  });
});
