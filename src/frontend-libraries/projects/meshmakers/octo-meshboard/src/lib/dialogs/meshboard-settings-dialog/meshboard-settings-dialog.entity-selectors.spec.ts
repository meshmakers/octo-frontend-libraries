import { TestBed } from '@angular/core/testing';
import { WindowRef } from '@progress/kendo-angular-dialog';
import { MeshBoardSettingsDialogComponent, MeshBoardSettingsResult } from './meshboard-settings-dialog.component';
import type { EntitySelectorConfig } from '../../models/meshboard.models';

/** Deleting the last entity selector must be saved as "no selectors", not as "keep the old ones". */
describe('MeshBoardSettingsDialogComponent - entity selector list on save', () => {
  let close: ReturnType<typeof vi.fn>;
  const selector: EntitySelectorConfig = { id: 'site', label: 'Site', ckTypeId: 'System/Entity', attributeMappings: [] };
  const settings = { name: 'Board', description: '', columns: 6, rowHeight: 200, gap: 16 };

  function openDialog(entitySelectors: EntitySelectorConfig[] | undefined): MeshBoardSettingsDialogComponent {
    const cmp = TestBed.createComponent(MeshBoardSettingsDialogComponent).componentInstance;
    cmp.setInitialValues({ ...settings, entitySelectors });
    return cmp;
  }

  function savedResult(cmp: MeshBoardSettingsDialogComponent): MeshBoardSettingsResult {
    cmp.save();
    expect(close).toHaveBeenCalledTimes(1);
    return close.mock.calls[0][0] as MeshBoardSettingsResult;
  }

  beforeEach(() => {
    close = vi.fn();
    TestBed.configureTestingModule({
      imports: [MeshBoardSettingsDialogComponent],
      providers: [{ provide: WindowRef, useValue: { close } }]
    });
  });

  it('saves an empty list after the last selector was deleted', () => {
    const cmp = openDialog([selector]);
    cmp.entitySelectors = [];

    expect(savedResult(cmp).entitySelectors).toEqual([]);
  });

  it('saves the remaining selectors unchanged', () => {
    const cmp = openDialog([selector]);

    expect(savedResult(cmp).entitySelectors).toEqual([selector]);
  });

  it('edits the attribute mappings on a copy, never the selectors it was opened with', () => {
    const given: EntitySelectorConfig = { ...selector, attributeMappings: [{ attributePath: 'name', variableName: 'siteName' }] };
    const cmp = openDialog([given]);

    cmp.entitySelectors[0].attributeMappings[0].variableName = 'siteTitle';

    expect(given.attributeMappings).toEqual([{ attributePath: 'name', variableName: 'siteName' }]);
  });
});
