import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MM_LANGUAGE, MM_TRANSLATE, lookupMmTable } from '@meshmakers/shared-ui';
import { IContentRenderer } from 'dockview-core';
import DE from '../../../../i18n/de.json';
import { DockviewComponent } from './dockview.component';

/**
 * The "component not found" panel content is created by dockview outside Angular templates; its text follows the
 * host language while the panel is open (AB#6082, M7). The component is constructed without initializing dockview,
 * the renderer factory is called directly.
 */
describe('DockviewComponent — language', () => {
  const language = signal('en');

  beforeEach(() => {
    language.set('en');
    TestBed.configureTestingModule({
      providers: [
        { provide: MM_LANGUAGE, useValue: language.asReadonly() },
        { provide: MM_TRANSLATE, useValue: (key: string) => (language() === 'de' ? lookupMmTable(DE, key) : undefined) },
      ]
    });
  });

  function emptyRenderer(component: DockviewComponent): IContentRenderer {
    return (component as unknown as { createEmptyRenderer(): IContentRenderer }).createEmptyRenderer();
  }

  it('shows "component not found" in the active language and follows a switch while open', () => {
    const component = TestBed.runInInjectionContext(() => new DockviewComponent());
    TestBed.tick();

    const open = emptyRenderer(component);
    expect(open.element.textContent).toBe('Component not found');

    language.set('de');
    TestBed.tick();
    expect(open.element.textContent).toBe('Komponente nicht gefunden');
    expect(emptyRenderer(component).element.textContent).toBe('Komponente nicht gefunden');

    language.set('en');
    TestBed.tick();
    expect(open.element.textContent).toBe('Component not found');
  });

  it('no longer updates a disposed panel', () => {
    const component = TestBed.runInInjectionContext(() => new DockviewComponent());
    const disposed = emptyRenderer(component);
    disposed.dispose?.();

    language.set('de');
    TestBed.tick();

    expect(disposed.element.textContent).toBe('Component not found');
  });
});
