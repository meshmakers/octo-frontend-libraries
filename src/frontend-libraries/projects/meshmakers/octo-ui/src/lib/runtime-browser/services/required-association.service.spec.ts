import type { Mock } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { CkTypeSelectorService } from '@meshmakers/octo-services';
import { of, throwError } from 'rxjs';
import { GetAssociationTargetCandidatesDtoGQL } from '../../graphQL/getAssociationTargetCandidates';
import { GetCkTypeAssociationRolesDtoGQL } from '../../graphQL/getCkTypeAssociationRoles';
import {
  associationRoleName,
  ASSOCIATION_CANDIDATE_LIMIT,
  RequiredAssociationService,
} from './required-association.service';

/** An association role row as the getCkTypeAssociationRoles query returns it. */
function role(
  rtRoleId: string,
  navigationPropertyName: string,
  multiplicity: string,
  rtTargetCkTypeId: string,
  rtOriginCkTypeId = 'Test/Item',
) {
  return {
    roleId: { fullName: `${rtRoleId}-1`, semanticVersionedFullName: '' },
    rtRoleId,
    navigationPropertyName,
    multiplicity,
    targetCkTypeId: { fullName: `${rtTargetCkTypeId}-1` },
    rtTargetCkTypeId,
    rtOriginCkTypeId,
  };
}

function rolesResponse(out: unknown[], inbound: unknown[] = []) {
  return {
    data: {
      constructionKit: {
        types: { items: [{ rtCkTypeId: 'Test/Item', associations: { in: { all: inbound }, out: { all: out } } }] },
      },
    },
  };
}

describe('RequiredAssociationService', () => {
  let service: RequiredAssociationService;
  let rolesFetch: Mock;
  let candidatesFetch: Mock;
  let getDerivedCkTypes: Mock;

  beforeEach(() => {
    rolesFetch = vi.fn();
    candidatesFetch = vi.fn();
    getDerivedCkTypes = vi.fn().mockReturnValue(of({ items: [], totalCount: 0 }));
    TestBed.configureTestingModule({
      providers: [
        RequiredAssociationService,
        { provide: GetCkTypeAssociationRolesDtoGQL, useValue: { fetch: rolesFetch } },
        { provide: GetAssociationTargetCandidatesDtoGQL, useValue: { fetch: candidatesFetch } },
        { provide: CkTypeSelectorService, useValue: { getDerivedCkTypes } },
      ],
    });
    service = TestBed.inject(RequiredAssociationService);
  });

  describe('requiredRolesOf', () => {
    it('returns only the outbound roles with multiplicity One, with the navigation property as role name', async () => {
      rolesFetch.mockReturnValue(
        of(
          rolesResponse([
            role('Test/ItemOf', 'Container', 'ONE', 'Test/Container'),
            role('System/Related', 'RelatesTo', 'N', 'System/Entity'),
            role('Test/OptionalOwner', 'Owner', 'ZERO_OR_ONE', 'Test/Container'),
          ]),
        ),
      );

      const roles = await service.requiredRolesOf('Test/Item');

      expect(rolesFetch).toHaveBeenCalledWith(expect.objectContaining({ variables: { ckTypeId: 'Test/Item' } }));
      expect(roles).toEqual([
        {
          rtRoleId: 'Test/ItemOf',
          navigationPropertyName: 'Container',
          roleName: 'container',
          targetRtCkTypeId: 'Test/Container',
        },
      ]);
    });

    it('lists a role inherited twice only once', async () => {
      rolesFetch.mockReturnValue(
        of(
          rolesResponse([
            role('System/ParentChild', 'Parent', 'ONE', 'Test/Container'),
            role('System/ParentChild', 'Parent', 'ONE', 'Test/Container'),
          ]),
        ),
      );

      expect(await service.requiredRolesOf('Test/Item')).toHaveLength(1);
    });

    it('throws when the role query fails, so the form cannot treat the type as having no required roles', async () => {
      rolesFetch.mockReturnValue(throwError(() => new Error('network down')));

      await expect(service.requiredRolesOf('Test/Item')).rejects.toThrow(/^network down$/);
    });

    it('throws when the type is unknown', async () => {
      rolesFetch.mockReturnValue(of({ data: { constructionKit: { types: { items: [] } } } }));

      await expect(service.requiredRolesOf('Test/Missing')).rejects.toThrow(/Test\/Missing/);
    });
  });

  describe('candidatesOf', () => {
    it('labels the candidates by the browser rule and sorts them, reading at most the limit', async () => {
      candidatesFetch.mockReturnValue(
        of({
          data: {
            runtime: {
              runtimeEntities: {
                totalCount: 3,
                items: [
                  { rtId: 'b1', ckTypeId: 'Test/Container', rtDisplayName: 'Test/Container@b1', rtWellKnownName: null, attributes: { items: [{ attributeName: 'name', value: 'Zulu' }] } },
                  { rtId: 'a1', ckTypeId: 'Test/Container', rtDisplayName: 'Alpha', rtWellKnownName: null, attributes: { items: [] } },
                  { rtId: 'c1', ckTypeId: 'Test/SpecialContainer', rtDisplayName: null, rtWellKnownName: 'Mike', attributes: null },
                ],
              },
            },
          },
        }),
      );

      const result = await service.candidatesOf('Test/Container');

      expect(candidatesFetch).toHaveBeenCalledWith(
        expect.objectContaining({ variables: { ckTypeId: 'Test/Container', first: ASSOCIATION_CANDIDATE_LIMIT } }),
      );
      expect(result.totalCount).toBe(3);
      expect(result.items.map((c) => c.label)).toEqual(['Alpha', 'Mike', 'Zulu']);
      expect(result.items[1]).toEqual({ key: 'Test/SpecialContainer@c1', rtId: 'c1', ckTypeId: 'Test/SpecialContainer', label: 'Mike' });
    });
  });

  describe('acceptsType', () => {
    it('accepts the target type itself without asking the tenant', async () => {
      expect(await service.acceptsType('Test/Container', 'Test/Container')).toBe(true);
      expect(getDerivedCkTypes).not.toHaveBeenCalled();
    });

    it('accepts a type derived from the target type and refuses any other', async () => {
      getDerivedCkTypes.mockReturnValue(
        of({ items: [{ rtCkTypeId: 'Test/Container' }, { rtCkTypeId: 'Test/SpecialContainer' }], totalCount: 2 }),
      );

      expect(await service.acceptsType('Test/Container', 'Test/SpecialContainer')).toBe(true);
      expect(await service.acceptsType('Test/Container', 'Test/Other')).toBe(false);
      expect(getDerivedCkTypes).toHaveBeenCalledWith('Test/Container', { ignoreAbstractTypes: false, includeSelf: true });
    });
  });

  describe('relatedTypesOf', () => {
    it('offers the non-abstract origins of the inbound roles and their derived types, without System models and System/Entity roles', async () => {
      rolesFetch.mockReturnValue(
        of(
          rolesResponse(
            [],
            [
              role('Test/ItemOf', 'Container', 'ONE', 'Test/Container', 'Test/Item'),
              role('System/Related', 'RelatesTo', 'N', 'System/Entity', 'System/Entity'),
              role('System/ParentChild', 'Parent', 'ONE', 'Test/Container', 'Test/BaseItem'),
            ],
          ),
        ),
      );
      getDerivedCkTypes.mockImplementation((origin: string) =>
        of(
          origin === 'Test/Item'
            ? { items: [{ rtCkTypeId: 'Test/Item', fullName: 'Test-1.0.0/Item-1', isAbstract: false, isFinal: false }], totalCount: 1 }
            : {
              items: [
                { rtCkTypeId: 'Test/Item', fullName: 'Test-1.0.0/Item-1', isAbstract: false, isFinal: false },
                { rtCkTypeId: 'Test/Note', fullName: 'Test-1.0.0/Note-1', isAbstract: false, isFinal: false },
                { rtCkTypeId: 'System.Ui/Dashboard', fullName: 'System.Ui-1.0.0/Dashboard-1', isAbstract: false, isFinal: false },
              ],
              totalCount: 3,
            },
        ),
      );

      const types = await service.relatedTypesOf('Test/Container', ['System']);

      expect(types.map((t) => t.rtCkTypeId)).toEqual(['Test/Item', 'Test/Note']);
      expect(getDerivedCkTypes).not.toHaveBeenCalledWith('System/Entity', expect.anything());
    });

    it('throws when the role query fails', async () => {
      rolesFetch.mockReturnValue(throwError(() => new Error('boom')));

      await expect(service.relatedTypesOf('Test/Container', [])).rejects.toThrow(/^boom$/);
    });
  });

  it('turns a navigation property into the role name of the generic create input', () => {
    expect(associationRoleName('Parent')).toBe('parent');
    expect(associationRoleName('ParentFolder')).toBe('parentFolder');
    expect(associationRoleName('')).toBe('');
  });
});
