import { selectorSettingsKey } from './entity-selector-settings';
import { EntitySelectorConfig } from '../models/meshboard.models';

describe('selectorSettingsKey', () => {
  const SITE: EntitySelectorConfig = {
    id: 'site',
    label: 'Site',
    ckTypeId: 'Test/Site',
    attributeMappings: [{ attributePath: 'name', variableName: 'siteName' }],
    showInToolbar: true,
    childScope: { roleId: 'System/ParentChild', direction: 'in', targetCkTypeId: 'Test/Device' }
  };

  it('ignores the pick', () => {
    expect(selectorSettingsKey({ ...SITE, selectedRtId: 'site-1', selectedDisplayName: 'Site 1' })).toBe(selectorSettingsKey(SITE));
  });

  it('ignores key order and undefined fields, also nested', () => {
    const rebuilt: EntitySelectorConfig = {
      childScope: { targetCkTypeId: 'Test/Device', direction: 'in', roleId: 'System/ParentChild' },
      showInToolbar: true,
      attributeMappings: [{ variableName: 'siteName', attributePath: 'name' }],
      ckTypeId: 'Test/Site',
      label: 'Site',
      id: 'site',
      defaultRtId: undefined,
      filters: undefined
    };
    expect(selectorSettingsKey(rebuilt)).toBe(selectorSettingsKey(SITE));
  });

  it('tells a changed setting apart', () => {
    expect(selectorSettingsKey({ ...SITE, label: 'Plant' })).not.toBe(selectorSettingsKey(SITE));
    expect(selectorSettingsKey({ ...SITE, childScope: { ...SITE.childScope, targetCkTypeId: 'Test/Meter' } }))
      .not.toBe(selectorSettingsKey(SITE));
  });
});
