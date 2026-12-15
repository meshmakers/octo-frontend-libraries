import { TestBed } from '@angular/core/testing';
import { WritableSignal, signal } from '@angular/core';
import { TableColumn } from '@meshmakers/shared-ui';
import { TableWidgetComponent } from './table-widget.component';
import { MeshBoardStateService } from '../../services/meshboard-state.service';
import { TableWidgetConfig } from '../../models/meshboard.models';
import { MESHBOARD_LANGUAGE } from '../../utils/meshboard-language';
import { MESHBOARD_LABEL_RESOLVER, MeshBoardLabelRequest } from '../../utils/meshboard-labels';

const LABELS: Record<string, Record<string, string>> = {
  en: { PAID: 'Paid', OPEN: 'OPEN' },
  de: { PAID: 'Bezahlt', OPEN: 'Offen' },
};

function create(language: WritableSignal<string>, extra: Partial<TableWidgetConfig> = {}): TableWidgetComponent {
  TestBed.configureTestingModule({
    providers: [
      { provide: MeshBoardStateService, useValue: { timeZoneMode: signal('local') } },
      { provide: MESHBOARD_LANGUAGE, useValue: language },
      // A host resolver that reads its own language signal (as the Studio's does).
      { provide: MESHBOARD_LABEL_RESOLVER, useValue: (r: MeshBoardLabelRequest) => LABELS[language()][r.value] ?? null }
    ]
  });
  const cmp = TestBed.runInInjectionContext(() => new TableWidgetComponent());
  cmp.config = {
    id: 'w6168', type: 'table', title: 'Invoices', col: 1, row: 1, colSpan: 2, rowSpan: 2,
    dataSource: { type: 'runtimeEntity', ckTypeId: 'System/Invoice' },
    columns: [{ field: 'state', title: 'State' }],
    ...extra
  } as TableWidgetConfig;
  return cmp;
}

/** The column's `cellTitle` (shared-ui `TableColumn`). */
const titleOf = (column: unknown): ((item: unknown) => string | null | undefined) | undefined =>
  (column as TableColumn).cellTitle;

/** AB#6168: an enum cell shows the label; the original identifier is its tooltip. */
describe('TableWidgetComponent - enum cell title (AB#6168)', () => {
  it('shows the label as text and the raw identifier as cell title', () => {
    const cmp = create(signal('de'));
    const column = cmp.listViewColumns()[0];
    const row = { state: 'PAID' };

    expect(column.formatter!('PAID', row)).toBe('Bezahlt');
    expect(titleOf(column)!(row)).toBe('PAID');
  });

  it('after a language switch the label changes while the title stays the raw identifier', () => {
    const language = signal('de');
    const cmp = create(language);
    const row = { state: 'PAID' };
    vi.spyOn(cmp, 'refresh').mockImplementation(() => undefined);

    expect(cmp.listViewColumns()[0].formatter!('PAID', row)).toBe('Bezahlt');
    expect(titleOf(cmp.listViewColumns()[0])!(row)).toBe('PAID');
    language.set('en');
    expect(cmp.listViewColumns()[0].formatter!('PAID', row)).toBe('Paid');
    expect(titleOf(cmp.listViewColumns()[0])!(row)).toBe('PAID');
  });

  it('no title when the label equals the raw value or no label exists', () => {
    const cmp = create(signal('en'));
    const column = cmp.listViewColumns()[0];

    expect(column.formatter!('OPEN', { state: 'OPEN' })).toBe('OPEN');
    expect(titleOf(column)!({ state: 'OPEN' })).toBeNull();
    expect(titleOf(column)!({ state: 'UNKNOWN' })).toBeNull();
    expect(titleOf(column)!({ state: null })).toBeNull();
    expect(titleOf(column)!({})).toBeNull();
  });

  it('resolves the label once per rendered cell: the tooltip reuses the text resolution (AB#6082 M7)', () => {
    const language = signal('de');
    const calls: string[] = [];
    TestBed.configureTestingModule({
      providers: [
        { provide: MeshBoardStateService, useValue: { timeZoneMode: signal('local') } },
        { provide: MESHBOARD_LANGUAGE, useValue: language },
        {
          provide: MESHBOARD_LABEL_RESOLVER,
          useValue: (r: MeshBoardLabelRequest) => {
            if (r.kind === 'tableCell') {
              calls.push(r.value);
            }
            return LABELS[language()][r.value] ?? null;
          }
        }
      ]
    });
    const cmp = TestBed.runInInjectionContext(() => new TableWidgetComponent());
    cmp.config = {
      id: 'w-once', type: 'table', title: 'Invoices', col: 1, row: 1, colSpan: 2, rowSpan: 2,
      dataSource: { type: 'runtimeEntity', ckTypeId: 'System/Invoice' },
      columns: [{ field: 'state', title: 'State' }]
    } as TableWidgetConfig;
    const column = cmp.listViewColumns()[0];

    // Tooltip first (the cell's title attribute), then the text — one resolver call.
    expect(titleOf(column)!({ state: 'PAID' })).toBe('PAID');
    expect(column.formatter!('PAID', { state: 'PAID' })).toBe('Bezahlt');
    expect(calls).toEqual(['PAID']);

    // The next render resolves afresh (the reuse is one-shot), also in the other order.
    expect(column.formatter!('PAID', { state: 'PAID' })).toBe('Bezahlt');
    expect(titleOf(column)!({ state: 'PAID' })).toBe('PAID');
    expect(column.formatter!('OPEN', { state: 'OPEN' })).toBe('Offen');
    expect(calls).toEqual(['PAID', 'PAID', 'OPEN']);

    // Language switch: new columns, new labels, the title stays the raw identifier.
    vi.spyOn(cmp, 'refresh').mockImplementation(() => undefined);
    language.set('en');
    const english = cmp.listViewColumns()[0];
    expect(english.formatter!('PAID', { state: 'PAID' })).toBe('Paid');
    expect(titleOf(english)!({ state: 'PAID' })).toBe('PAID');
    language.set('de');
    const german = cmp.listViewColumns()[0];
    expect(german.formatter!('PAID', { state: 'PAID' })).toBe('Bezahlt');
    expect(titleOf(german)!({ state: 'PAID' })).toBe('PAID');
  });

  it('a marker column has no raw-value cell title', () => {
    const cmp = create(signal('de'), { valueMarkers: [{ field: 'state', tooltip: 'Manual' }] });

    expect(titleOf(cmp.listViewColumns()[0])).toBeUndefined();
  });
});
