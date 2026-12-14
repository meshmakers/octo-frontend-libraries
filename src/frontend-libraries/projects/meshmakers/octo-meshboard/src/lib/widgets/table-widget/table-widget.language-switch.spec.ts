import { TestBed } from '@angular/core/testing';
import { WritableSignal, computed, signal } from '@angular/core';
import { TableWidgetComponent } from './table-widget.component';
import { MeshBoardStateService } from '../../services/meshboard-state.service';
import { TableWidgetConfig } from '../../models/meshboard.models';
import { MESHBOARD_LANGUAGE } from '../../utils/meshboard-language';
import { MESHBOARD_LABEL_RESOLVER, MeshBoardLabelRequest } from '../../utils/meshboard-labels';
import { MESHBOARD_MESSAGES, MeshBoardMessages } from '../../utils/meshboard-messages';

const LABELS: Record<string, Record<string, string>> = {
  en: { PAID: 'Paid' },
  de: { PAID: 'Bezahlt' },
};

function create(language: WritableSignal<string>, provideLanguage: boolean): TableWidgetComponent {
  // A signal source: the host's list texts in the current language.
  const messages = computed<MeshBoardMessages>(() => language() === 'de'
    ? { tableList: { booleanYes: 'Ja', booleanNo: 'Nein' } }
    : { tableList: { booleanYes: 'Yes', booleanNo: 'No' } });
  TestBed.configureTestingModule({
    providers: [
      { provide: MeshBoardStateService, useValue: { timeZoneMode: signal('local') } },
      ...(provideLanguage ? [{ provide: MESHBOARD_LANGUAGE, useValue: language }] : []),
      // A host resolver that reads its own language signal (as the Studio's does).
      { provide: MESHBOARD_LABEL_RESOLVER, useValue: (r: MeshBoardLabelRequest) => LABELS[language()][r.value] ?? null },
      { provide: MESHBOARD_MESSAGES, useValue: messages }
    ]
  });
  const cmp = TestBed.runInInjectionContext(() => new TableWidgetComponent());
  cmp.config = {
    id: 'w6156', type: 'table', title: 'Invoices', col: 1, row: 1, colSpan: 2, rowSpan: 2,
    dataSource: { type: 'persistentQuery', queryRtId: 'q1' },
    columns: [{ field: 'state', title: 'State' }]
  } as TableWidgetConfig;
  return cmp;
}

/** AB#6156: enum cells and the list texts of a table widget follow a language switch without a refetch. */
describe('TableWidgetComponent - language switch (AB#6156)', () => {
  for (const provideLanguage of [true, false]) {
    it(`relabels enum cells through the resolver (MESHBOARD_LANGUAGE ${provideLanguage ? 'provided' : 'not provided'})`, () => {
      const language = signal('en');
      const cmp = create(language, provideLanguage);
      const refresh = vi.spyOn(cmp, 'refresh').mockImplementation(() => undefined);

      expect(cmp.listViewColumns()[0].formatter!('PAID', { state: 'PAID' })).toBe('Paid');
      language.set('de');
      // The cell formatter asks the resolver at render time; the list re-renders its cells on the host's
      // language change (shared-ui list view, MM_LANGUAGE), so the visible cell shows the new label.
      expect(cmp.listViewColumns()[0].formatter!('PAID', { state: 'PAID' })).toBe('Bezahlt');
      expect(refresh).not.toHaveBeenCalled();
    });
  }

  it('hands the list texts (Yes / No) of the new language to the list', () => {
    const language = signal('en');
    const cmp = create(language, true);
    const texts = (cmp as unknown as { texts: () => MeshBoardMessages }).texts;

    expect(texts().tableList?.booleanYes).toBe('Yes');
    language.set('de');
    expect(texts().tableList?.booleanYes).toBe('Ja');
    expect(texts().tableList?.booleanNo).toBe('Nein');
  });
});
