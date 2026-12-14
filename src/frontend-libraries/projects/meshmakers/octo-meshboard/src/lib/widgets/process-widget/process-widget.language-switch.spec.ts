import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ExpressionEvaluatorService, ProcessDiagramConfig, SymbolLibraryService } from '@meshmakers/octo-process-diagrams';
import { MM_LANGUAGE, MM_TRANSLATE, lookupMmTable } from '@meshmakers/shared-ui';
import DE from '../../../../i18n/de.json';
import { ProcessWidgetComponent } from './process-widget.component';
import { BoundDataResult, ProcessDataError, ProcessDataService } from './services/process-data.service';
import { MeshBoardStateService } from '../../services/meshboard-state.service';
import { ProcessWidgetConfig } from './process-widget-config.model';
import { describeProcessDiagramIssues, processDiagramIssueMessage, sanitizeProcessDiagram } from './process-diagram-validation';
import { processAggregateIssue } from './process-value-aggregation';
import { mappingAggregateIssue } from './process-widget-bindings';

/** A language switch relabels the Process Widget's errors and hints without loading again. */
describe('ProcessWidgetComponent language switch', () => {
  let loadBindings: ReturnType<typeof vi.fn>;
  const language = signal('en');

  function diagram(elements: unknown[] = []): ProcessDiagramConfig {
    return {
      id: 'd1', name: 'D', version: '1.0', canvas: { width: 400, height: 200 }, elements, connections: []
    } as unknown as ProcessDiagramConfig;
  }

  function config(overrides: Partial<ProcessWidgetConfig> = {}): ProcessWidgetConfig {
    return {
      id: 'flow', type: 'process', title: 'Flow', col: 1, row: 1, colSpan: 4, rowSpan: 3,
      dataSource: { type: 'static', data: null },
      inlineConfig: diagram(),
      bindings: [{ name: 'batterie', mode: 'runtimeEntity', ckTypeId: 'Test/Battery', rtId: 'bat' }],
      propertyMappings: [],
      ...overrides
    };
  }

  async function render(widgetConfig: ProcessWidgetConfig, waitForBindings = true): Promise<ProcessWidgetComponent> {
    const fixture = TestBed.createComponent(ProcessWidgetComponent);
    fixture.componentInstance.config = widgetConfig;
    fixture.componentInstance.ngOnInit();
    if (waitForBindings) {
      await vi.waitFor(() => expect(loadBindings).toHaveBeenCalled());
    }
    await fixture.whenStable();
    await new Promise(resolve => setTimeout(resolve));
    return fixture.componentInstance;
  }

  beforeEach(() => {
    language.set('en');
    loadBindings = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        { provide: MeshBoardStateService, useValue: { getConfig: () => ({ entitySelectors: [] }) } },
        { provide: SymbolLibraryService, useValue: {} },
        { provide: MM_LANGUAGE, useValue: language.asReadonly() },
        { provide: MM_TRANSLATE, useValue: (key: string) => (language() === 'de' ? lookupMmTable(DE, key) : undefined) }
      ]
    });
    TestBed.overrideComponent(ProcessWidgetComponent, {
      set: {
        providers: [
          { provide: ProcessDataService, useValue: { loadBindings, loadRuntimeData: vi.fn().mockResolvedValue(null) } },
          ExpressionEvaluatorService
        ]
      }
    });
  });

  afterEach(() => TestBed.resetTestingModule());

  it('shows a known binding error in the new language without loading again', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const error = new ProcessDataError('entityNotFound', { rtId: 'bat' });
    loadBindings.mockResolvedValue(new Map([
      ['batterie', {
        type: 'entity', bindingName: 'batterie', error: error.message,
        errorText: { kind: 'data', code: error.code, values: error.values }, loadedAt: new Date()
      } as BoundDataResult]
    ]));

    const component = await render(config());
    expect(component.bindingErrorText()).toBe('Binding batterie: Entity not found: bat');

    language.set('de');

    expect(component.bindingErrorText()).toBe('Bindung batterie: Entität nicht gefunden: bat');
    expect(loadBindings).toHaveBeenCalledTimes(1);
  });

  it('keeps a server message as sent and translates only the frame', async () => {
    loadBindings.mockResolvedValue(new Map([
      ['batterie', { type: 'entity', bindingName: 'batterie', error: 'Query failed', loadedAt: new Date() } as BoundDataResult]
    ]));

    const component = await render(config());
    language.set('de');

    expect(component.bindingErrorText()).toBe('Bindung batterie: Query failed');
  });

  it('shows "no diagram configured" in the new language', async () => {
    const component = await render(config({ inlineConfig: undefined, processDiagramRtId: undefined }), false);
    expect(component.error()).toBe('No process diagram configured');

    language.set('de');

    expect(component.error()).toBe('Kein Prozessdiagramm konfiguriert');
  });

  it('relabels the invalid-element hint without loading again', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    loadBindings.mockResolvedValue(new Map());
    const bad = { id: 'tank-bad', type: 'tank', name: 'Tank 7', position: { x: 0, y: 0 }, size: { width: 10, height: 10 } };

    const component = await render(config({ inlineConfig: diagram([bad]) }));
    expect(component.diagramIssueText()).toBe('1 invalid diagram item skipped: Tank 7: missing config');

    language.set('de');

    expect(component.diagramIssueText()).toBe('1 ungültiges Diagrammelement übersprungen: Tank 7: Konfiguration fehlt');
    expect(loadBindings).toHaveBeenCalledTimes(1);
  });
});

describe('process widget helper texts', () => {
  const de = DE.MM.OCTO_MESHBOARD;

  it('keeps the English reason and message of an issue for the console', () => {
    const result = sanitizeProcessDiagram({
      id: 'd', name: 'D', version: '1', canvas: { width: 1, height: 1 },
      elements: [{ id: 'x', type: 'teleporter', position: { x: 0, y: 0 } }], connections: [{ id: 'c1' }]
    } as unknown as ProcessDiagramConfig);

    expect(result.issues[0].message).toBe("x: unknown type 'teleporter', missing or invalid size");
    expect(processDiagramIssueMessage(result.issues[0], de.PROCESS_DIAGRAM_VALIDATION))
      .toBe('x: unbekannter Typ „teleporter“, Größe fehlt oder ist ungültig');
    expect(processDiagramIssueMessage(result.issues[1], de.PROCESS_DIAGRAM_VALIDATION))
      .toBe('Verbindung c1: Start- oder Zielelement fehlt, Stil fehlt');
    expect(describeProcessDiagramIssues(result.issues, de.PROCESS_DIAGRAM_VALIDATION))
      .toMatch(/^2 ungültige Diagrammelemente übersprungen: /);
  });

  it('gives aggregate problems in the language of the passed table', () => {
    expect(processAggregateIssue('sum', 'string', 'persistentQuery'))
      .toBe("Aggregate 'sum' needs a number property, not 'string'");
    expect(processAggregateIssue('sum', undefined, 'runtimeEntity', de.PROCESS_VALUE_AGGREGATION))
      .toBe('Die Aggregation „sum“ benötigt eine Bindung an eine gespeicherte Abfrage; eine Laufzeit-Entitäts-Bindung lädt eine einzelne Entität');
    expect(mappingAggregateIssue(
      { propertyId: 'p', sourceType: 'column', sourcePath: 'v', aggregate: 'max' },
      { name: 'b', mode: 'persistentQuery', queryRtId: 'q' },
      new Map([['p', 'boolean']]),
      de.PROCESS_WIDGET_BINDINGS
    )).toBe('Die Aggregation „max“ benötigt eine Zahleneigenschaft, nicht „boolean“');
  });

  it('keeps the English message on a data error', () => {
    expect(new ProcessDataError('diagramNotFound', { rtId: 'd1' }).message).toBe('Process diagram not found: d1');
  });
});
