import { registerLocaleData } from '@angular/common';
import localeDeAt from '@angular/common/locales/de-AT';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MM_FORMAT_LOCALE } from '@meshmakers/shared-ui';
import { SecretSafeAttributeNamesService } from '@meshmakers/octo-ui';
import { MESHBOARD_LANGUAGE } from '../utils/meshboard-language';
import { WIDGET_NUMBER_LOCALE } from '../utils/widget-data-utils';
import { MeshBoardDataService } from '../services/meshboard-data.service';
import { QueryExecutorService } from '../services/query-executor.service';
import { MeshBoardStateService } from '../services/meshboard-state.service';
import { MeshBoardVariableService } from '../services/meshboard-variable.service';
import { GetDashboardEntityDtoGQL } from '../graphQL/getDashboardEntity';
import { StatsGridWidgetComponent, StatValue } from './stats-grid-widget/stats-grid-widget.component';
import { SummaryCardWidgetComponent } from './summary-card-widget/summary-card-widget.component';
import { SummaryCardWidgetConfig } from '../models/meshboard.models';
import { RecentItemsWidgetComponent } from '../cockpit/widgets/recent-items-widget.component';
import { COCKPIT_RECENT_ITEMS, CockpitRecentItemsSource } from '../cockpit/cockpit-host';

/**
 * AB#11195 review finding: the stats grid and the recent items formatted in the browser's locale and
 * the summary card in a fixed `de-AT` before AB#11195 — never in `MESHBOARD_LANGUAGE`. They follow the
 * host's `MM_FORMAT_LOCALE` now; without it they keep exactly their earlier locale, also when the host
 * provides `MESHBOARD_LANGUAGE` (a tag the other widgets use).
 */
describe('MeshBoard widgets without a host language fallback (AB#11195)', () => {
  beforeAll(() => registerLocaleData(localeDeAt, 'de-AT'));

  const stub = {};

  function configure(providers: unknown[]): void {
    TestBed.configureTestingModule({
      providers: [
        { provide: MeshBoardDataService, useValue: stub },
        { provide: QueryExecutorService, useValue: stub },
        { provide: MeshBoardStateService, useValue: { setWidgetHiddenForViewer: vi.fn(), setWidgetContentHeight: vi.fn() } },
        { provide: MeshBoardVariableService, useValue: stub },
        { provide: GetDashboardEntityDtoGQL, useValue: stub },
        { provide: SecretSafeAttributeNamesService, useValue: stub },
        ...(providers as never[])
      ]
    });
  }

  const stat = (value: number): StatValue => ({ label: 'Metric', value, color: 'mint', isLoading: false });

  function statsGridValue(value: number): string {
    return TestBed.runInInjectionContext(() => new StatsGridWidgetComponent()).formatValue(stat(value));
  }

  function summaryCardValue(value: number): string {
    const card = TestBed.runInInjectionContext(() => new SummaryCardWidgetComponent());
    return (card as unknown as { formatValue(v: unknown): string }).formatValue(value);
  }

  describe('stats grid', () => {
    it('keeps the browser locale with MESHBOARD_LANGUAGE but without MM_FORMAT_LOCALE', () => {
      // hi-IN groups as 12,34,567.5: a host language that differs from the browser of the test run.
      configure([{ provide: MESHBOARD_LANGUAGE, useValue: 'hi-IN' }]);
      expect(statsGridValue(1234567.5)).toBe((1234567.5).toLocaleString());
      expect(statsGridValue(1234567.5)).not.toBe((1234567.5).toLocaleString('hi-IN'));
    });

    it('does not throw for a malformed MESHBOARD_LANGUAGE tag', () => {
      configure([{ provide: MESHBOARD_LANGUAGE, useValue: 'de AT' }]);
      expect(statsGridValue(1234.5)).toBe((1234.5).toLocaleString());
    });

    it('follows MM_FORMAT_LOCALE and ignores an invalid one', () => {
      const formatLocale = signal('de-AT');
      configure([{ provide: MM_FORMAT_LOCALE, useValue: formatLocale }, { provide: MESHBOARD_LANGUAGE, useValue: 'en-US' }]);
      const cmp = TestBed.runInInjectionContext(() => new StatsGridWidgetComponent());
      expect(cmp.formatValue(stat(1234567.5))).toBe((1234567.5).toLocaleString('de-AT'));
      formatLocale.set('de AT');
      expect(cmp.formatValue(stat(1234567.5))).toBe((1234567.5).toLocaleString());
    });
  });

  describe('summary card', () => {
    it('keeps the fixed de-AT with MESHBOARD_LANGUAGE but without MM_FORMAT_LOCALE', () => {
      configure([{ provide: MESHBOARD_LANGUAGE, useValue: 'en-US' }]);
      expect(WIDGET_NUMBER_LOCALE).toBe('de-AT');
      expect(summaryCardValue(1234.5)).toBe((1234.5).toLocaleString('de-AT', { minimumFractionDigits: 1, maximumFractionDigits: 2 }));
      expect(summaryCardValue(1234.5)).not.toBe((1234.5).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 2 }));
    });

    it('follows MM_FORMAT_LOCALE', () => {
      configure([{ provide: MM_FORMAT_LOCALE, useValue: signal('en-US') }, { provide: MESHBOARD_LANGUAGE, useValue: 'de-AT' }]);
      expect(summaryCardValue(1234.5)).toBe('1,234.5');
    });

    it('keeps de-AT for an invalid MM_FORMAT_LOCALE', () => {
      configure([{ provide: MM_FORMAT_LOCALE, useValue: signal('en US') }]);
      expect(summaryCardValue(1234.5)).toBe((1234.5).toLocaleString('de-AT', { minimumFractionDigits: 1, maximumFractionDigits: 2 }));
    });
  });

  describe('summary card, rendered', () => {
    // AB#11195 (Ariadne, comment 6773411): the card formatted its values once at load time, so a later
    // language switch never reached them. It keeps the raw values and formats them in a computed now.
    const options = { minimumFractionDigits: 0, maximumFractionDigits: 2 };

    async function renderCard(providers: unknown[]) {
      const fetchAggregations = vi.fn().mockResolvedValue(new Map([['t1', 1234567]]));
      TestBed.configureTestingModule({
        providers: [
          { provide: MeshBoardDataService, useValue: { fetchAggregations } },
          { provide: QueryExecutorService, useValue: stub },
          { provide: MeshBoardStateService, useValue: { resolveStreamDataScope: vi.fn().mockReturnValue({ kind: 'unscoped' }) } },
          { provide: MeshBoardVariableService, useValue: stub },
          { provide: GetDashboardEntityDtoGQL, useValue: stub },
          { provide: SecretSafeAttributeNamesService, useValue: stub },
          ...(providers as never[])
        ]
      });
      const fixture = TestBed.createComponent(SummaryCardWidgetComponent);
      fixture.componentInstance.config = {
        id: 'w1', type: 'summaryCard', title: 'Test', col: 1, row: 1, colSpan: 2, rowSpan: 2,
        dataSource: { type: 'runtimeEntity' }, columns: 2,
        tiles: [{ id: 't1', label: 'Metric', aggregationSource: { ckTypeId: 'System/Entity', aggregation: 'count' } }]
      } as SummaryCardWidgetConfig;
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      const text = () => (fixture.nativeElement as HTMLElement).querySelector('.tile-value')?.textContent?.trim();
      return { fixture, text, fetchAggregations };
    }

    it('re-formats a loaded value when MM_FORMAT_LOCALE switches, without reloading data', async () => {
      const formatLocale = signal('de-AT');
      const { fixture, text, fetchAggregations } = await renderCard([{ provide: MM_FORMAT_LOCALE, useValue: formatLocale }]);
      expect(text()).toBe((1234567).toLocaleString('de-AT', options));

      formatLocale.set('en-US');
      fixture.detectChanges();

      expect(text()).toBe('1,234,567');
      expect(fetchAggregations).toHaveBeenCalledTimes(1);
    });

    it('stays in the fixed de-AT without MM_FORMAT_LOCALE', async () => {
      const { text } = await renderCard([{ provide: MESHBOARD_LANGUAGE, useValue: 'en-US' }]);
      expect(text()).toBe((1234567).toLocaleString(WIDGET_NUMBER_LOCALE, options));
      expect(text()).not.toBe('1,234,567');
    });
  });

  describe('recent items', () => {
    const visitedAt = Date.UTC(2026, 8, 28, 10, 45, 30);

    async function absoluteTitle(): Promise<string | null> {
      const source = { revision: signal(0), items: vi.fn().mockResolvedValue([
        { key: '/a', kind: 'page', label: 'A', kindLabel: 'Page', lastVisitedAt: visitedAt, href: '/a' }
      ]), open: vi.fn() };
      TestBed.configureTestingModule({ providers: [{ provide: COCKPIT_RECENT_ITEMS, useValue: source as unknown as CockpitRecentItemsSource }] });
      const fixture = TestBed.createComponent(RecentItemsWidgetComponent);
      fixture.componentRef.setInput('config', {
        id: 'r1', title: 'Recent', col: 1, row: 1, colSpan: 3, rowSpan: 2, dataSource: { type: 'static' }, type: 'recentItems'
      });
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      return (fixture.nativeElement as HTMLElement).querySelector('time')?.getAttribute('title') ?? null;
    }

    it('keeps the browser locale with MESHBOARD_LANGUAGE but without MM_FORMAT_LOCALE', async () => {
      configure([{ provide: MESHBOARD_LANGUAGE, useValue: 'ja-JP' }]);
      const title = await absoluteTitle();
      expect(title).toBe(new Date(visitedAt).toLocaleString());
      expect(title).not.toBe(new Date(visitedAt).toLocaleString('ja-JP'));
    });

    it('follows MM_FORMAT_LOCALE', async () => {
      configure([{ provide: MM_FORMAT_LOCALE, useValue: signal('de-AT') }, { provide: MESHBOARD_LANGUAGE, useValue: 'en-US' }]);
      expect(await absoluteTitle()).toBe(new Date(visitedAt).toLocaleString('de-AT'));
    });
  });
});
