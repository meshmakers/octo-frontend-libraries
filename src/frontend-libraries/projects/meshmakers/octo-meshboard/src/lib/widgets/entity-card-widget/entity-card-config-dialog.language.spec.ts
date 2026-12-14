import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { WindowRef } from '@progress/kendo-angular-dialog';
import { CkTypeSelectorService } from '@meshmakers/octo-services';
import { MM_LANGUAGE, MM_TRANSLATE, lookupMmTable } from '@meshmakers/shared-ui';
import DE from '../../../../i18n/de.json';
import { EntityCardConfigDialogComponent } from './entity-card-config-dialog.component';
import { MeshBoardStateService } from '../../services/meshboard-state.service';
import { GetEntitiesByCkTypeDtoGQL } from '../../graphQL/getEntitiesByCkType';

/**
 * The binding hints of the entity card are whole sentences with the example variable names filled
 * in, so a language can place them where its grammar needs them (AB#6082).
 */
describe('EntityCardConfigDialogComponent — language', () => {
  const language = signal('en');

  function create(): EntityCardConfigDialogComponent {
    TestBed.configureTestingModule({
      imports: [EntityCardConfigDialogComponent],
      providers: [
        { provide: MM_LANGUAGE, useValue: language.asReadonly() },
        { provide: MM_TRANSLATE, useValue: (key: string) => (language() === 'de' ? lookupMmTable(DE, key) : undefined) },
        { provide: GetEntitiesByCkTypeDtoGQL, useValue: {} },
        { provide: CkTypeSelectorService, useValue: {} },
        { provide: MeshBoardStateService, useValue: { getEntitySelectors: () => [] } },
        { provide: WindowRef, useValue: { close: vi.fn() } }
      ]
    });
    TestBed.overrideComponent(EntityCardConfigDialogComponent, { set: { template: '', imports: [] } });
    return TestBed.createComponent(EntityCardConfigDialogComponent).componentInstance;
  }

  beforeEach(() => language.set('en'));

  it('fills the example variables into whole hint sentences in English and German', () => {
    const component = create();

    expect(component.hints()).toEqual({
      bindingMode: 'Choose a fixed entity, follow a board-level entity selector, or bind the type and rtId to MeshBoard variables (e.g. $mp_rtCkTypeId / $mp_rtId).',
      ckTypeVariable: 'CK type id, or a variable like $mp_rtCkTypeId.',
      rtIdVariable: 'Runtime id, or a variable like $mp_rtId.'
    });

    language.set('de');
    expect(component.hints()).toEqual({
      bindingMode: 'Wählen Sie eine feste Entität, folgen Sie einer Entitätsauswahl des Boards oder binden Sie Typ und rtId an MeshBoard-Variablen (z. B. $mp_rtCkTypeId / $mp_rtId).',
      ckTypeVariable: 'CK-Typ-ID oder eine Variable wie $mp_rtCkTypeId.',
      rtIdVariable: 'Runtime-ID oder eine Variable wie $mp_rtId.'
    });
  });

  it('leaves no placeholder unfilled in either language', () => {
    const component = create();
    for (const lang of ['en', 'de']) {
      language.set(lang);
      for (const hint of Object.values(component.hints())) {
        expect(hint, `${lang}: ${hint}`).not.toMatch(/\{\w+\}/);
      }
    }
  });

  it('passes entity search texts in the current language to the search input and its dialog', () => {
    const component = create();
    language.set('de');
    expect(component.entitySelectTexts.dialog()).toMatchObject({ searchPlaceholder: 'Suchen...', cancelButton: 'Abbrechen' });
    expect(component.entitySelectTexts.input().advancedSearchLabel).toBe('Erweiterte Suche...');
  });
});
