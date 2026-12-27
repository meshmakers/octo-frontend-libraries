import { ComponentFixture, TestBed, fakeAsync, flush, tick } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router } from '@angular/router';
import { Observable, of } from 'rxjs';
import { CommandSettingsService } from '@meshmakers/shared-services';
import { CkModelService } from '@meshmakers/octo-services';
import { SecretSafeAttributeNamesService } from '@meshmakers/octo-ui';
import { MeshBoardStateService } from '../../services/meshboard-state.service';
import { MeshBoardPersistenceService } from '../../services/meshboard-persistence.service';
import { MeshBoardGridService } from '../../services/meshboard-grid.service';
import { QueryExecutionOptions, QueryExecutionResult, QueryExecutorService } from '../../services/query-executor.service';
import { GetEntitiesByCkTypeDtoGQL } from '../../graphQL/getEntitiesByCkType';
import { TableWidgetComponent } from './table-widget.component';
import { TableWidgetConfig } from '../../models/meshboard.models';

/**
 * AB#11810: in a fixed-height tile the table keeps its height for rows at every Studio density. The
 * pager goes when every row fits on one page; the toolbar gives way below a rem-based tile height.
 * Rendered through the real `mm-list-view`; the executor returns `total` rows of a neutral query.
 */
describe('TableWidgetComponent — small tiles at every density (AB#11810)', () => {
  let fixture: ComponentFixture<TableWidgetComponent>;
  let total: number;

  function execute(_family: unknown, _rtId: string, options: QueryExecutionOptions): Observable<QueryExecutionResult> {
    const count = Math.min(options.first ?? 10, total);
    return of({
      family: 'runtime', queryRtId: 'q-1', associatedCkTypeId: null,
      columns: [{ attributePath: 'value' }],
      rows: Array.from({ length: count }, (_, i) => ({
        __typename: 'RtSimpleQueryRow', rtId: `e-${i}`, cells: [{ attributePath: 'value', value: i }]
      })),
      totalCount: total, hasNextPage: count < total, endCursor: null
    });
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TableWidgetComponent],
      providers: [
        provideNoopAnimations(),
        MeshBoardStateService,
        { provide: Router, useValue: { navigate: vi.fn(), url: '/t/ui/meshboards/b' } },
        { provide: CommandSettingsService, useValue: { navigateRelativeToRoute: {}, commandItems: [] } },
        { provide: MeshBoardPersistenceService, useValue: {} },
        { provide: MeshBoardGridService, useValue: { resolveOverlaps: vi.fn().mockReturnValue([]) } },
        { provide: CkModelService, useValue: { isModelAvailableWithMinVersion: vi.fn() } },
        { provide: QueryExecutorService, useValue: { execute: vi.fn(execute) } },
        { provide: GetEntitiesByCkTypeDtoGQL, useValue: {} },
        { provide: SecretSafeAttributeNamesService, useValue: { forCkType: vi.fn().mockResolvedValue([]) } }
      ]
    }).compileComponents();
  });

  function render(pageSize: number): HTMLElement {
    fixture = TestBed.createComponent(TableWidgetComponent);
    fixture.componentInstance.config = {
      id: 'table', type: 'table', title: 'Table', col: 1, row: 1, colSpan: 2, rowSpan: 3,
      dataSource: { type: 'persistentQuery', queryRtId: 'q-1', queryFamily: 'runtime' },
      columns: [{ field: 'value', title: 'Value' }],
      pageSize
    } as TableWidgetConfig;
    fixture.detectChanges();
    tick();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const listView = (host: HTMLElement): Element => host.querySelector('mm-list-view') as Element;

  it('marks the list as one page when every row fits, so the pager is hidden', fakeAsync(() => {
    total = 1;
    const host = render(1);

    expect(listView(host).classList).toContain('table-widget-single-page');
    flush();
  }));

  it('keeps the pager when the rows need more than one page', fakeAsync(() => {
    total = 3;
    const host = render(1);

    expect(listView(host).classList).not.toContain('table-widget-single-page');
    flush();
  }));

  it('styles the widget as a size container whose toolbar gives way below a rem-based height', () => {
    // The thresholds must scale with the density (root font size), so they are in rem, not px.
    const styles = (TableWidgetComponent as unknown as { ɵcmp: { styles: string[] } }).ɵcmp.styles.join('\n');

    expect(styles).toMatch(/container-type:\s*size/);
    expect(styles).toMatch(/@container mm-table-widget \(max-height:\s*14rem\)[\s\S]*\.k-grid-toolbar[\s\S]*display:\s*none/);
    expect(styles).toMatch(/table-widget-single-page[\s\S]*\.k-grid-pager[\s\S]*display:\s*none/);
  });

  it('is no size container in the banner zone, where the table grows with its rows', () => {
    // Banner widgets (zone 'banner', and legacy `chromeless: true` without a zone, which the registry maps
    // to 'banner') sit in `.banner-zone-item` without a fixed height; size containment would make the
    // widget 0 px high there.
    const styles = (TableWidgetComponent as unknown as { ɵcmp: { styles: string[] } }).ɵcmp.styles.join('\n');

    expect(styles).toMatch(/\.banner-zone-item[^{]*\.table-widget[^{]*\{\s*container-type:\s*normal/);
  });

  it('places the banner-zone opt-out after the size container rule, so it wins at equal or higher specificity', () => {
    const styles = (TableWidgetComponent as unknown as { ɵcmp: { styles: string[] } }).ɵcmp.styles.join('\n');

    const sizeAt = styles.search(/container-type:\s*size/);

    expect(sizeAt).toBeGreaterThan(-1);
    expect(styles.search(/container-type:\s*normal/)).toBeGreaterThan(sizeAt);
  });

  it('gives header and data cells a compact rem padding only in a low tile, so one row fits under the header', () => {
    // AB#11810 follow-up: at extra large (18 px) the default cell padding (0.75rem) left only half a row
    // in a three-row tile (166 px); the compact padding is in rem and applies only inside the low-tile rule.
    const styles = (TableWidgetComponent as unknown as { ɵcmp: { styles: string[] } }).ɵcmp.styles.join('\n');
    const lowTileStart = styles.indexOf('@container mm-table-widget');

    expect(lowTileStart).toBeGreaterThan(-1);
    expect(styles.slice(lowTileStart)).toMatch(/\.k-table-th[\s\S]*\.k-table-td[\s\S]*padding-block:\s*0\.25rem/);
    expect(styles.slice(0, lowTileStart)).not.toMatch(/padding-block/);
  });
});
