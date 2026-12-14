import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MM_LANGUAGE, MM_TRANSLATE, lookupMmTable } from '@meshmakers/shared-ui';
import DE from '../../../i18n/de.json';
import { WindowRef } from '@progress/kendo-angular-dialog';
import { TreeItemDataTyped } from '@meshmakers/shared-services';
import { fileIcon } from '@progress/kendo-svg-icons';
import { RtEntityDto } from '@meshmakers/octo-services';
import { EntitySelectorDialogComponent } from './entity-selector-dialog.component';
import {
  BUILT_IN_SPATIAL_PERSPECTIVE,
  RuntimeBrowserDataSource,
} from '../runtime-browser/data-sources/runtime-browser-data-source.service';

describe('EntitySelectorDialogComponent', () => {
  let component: EntitySelectorDialogComponent;

  const dataSourceStub = {
    getPerspectives: () => Promise.resolve([]),
    getActivePerspectiveKey: () => 'Spatial',
    setActivePerspective: () => undefined,
  };

  beforeEach(() => {
    // Constructed through the injector rather than as a fixture: the assertions are about
    // onNodeSelected alone, and rendering would pull in the Kendo tree and the real data
    // source for nothing.
    TestBed.configureTestingModule({
      providers: [
        { provide: WindowRef, useValue: {} },
        { provide: RuntimeBrowserDataSource, useValue: dataSourceStub },
      ],
    });

    component = TestBed.runInInjectionContext(() => new EntitySelectorDialogComponent());
  });

  // The picker hands its result to the caller (a data mapping, for instance). Reading
  // rtDisplayName off the DTO would return the backend's "<ckTypeId>@<rtId>" fallback for
  // entities with no computed name - the very id the tree already resolved away (AB#5285).
  it('returns the resolved node label, not the raw display name', () => {
    const entity = {
      rtId: 'node-1',
      ckTypeId: 'Basic/TreeNode',
      rtDisplayName: 'Basic/TreeNode@node-1',
    } as unknown as RtEntityDto;

    component.onNodeSelected(
      new TreeItemDataTyped<RtEntityDto>('node-1', 'Endfertigung', '', entity, fileIcon, false),
    );

    expect(component.selectedEntity?.name).toBe('Endfertigung');
    expect(component.selectedEntity?.rtId).toBe('node-1');
  });

  it('clears the selection for a node that is not an entity', () => {
    component.onNodeSelected(
      new TreeItemDataTyped<{ isAssociationGroup: boolean }>(
        'group-1',
        'Sensors (3)',
        '',
        { isAssociationGroup: true },
        fileIcon,
        true,
      ),
    );

    expect(component.selectedEntity).toBeNull();
  });
});

describe('EntitySelectorDialogComponent texts', () => {
  // The picker tree has its own data source (component provider), so the runtime browser's binding
  // does not reach it: the dialog writes the tree texts itself and follows a language switch.
  function setUp(language: ReturnType<typeof signal<string>>) {
    const dataSource = {
      ckModelsRootText: 'CK Models',
      loadMoreText: 'Load more...',
      loadingText: 'Loading...',
      loadErrorText: 'Error loading data',
      getPerspectives: () => Promise.resolve([BUILT_IN_SPATIAL_PERSPECTIVE]),
      getActivePerspectiveKey: () => BUILT_IN_SPATIAL_PERSPECTIVE.key,
      setActivePerspective: () => undefined,
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: WindowRef, useValue: {} },
        { provide: RuntimeBrowserDataSource, useValue: dataSource },
        { provide: MM_LANGUAGE, useValue: language.asReadonly() },
        { provide: MM_TRANSLATE, useValue: (key: string) => (language() === 'de' ? lookupMmTable(DE, key) : undefined) },
      ],
    });
    const component = TestBed.runInInjectionContext(() => new EntitySelectorDialogComponent());
    return { component, dataSource };
  }

  const de = (member: string) => lookupMmTable(DE, `MM.OCTO_UI.RUNTIME_BROWSER.${member}`);

  it('shows the models root and the built-in perspective in the host language', async () => {
    const { component, dataSource } = setUp(signal('de'));
    await component.ngOnInit();

    expect(dataSource.ckModelsRootText).toBe(de('ckModelsRoot'));
    expect(dataSource.ckModelsRootText).not.toBe('CK Models');
    const shown = (component as unknown as { displayPerspectives: () => { displayName: string }[] }).displayPerspectives();
    expect(shown[0].displayName).toBe(de('spatialPerspective'));
  });

  it('relabels the tree after a language switch and keeps English without a translation', async () => {
    const language = signal('en');
    const { component, dataSource } = setUp(language);
    await component.ngOnInit();
    TestBed.tick();
    expect(dataSource.ckModelsRootText).toBe('CK Models');

    language.set('de');
    TestBed.tick();
    expect(dataSource.ckModelsRootText).toBe(de('ckModelsRoot'));

    language.set('en');
    TestBed.tick();
    expect(dataSource.ckModelsRootText).toBe('CK Models');
  });
});
