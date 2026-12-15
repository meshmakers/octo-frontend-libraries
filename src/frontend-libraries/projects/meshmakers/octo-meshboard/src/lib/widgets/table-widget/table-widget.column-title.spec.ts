import { TestBed } from '@angular/core/testing';
import { WritableSignal, signal } from '@angular/core';
import { TableWidgetComponent } from './table-widget.component';
import { MeshBoardStateService } from '../../services/meshboard-state.service';
import { TableColumn, TableWidgetConfig } from '../../models/meshboard.models';
import { MESHBOARD_LANGUAGE } from '../../utils/meshboard-language';
import { MESHBOARD_LABEL_RESOLVER, MeshBoardLabelRequest } from '../../utils/meshboard-labels';
import { generatedColumnTitle, generatedQueryColumnTitle, isGeneratedColumnTitle } from './table-column-labels';

/**
 * Attribute labels as a host knows them (the Studio's CK labels): German labels, and in English the
 * humanised name the English translation file holds ("Communication state", sentence case).
 */
const ATTRIBUTE_LABELS: Record<string, Record<string, string>> = {
  de: { communicationState: 'Kommunikationsstatus', deploymentState: 'Bereitstellungsstatus' },
  en: { communicationState: 'Communication state', deploymentState: 'Deployment state' },
};

function create(
  language: WritableSignal<string>,
  columns: TableColumn[],
  requests: MeshBoardLabelRequest[] = [],
  dataSource: TableWidgetConfig['dataSource'] = { type: 'runtimeEntity', ckTypeId: 'System.Communication/Adapter' }
): TableWidgetComponent {
  TestBed.configureTestingModule({
    providers: [
      { provide: MeshBoardStateService, useValue: { timeZoneMode: signal('local') } },
      { provide: MESHBOARD_LANGUAGE, useValue: language },
      // A host resolver that reads its own language signal (as the Studio's does).
      {
        provide: MESHBOARD_LABEL_RESOLVER,
        useValue: (r: MeshBoardLabelRequest) => {
          requests.push(r);
          return r.kind === 'columnTitle' ? ATTRIBUTE_LABELS[language()][r.attribute] ?? null : null;
        }
      }
    ]
  });
  const cmp = TestBed.runInInjectionContext(() => new TableWidgetComponent());
  cmp.config = {
    id: 'w6168f1', type: 'table', title: 'Adapters', col: 1, row: 1, colSpan: 2, rowSpan: 2,
    dataSource,
    columns
  } as TableWidgetConfig;
  return cmp;
}

const headers = (cmp: TableWidgetComponent): (string | null | undefined)[] => cmp.listViewColumns().map(c => c.displayName);

/** AB#6168 F1: generated English column titles show the CK label of the current language (seed-text rule). */
describe('TableWidgetComponent - generated column titles (AB#6168)', () => {
  it('recognises the generated default titles of the dialog and of derived query columns', () => {
    expect(generatedColumnTitle('communicationState')).toBe('Communication State');
    expect(generatedQueryColumnTitle('contact_firstName')).toBe('Contact first Name');
    expect(isGeneratedColumnTitle('communicationState', 'Communication State')).toBe(true);
    expect(isGeneratedColumnTitle('contact_firstName', 'Contact first Name')).toBe(true);
    expect(isGeneratedColumnTitle('communicationState', 'Comm state')).toBe(false);
    expect(isGeneratedColumnTitle('communicationState', '')).toBe(false);
    expect(isGeneratedColumnTitle('', 'X')).toBe(false);
  });

  it('a default title shows the German label and follows a live switch back to English', () => {
    const language = signal('de');
    const requests: MeshBoardLabelRequest[] = [];
    const cmp = create(language, [{ field: 'communicationState', title: 'Communication State' }], requests);

    expect(headers(cmp)).toEqual(['Kommunikationsstatus']);
    expect(requests.find(r => r.kind === 'columnTitle')).toEqual({
      kind: 'columnTitle',
      ckTypeId: 'System.Communication/Adapter',
      attribute: 'communicationState',
      value: 'communicationState',
      defaultText: 'Communication State'
    });
    language.set('en');
    expect(headers(cmp)).toEqual(['Communication state']);
  });

  it('a title the user changed is shown as stored and never offered to the resolver', () => {
    const requests: MeshBoardLabelRequest[] = [];
    const cmp = create(signal('de'), [{ field: 'communicationState', title: 'Link status' }], requests);

    expect(headers(cmp)).toEqual(['Link status']);
    expect(requests.some(r => r.kind === 'columnTitle')).toBe(false);
  });

  it('English shows the CK label in sentence case, like the query builder (AB#6082 M8)', () => {
    const cmp = create(signal('en'), [
      { field: 'communicationState', title: 'Communication State' },
      { field: 'deploymentState', title: 'Deployment State' },
      { field: 'name', title: 'Name' }
    ]);

    // A field without a label keeps its stored default.
    expect(headers(cmp)).toEqual(['Communication state', 'Deployment state', 'Name']);
  });

  it('an author translation in titles wins over the CK label', () => {
    const cmp = create(signal('de'), [
      { field: 'communicationState', title: 'Communication State', titles: { de: 'Verbindung' } }
    ]);

    expect(headers(cmp)).toEqual(['Verbindung']);
  });

  it('without a label for the field the default title stays', () => {
    const cmp = create(signal('de'), [{ field: 'customField', title: 'Custom Field' }]);

    expect(headers(cmp)).toEqual(['Custom Field']);
  });

  it('derived columns of a persistent query show the label without a CK type', () => {
    const language = signal('de');
    const requests: MeshBoardLabelRequest[] = [];
    const cmp = create(language, [], requests, { type: 'persistentQuery', queryRtId: 'q1' });
    cmp.onQueryColumnsLoaded([
      { attributePath: 'communicationState', attributeValueType: 'ENUM' },
      { attributePath: 'rtId', attributeValueType: 'STRING' }
    ]);

    expect(headers(cmp)).toEqual(['Kommunikationsstatus', 'Rt Id']);
    expect(requests.find(r => r.kind === 'columnTitle')?.ckTypeId).toBeUndefined();
    language.set('en');
    expect(headers(cmp)).toEqual(['Communication state', 'Rt Id']);
  });
});

describe('TableWidgetComponent - generated column titles without a resolver', () => {
  it('keeps the stored titles', () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: MeshBoardStateService, useValue: { timeZoneMode: signal('local') } },
        { provide: MESHBOARD_LANGUAGE, useValue: signal('de') }
      ]
    });
    const cmp = TestBed.runInInjectionContext(() => new TableWidgetComponent());
    cmp.config = {
      id: 'w', type: 'table', title: 'T', col: 1, row: 1, colSpan: 1, rowSpan: 1,
      dataSource: { type: 'runtimeEntity', ckTypeId: 'System.Communication/Adapter' },
      columns: [{ field: 'communicationState', title: 'Communication State' }]
    } as TableWidgetConfig;

    expect(headers(cmp)).toEqual(['Communication State']);
  });
});
