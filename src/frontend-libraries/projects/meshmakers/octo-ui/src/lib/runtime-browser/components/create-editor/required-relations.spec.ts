import { AssociationModOptionsDto } from '@meshmakers/octo-services';
import { RequiredAssociationRole } from '../../services/required-association.service';
import {
  formatMessage,
  missingRelations,
  relationAssociationInputs,
  relationLabel,
  relationsToAsk,
  typeNameOf,
} from './required-relations';

const OWNER: RequiredAssociationRole = {
  rtRoleId: 'Test/OwnedBy',
  navigationPropertyName: 'Owner',
  roleName: 'owner',
  targetRtCkTypeId: 'Test/Owner',
};
const PARENT: RequiredAssociationRole = {
  rtRoleId: 'System/ParentChild',
  navigationPropertyName: 'Parent',
  roleName: 'parent',
  targetRtCkTypeId: 'Test/Container',
};

describe('required relations of the create form', () => {
  it('leaves the parent-child role out only when a tree parent sets it', () => {
    expect(relationsToAsk([OWNER, PARENT], true)).toEqual([OWNER]);
    expect(relationsToAsk([OWNER, PARENT], false)).toEqual([OWNER, PARENT]);
  });

  it('builds one create association per relation with a target', () => {
    const inputs = relationAssociationInputs([OWNER, PARENT], {
      owner: { key: 'Test/Owner@o1', rtId: 'o1', ckTypeId: 'Test/Owner', label: 'O' },
      parent: null,
    });

    expect(inputs).toEqual([
      {
        roleName: 'owner',
        targets: [{ modOption: AssociationModOptionsDto.CreateDto, target: { ckTypeId: 'Test/Owner', rtId: 'o1' } }],
      },
    ]);
  });

  it('lists the relations without a target', () => {
    expect(missingRelations([OWNER, PARENT], { owner: undefined, parent: null })).toEqual([OWNER, PARENT]);
    expect(
      missingRelations([OWNER], { owner: { key: 'k', rtId: 'o1', ckTypeId: 'Test/Owner', label: 'O' } }),
    ).toEqual([]);
  });

  it('names a relation in words and a type without model and version', () => {
    expect(relationLabel({ navigationPropertyName: 'ParentFolder' })).toBe('Parent Folder');
    expect(relationLabel({ navigationPropertyName: 'Owner' })).toBe('Owner');
    expect(relationLabel({ navigationPropertyName: 'IOPort' })).toBe('IO Port');
    expect(typeNameOf('System/Tenant')).toBe('Tenant');
    expect(typeNameOf('System-2.8.0/Tenant-1')).toBe('Tenant');
    expect(typeNameOf('Tenant')).toBe('Tenant');
  });

  it('fills the placeholders of a message and keeps unknown ones', () => {
    expect(formatMessage('Select the {relation}. {other}', { relation: 'Owner' })).toBe('Select the Owner. {other}');
    expect(formatMessage('{count} of {total}', { count: 200, total: 512 })).toBe('200 of 512');
  });
});
