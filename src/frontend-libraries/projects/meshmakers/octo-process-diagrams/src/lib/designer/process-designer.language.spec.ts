/**
 * Designer texts that are rendered outside the template (AB#6082, M7): the image placeholder of an image inside a
 * group (the group SVG is built as a string) and the dockview panel titles (dockview stores the title of a panel).
 *
 * The designer is large; the methods under test only need the texts, the layout service and a few signals, so the
 * specs call them on a prototype instance with exactly that state instead of rendering the whole editor.
 */
import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { MM_LANGUAGE, MM_TRANSLATE, lookupMmTable } from '@meshmakers/shared-ui';
import DE from '../../../i18n/de.json';
import { DEFAULT_DESIGNER_MESSAGES, DESIGNER_I18N_AREA, ProcessDesignerComponent } from './process-designer.component';
import { DesignerLayoutService } from './services/designer-layout.service';
import { injectProcessDiagramTexts } from '../texts/process-diagram-texts';
import { PrimitiveBase } from '../primitives/models/primitive.models';

const imageWithoutSource = {
  id: 'img-1', type: 'image', name: 'img-1', position: { x: 10, y: 20 }, config: { width: 40, height: 30 }
} as unknown as PrimitiveBase;

interface PanelStub {
  id: string;
  title: string;
  setTitle(title: string): void;
}

function panel(id: string, title: string): PanelStub {
  const stub: PanelStub = { id, title, setTitle: (value: string) => { stub.title = value; } };
  return stub;
}

describe('ProcessDesignerComponent — texts outside the template follow the host language', () => {
  const language = signal('en');

  beforeEach(() => {
    language.set('en');
    TestBed.configureTestingModule({
      providers: [
        DesignerLayoutService,
        { provide: MM_LANGUAGE, useValue: language.asReadonly() },
        { provide: MM_TRANSLATE, useValue: (key: string) => (language() === 'de' ? lookupMmTable(DE, key) : undefined) },
      ]
    });
  });

  function designer(): Record<string, unknown> {
    const instance = Object.create(ProcessDesignerComponent.prototype) as Record<string, unknown>;
    instance['texts'] = TestBed.runInInjectionContext(() => injectProcessDiagramTexts(DESIGNER_I18N_AREA, DEFAULT_DESIGNER_MESSAGES));
    instance['layoutService'] = TestBed.inject(DesignerLayoutService);
    instance['editorMode'] = 'diagram';
    return instance;
  }

  it('labels the placeholder of an image without source inside a group in the active language', () => {
    const instance = designer();
    const render = () => (instance['renderPrimitiveForGroup'] as (p: PrimitiveBase, x: number, y: number) => string)
      .call(instance, imageWithoutSource, 0, 0);

    expect(render()).toContain('>Image</text>');

    language.set('de');
    expect(render()).toContain('>Bild</text>');
    expect(render()).not.toContain('>Image</text>');

    language.set('en');
    expect(render()).toContain('>Image</text>');
  });

  it('re-applies titles of known panels in the active language and leaves unknown panels untouched', () => {
    const instance = designer();
    instance['firstSelectedPrimitiveAnimations'] = signal([{}, {}, {}]);
    instance['availableTransformProperties'] = signal([]);
    const properties = panel('properties', 'stale');
    const animations = panel('animations', 'stale');
    const custom = panel('host-custom-panel', 'My Host Panel');
    instance['dockviewApi'] = { panels: [properties, animations, custom] };
    const apply = () => (instance['applyDockviewPanelTitles'] as () => void).call(instance);

    apply();
    expect(properties.title).toBe('Properties');
    expect(animations.title).toBe('Animations (3)');
    expect(custom.title).toBe('My Host Panel');

    language.set('de');
    apply();
    expect(properties.title).toBe('Eigenschaften');
    expect(animations.title).toBe('Animationen (3)');
    expect(custom.title).toBe('My Host Panel');

    language.set('en');
    apply();
    expect(properties.title).toBe('Properties');
    expect(custom.title).toBe('My Host Panel');
  });

  it('knows the titles of the designer panels only', () => {
    const layout = TestBed.inject(DesignerLayoutService);
    for (const id of ['elements', 'primitives', 'symbols', 'properties', 'transform', 'animations', 'simulation', 'settings', 'styles']) {
      expect(layout.hasPanelTitle(id), id).toBe(true);
    }
    expect(layout.hasPanelTitle('host-custom-panel')).toBe(false);
    expect(layout.hasPanelTitle('toString')).toBe(false);
  });
});
