import type { Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { toCkTypeInfo } from '../core/ck-metadata';
import { parseEntityForm } from '../core/entity-form-parser';
import { resolveEntityForm } from '../core/entity-form-resolver';
import { attr, ckType, form } from '../core/testing/factories';
import { LIVE_FORM_DEFAULT_ROW, LIVE_FORM_SFTP_ROW, LIVE_SFTP_CK_TYPE } from '../core/testing/live-fixtures';
import { EntityFormCreateEntitiesDtoGQL } from '../graphQL/createEntityFormEntities';
import { EntityFormDeleteEntitiesDtoGQL } from '../graphQL/deleteEntityFormEntities';
import { EntityFormGetAttributePresenceDtoGQL } from '../graphQL/getEntityAttributePresence';
import { EntityFormGetAssociationDefinitionsDtoGQL } from '../graphQL/getEntityFormAssociationDefinitions';
import { EntityFormGetAssociationTargetsDtoGQL } from '../graphQL/getEntityFormAssociationTargets';
import { EntityFormGetListDtoGQL } from '../graphQL/getEntityFormList';
import { EntityFormGetCountDtoGQL, EntityFormGetCountDocumentDto } from '../graphQL/getEntityFormCount';
import { EntityFormGetReferenceOptionsDtoGQL } from '../graphQL/getEntityFormReferenceOptions';
import { EntityFormGetValuesDtoGQL } from '../graphQL/getEntityFormValues';
import { EntityFormUpdateEntitiesDtoGQL } from '../graphQL/updateEntityFormEntities';
import { EntityFormDataService } from './entity-form-data.service';
import { EntityFormService } from './entity-form.service';
import { ENTITY_FORM_SECRET_PLACEHOLDER_VALUES } from '../core/secret-write-availability';

const SFTP = 'System.Communication/SftpConfiguration';
const RT_ID = '6ac41210de1ac5b9fc3e7f99';

describe('EntityFormDataService', () => {
  let service: EntityFormDataService;
  const fn = () => ({ fetch: vi.fn(), mutate: vi.fn() });
  let values: ReturnType<typeof fn>;
  let presence: ReturnType<typeof fn>;
  let targets: ReturnType<typeof fn>;
  let definitions: ReturnType<typeof fn>;
  let options: ReturnType<typeof fn>;
  let create: ReturnType<typeof fn>;
  let update: ReturnType<typeof fn>;
  let del: ReturnType<typeof fn>;
  let list: ReturnType<typeof fn>;

  const sftpModel = resolveEntityForm(toCkTypeInfo(LIVE_SFTP_CK_TYPE), [parseEntityForm(LIVE_FORM_SFTP_ROW)!]);
  const sftpDefaultModel = resolveEntityForm(toCkTypeInfo(LIVE_SFTP_CK_TYPE), [parseEntityForm(LIVE_FORM_DEFAULT_ROW)!]);

  const entity = {
    rtId: RT_ID, ckTypeId: SFTP, rtWellKnownName: 'cfg', rtDisplayName: `${SFTP}@${RT_ID}`,
    rtCreationDateTime: '2026-10-05T21:09:36.997Z', rtChangedDateTime: '2026-10-05T21:09:37.026Z',
    attributes: { items: [{ attributeName: 'host', value: 'new.example.com' }, { attributeName: 'port', value: 22 }, { attributeName: 'username', value: 'u1' }, { attributeName: 'maxConcurrentConnections', value: 3 }] },
  };

  beforeEach(() => {
    values = fn();
    presence = fn();
    targets = fn();
    definitions = fn();
    options = fn();
    create = fn();
    update = fn();
    del = fn();
    list = fn();
    list.fetch.mockReturnValue(of({ data: { runtime: { runtimeEntities: { totalCount: 2, items: [] } } } }));
    values.fetch.mockReturnValue(of({ data: { runtime: { runtimeEntities: { totalCount: 1, items: [entity] } } } }));
    presence.fetch.mockImplementation(({ variables }: { variables: { fieldFilters: { attributePath: string }[] } }) =>
      of({ data: { runtime: { runtimeEntities: { totalCount: variables.fieldFilters[0].attributePath === 'password' ? 1 : 0 } } } }));
    TestBed.configureTestingModule({ providers: providers() });
    service = TestBed.inject(EntityFormDataService);
  });

  function providers(): Provider[] {
    return [
      { provide: EntityFormGetValuesDtoGQL, useValue: values },
      { provide: EntityFormGetListDtoGQL, useValue: list },
      { provide: EntityFormGetCountDtoGQL, useValue: list },
      { provide: EntityFormGetAttributePresenceDtoGQL, useValue: presence },
      { provide: EntityFormGetAssociationTargetsDtoGQL, useValue: targets },
      { provide: EntityFormGetAssociationDefinitionsDtoGQL, useValue: definitions },
      { provide: EntityFormGetReferenceOptionsDtoGQL, useValue: options },
      { provide: EntityFormCreateEntitiesDtoGQL, useValue: create },
      { provide: EntityFormUpdateEntitiesDtoGQL, useValue: update },
      { provide: EntityFormDeleteEntitiesDtoGQL, useValue: del },
      { provide: EntityFormService, useValue: { getCkRecord: vi.fn().mockResolvedValue(null) } },
    ];
  }

  function sentAttributeNames(): unknown[] {
    return values.fetch.mock.calls.map((c) => (c[0] as { variables: { attributeNames: unknown } }).variables.attributeNames);
  }

  it('reads with an attributeNames array that never contains a secret', async () => {
    await service.load(sftpModel, { rtId: RT_ID });
    await service.load(sftpDefaultModel, { rtId: RT_ID });
    for (const names of sentAttributeNames()) {
      expect(Array.isArray(names)).toBe(true);
      for (const secret of ['password', 'privateKey', 'privateKeyPassphrase']) {
        expect(names as string[]).not.toContain(secret);
      }
    }
    expect(sentAttributeNames()[0]).toEqual(expect.arrayContaining(['host', 'port', 'username', 'maxConcurrentConnections']));
  });

  it('defensively strips secrets even if readAttributeNames were tampered with', () => {
    const tampered = { ...sftpModel, readAttributeNames: [...sftpModel.readAttributeNames, 'password', 'PrivateKey'] };
    expect(EntityFormDataService.readAttributeNamesFor(tampered)).not.toContain('password');
    expect(EntityFormDataService.readAttributeNamesFor(tampered)).not.toContain('PrivateKey');
    expect(EntityFormDataService.readAttributeNamesFor({ ...sftpModel, readAttributeNames: [] })).toEqual([]);
  });

  it('maps values, never prefills secrets, and checks presence once per secret', async () => {
    const result = await service.load(sftpModel, { rtId: RT_ID });
    expect(result?.rtId).toBe(RT_ID);
    expect(result?.state.values).toEqual(expect.objectContaining({ rtWellKnownName: 'cfg', host: 'new.example.com', port: 22, maxConcurrentConnections: 3 }));
    expect(result?.state.values['password']).toBeUndefined();
    expect(result?.state.secretPresence).toEqual({ password: true, privateKey: false, privateKeyPassphrase: false });
    expect(presence.fetch).toHaveBeenCalledTimes(3);
    expect(presence.fetch).toHaveBeenCalledWith(expect.objectContaining({
      // Not null AND not empty (AB#5524): an empty string is "no secret".
      variables: { ckTypeId: SFTP, rtId: RT_ID, fieldFilters: [
        { attributePath: 'password', operator: 'IS_NOT_NULL' },
        { attributePath: 'password', operator: 'NOT_EQUALS', comparisonValue: '' },
      ] },
      fetchPolicy: 'network-only',
    }));
  });

  it('excludes the host placeholder values from the presence of legacy STRING secrets (AB#5623)', async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [...providers(), { provide: ENTITY_FORM_SECRET_PLACEHOLDER_VALUES, useValue: ['TODO_SET_PASSWORD', ''] }],
    });
    await TestBed.inject(EntityFormDataService).load(sftpModel, { rtId: RT_ID });
    expect(presence.fetch).toHaveBeenCalledWith(expect.objectContaining({
      variables: { ckTypeId: SFTP, rtId: RT_ID, fieldFilters: [
        { attributePath: 'password', operator: 'IS_NOT_NULL' },
        { attributePath: 'password', operator: 'NOT_EQUALS', comparisonValue: '' },
        { attributePath: 'password', operator: 'NOT_EQUALS', comparisonValue: 'TODO_SET_PASSWORD' },
      ] },
    }));
  });

  it('loads by well-known name via a field filter', async () => {
    await service.load(sftpModel, { wellKnownName: 'cfg' });
    expect(values.fetch).toHaveBeenCalledWith(expect.objectContaining({ variables: expect.objectContaining({
      rtId: undefined, fieldFilters: [{ attributePath: 'rtWellKnownName', operator: 'EQUALS', comparisonValue: 'cfg' }],
    }) }));
  });

  it('returns null when the entity does not exist', async () => {
    values.fetch.mockReturnValue(of({ data: { runtime: { runtimeEntities: { totalCount: 0, items: [] } } } }));
    expect(await service.load(sftpModel, { rtId: RT_ID })).toBeNull();
  });

  it('update sends exactly the change set (no unchanged attributes, no rtWellKnownName)', async () => {
    update.mutate.mockReturnValue(of({ data: { runtime: { runtimeEntities: { update: [{ rtId: RT_ID }] } } } }));
    await service.update(RT_ID, SFTP, { rtWellKnownName: 'ignored', attributes: [{ attributeName: 'host', value: 'x' }], associations: [], isEmpty: false });
    expect(update.mutate).toHaveBeenCalledWith({ variables: { entities: [{ rtId: RT_ID, item: { ckTypeId: SFTP, attributes: [{ attributeName: 'host', value: 'x' }] } }] }, fetchPolicy: 'no-cache' });
  });

  describe('SECRET value type (AB#5542)', () => {
    const MAIL = 'System.Communication/EMailReceiverConfiguration';
    const mailModel = resolveEntityForm(
      ckType(MAIL, { attributes: [attr('host'), attr('password', 'SECRET', { isOptional: false }), attr('apiKey', 'SECRET'), attr('legacyToken')] }),
      [form(MAIL)],
    );

    it('reads SECRET attributes for their state with the values and probes only fallback secrets', async () => {
      values.fetch.mockReturnValue(of({ data: { runtime: { runtimeEntities: { totalCount: 1, items: [{
        ...entity, ckTypeId: MAIL,
        attributes: { items: [
          { attributeName: 'host', value: 'imap', secretIsSet: null },
          { attributeName: 'password', value: null, secretIsSet: true },
          { attributeName: 'apiKey', value: null, secretIsSet: false },
        ] },
      }] } } } }));
      presence.fetch.mockReturnValue(of({ data: { runtime: { runtimeEntities: { totalCount: 1 } } } }));

      const result = await service.load(mailModel, { rtId: RT_ID });

      const names = sentAttributeNames()[0] as string[];
      expect(names).toEqual(expect.arrayContaining(['host', 'password', 'apiKey']));
      expect(names).not.toContain('legacyToken');
      expect(result?.state.secretStates).toEqual({
        password: { isSet: true, keyMissing: false, setAt: null },
        apiKey: { isSet: false, keyMissing: false, setAt: null },
      });
      expect(result?.state.secretPresence).toEqual({ password: true, apiKey: false, legacyToken: true });
      expect(result?.state.values['password']).toBeUndefined();
      // Only the fallback secret is probed; a SECRET never gets a NOT_EQUALS filter (refused server-side).
      expect(presence.fetch).toHaveBeenCalledTimes(1);
      expect(presence.fetch.mock.calls[0][0].variables.fieldFilters[0].attributePath).toBe('legacyToken');
    });

    it('update sends staged clears as clearSecretAttributes', async () => {
      update.mutate.mockReturnValue(of({ data: { runtime: { runtimeEntities: { update: [{ rtId: RT_ID }] } } } }));
      await service.update(RT_ID, MAIL, { attributes: [], associations: [], clearSecretAttributes: ['apiKey'], isEmpty: false });
      expect(update.mutate).toHaveBeenCalledWith({
        variables: { entities: [{ rtId: RT_ID, item: { ckTypeId: MAIL, attributes: [] }, clearSecretAttributes: ['apiKey'] }] },
        fetchPolicy: 'no-cache',
      });
    });
  });

  it('create sends rtWellKnownName and associations and returns the rtId', async () => {
    create.mutate.mockReturnValue(of({ data: { runtime: { runtimeEntities: { create: [{ rtId: 'new', ckTypeId: SFTP }] } } } }));
    const rtId = await service.create(sftpModel, SFTP, {
      rtWellKnownName: 'w', attributes: [{ attributeName: 'host', value: 'h' }],
      associations: [{ roleName: 'relatesTo', targets: [{ modOption: 'CREATE', target: { ckTypeId: SFTP, rtId: 'b' } }] }], isEmpty: false,
    });
    expect(rtId).toBe('new');
    expect(create.mutate).toHaveBeenCalledWith({ variables: { entities: [{
      ckTypeId: SFTP, rtWellKnownName: 'w', attributes: [{ attributeName: 'host', value: 'h' }],
      associations: [{ roleName: 'relatesTo', targets: [{ modOption: 'CREATE', target: { ckTypeId: SFTP, rtId: 'b' } }] }],
    }] }, fetchPolicy: 'no-cache' });
  });

  it('delete maps the strategy', async () => {
    del.mutate.mockReturnValue(of({ data: { runtime: { runtimeEntities: { delete: true } } } }));
    expect(await service.delete([{ rtId: RT_ID, ckTypeId: SFTP }], 'ERASE')).toBe(true);
    expect(del.mutate).toHaveBeenCalledWith(expect.objectContaining({ variables: { rtEntityIds: [{ rtId: RT_ID, ckTypeId: SFTP }], deleteStrategy: 'ERASE' } }));
  });

  describe('associations', () => {
    const type = ckType('T/S', { associations: [
      { rtRoleId: 'T/Owner', navigationPropertyName: 'Owner', direction: 'out', multiplicity: 'ZERO_OR_ONE', otherRtCkTypeId: 'T/P' },
      { rtRoleId: 'System/Related', navigationPropertyName: 'RelatesTo', direction: 'out', multiplicity: 'N', otherRtCkTypeId: 'System/Entity' },
    ] });
    const model = resolveEntityForm(type, [form('T/S', { fields: [
      { attributePath: 'Owner', editor: 'reference', associationRoleId: 'T/Owner' },
      { attributePath: 'Related', editor: 'reference', associationRoleId: 'System/Related' },
    ] })]);

    beforeEach(() => {
      values.fetch.mockReturnValue(of({ data: { runtime: { runtimeEntities: { items: [{ rtId: 'src', ckTypeId: 'T/S', rtWellKnownName: null, rtDisplayName: 'Src', attributes: { items: [] } }] } } } }));
      targets.fetch.mockReturnValue(of({ data: { runtime: { runtimeEntities: { items: [{ rtId: 'src', associations: { targets: { items: [
        { rtId: 'p1', ckTypeId: 'T/P', rtWellKnownName: 'alice', rtDisplayName: 'T/P@0123456789abcdef01234567' },
        { rtId: 'p2', ckTypeId: 'T/P', rtWellKnownName: 'CommunicationPool', rtDisplayName: 'T/P@0123456789abcdef01234568', attributes: { items: [{ attributeName: 'name', value: 'Default Cloud' }] } },
      ] } } }] } } } }));
      definitions.fetch.mockReturnValue(of({ data: { runtime: { runtimeEntities: { items: [{ rtId: 'src', associations: { definitions: { items: [
        { originRtId: 'src', originCkTypeId: 'T/S', targetRtId: 'x1', targetCkTypeId: 'T/X', ckAssociationRoleId: 'System/Related' },
      ] } } }] } } } }));
      options.fetch.mockReturnValue(of({ data: { runtime: { runtimeEntities: { items: [{ rtId: 'x1', ckTypeId: 'T/X', rtWellKnownName: null, rtDisplayName: 'Xavier' }] } } } }));
    });

    it('uses targets for concrete roles and definitions (+ name lookup) for System/Entity roles', async () => {
      const result = await service.load(model, { rtId: 'src' });
      expect(targets.fetch).toHaveBeenCalledTimes(1);
      expect(targets.fetch).toHaveBeenCalledWith(expect.objectContaining({ variables: expect.objectContaining({ roleId: 'T/Owner', targetCkTypeId: 'T/P', direction: 'OUTBOUND' }) }));
      expect(definitions.fetch).toHaveBeenCalledWith(expect.objectContaining({ variables: expect.objectContaining({ roleId: 'System/Related', direction: 'OUTBOUND' }) }));
      expect(options.fetch).toHaveBeenCalledWith(expect.objectContaining({ variables: expect.objectContaining({ ckTypeId: 'T/X', fieldFilters: [{ attributePath: 'rtId', operator: 'IN', comparisonValue: ['x1'] }] }) }));
      expect(result?.state.associations).toEqual({
        'assoc:T/Owner': [{ rtId: 'p1', ckTypeId: 'T/P', displayName: 'alice' }, { rtId: 'p2', ckTypeId: 'T/P', displayName: 'Default Cloud' }],
        'assoc:System/Related': [{ rtId: 'x1', ckTypeId: 'T/X', displayName: 'Xavier' }],
      });
      expect(result?.state.values['assoc:T/Owner']).toEqual(result?.state.associations['assoc:T/Owner']);
    });

    it('falls back to definitions when the targets query fails', async () => {
      targets.fetch.mockReturnValue(throwError(() => new Error('no defining collection root')));
      const result = await service.load(model, { rtId: 'src' });
      expect(definitions.fetch).toHaveBeenCalledTimes(2);
      expect(result?.state.associations['assoc:T/Owner']).toEqual([{ rtId: 'x1', ckTypeId: 'T/X', displayName: 'Xavier' }]);
    });

    describe('more than one page of references (AB#8913)', () => {
      const id = (i: number) => `x${String(i).padStart(4, '0')}`;
      const PAGE = 1000;
      /** A connection page of the targets query: targets [from, to) of 2500, cursor `c<to>`. */
      const targetsPage = (from: number, to: number, total: number) => of({ data: { runtime: { runtimeEntities: { items: [{ rtId: 'src', associations: { targets: {
        totalCount: total,
        pageInfo: { hasNextPage: to < total, endCursor: `c${to}` },
        items: Array.from({ length: to - from }, (_, k) => ({ rtId: id(from + k), ckTypeId: 'T/P', rtWellKnownName: null, rtDisplayName: `P ${from + k}` })),
      } } }] } } } });
      const definitionsPage = (from: number, to: number, total: number) => of({ data: { runtime: { runtimeEntities: { items: [{ rtId: 'src', associations: { definitions: {
        totalCount: total,
        pageInfo: { hasNextPage: to < total, endCursor: `c${to}` },
        items: Array.from({ length: to - from }, (_, k) => ({ originRtId: 'src', originCkTypeId: 'T/S', targetRtId: id(from + k), targetCkTypeId: 'T/X', ckAssociationRoleId: 'System/Related' })),
      } } }] } } } });
      const after = (mock: ReturnType<typeof fn>, call: number) => (mock.fetch.mock.calls[call][0] as { variables: { first: number; after?: string | null } }).variables;

      it('reads 2500 targets in pages of at most 1000, each once and in order', async () => {
        targets.fetch.mockImplementation(({ variables }: { variables: { after?: string | null } }) => {
          const from = variables.after ? Number(variables.after.slice(1)) : 0;
          return targetsPage(from, Math.min(from + PAGE, 2500), 2500);
        });
        const result = await service.load(model, { rtId: 'src' });

        expect(targets.fetch).toHaveBeenCalledTimes(3);
        expect([0, 1, 2].map((c) => after(targets, c).after ?? null)).toEqual([null, 'c1000', 'c2000']);
        expect([0, 1, 2].every((c) => after(targets, c).first <= 1000)).toBe(true);
        const owners = result?.state.associations['assoc:T/Owner'] ?? [];
        expect(owners.map((o) => o.rtId)).toEqual(Array.from({ length: 2500 }, (_, i) => id(i)));
      });

      it('reads definitions page by page and names 2500 ids in blocks of at most 1000 ids', async () => {
        definitions.fetch.mockImplementation(({ variables }: { variables: { roleId: string; after?: string | null } }) => {
          if (variables.roleId !== 'System/Related') {
            return definitionsPage(0, 0, 0);
          }
          const from = variables.after ? Number(variables.after.slice(1)) : 0;
          return definitionsPage(from, Math.min(from + PAGE, 2500), 2500);
        });
        options.fetch.mockImplementation(({ variables }: { variables: { fieldFilters: { comparisonValue: string[] }[] } }) =>
          of({ data: { runtime: { runtimeEntities: { items: variables.fieldFilters[0].comparisonValue.map((x) => ({ rtId: x, ckTypeId: 'T/X', rtWellKnownName: null, rtDisplayName: `Name ${x}` })) } } } }));

        const result = await service.load(model, { rtId: 'src' });

        const blocks = options.fetch.mock.calls.map((c) => (c[0] as { variables: { first: number; fieldFilters: { comparisonValue: string[] }[] } }).variables);
        expect(blocks.map((v) => v.fieldFilters[0].comparisonValue.length)).toEqual([1000, 1000, 500]);
        expect(blocks.every((v) => v.first <= 1000 && v.first === v.fieldFilters[0].comparisonValue.length)).toBe(true);
        const related = result?.state.associations['assoc:System/Related'] ?? [];
        expect(related.map((r) => r.rtId)).toEqual(Array.from({ length: 2500 }, (_, i) => id(i)));
        expect(related.every((r) => r.displayName === `Name ${r.rtId}`)).toBe(true);
      });

      it('sends exactly one name request for up to 1000 ids', async () => {
        definitions.fetch.mockImplementation(({ variables }: { variables: { roleId: string } }) =>
          variables.roleId === 'System/Related' ? definitionsPage(0, 1000, 1000) : definitionsPage(0, 0, 0));
        options.fetch.mockReturnValue(of({ data: { runtime: { runtimeEntities: { items: [] } } } }));

        await service.load(model, { rtId: 'src' });

        expect(options.fetch).toHaveBeenCalledTimes(1);
      });

      it('keeps every reference when one name block fails (rtId shown instead of the name)', async () => {
        definitions.fetch.mockImplementation(({ variables }: { variables: { roleId: string; after?: string | null } }) => {
          if (variables.roleId !== 'System/Related') {
            return definitionsPage(0, 0, 0);
          }
          const from = variables.after ? Number(variables.after.slice(1)) : 0;
          return definitionsPage(from, Math.min(from + PAGE, 1500), 1500);
        });
        let call = 0;
        options.fetch.mockImplementation(({ variables }: { variables: { fieldFilters: { comparisonValue: string[] }[] } }) =>
          call++ === 1
            ? throwError(() => new Error('refused'))
            : of({ data: { runtime: { runtimeEntities: { items: variables.fieldFilters[0].comparisonValue.map((x) => ({ rtId: x, ckTypeId: 'T/X', rtWellKnownName: null, rtDisplayName: `Name ${x}` })) } } } }));

        const result = await service.load(model, { rtId: 'src' });

        const related = result?.state.associations['assoc:System/Related'] ?? [];
        expect(related.length).toBe(1500);
        expect(related[0].displayName).toBe(`Name ${id(0)}`);
        expect(related[1499].displayName).toBe(id(1499));
      });
    });
  });

  describe('count', () => {
    it('counts the exact type with no attributes read', async () => {
      await expect(service.count(SFTP)).resolves.toBe(2);
      expect(list.fetch).toHaveBeenCalledWith(expect.objectContaining({
        variables: { ckTypeId: SFTP, fieldFilters: [{ attributePath: 'ckTypeId', operator: 'EQUALS', comparisonValue: SFTP }] },
        context: { octoSilentErrors: true },
      }));
    });

    it('includes derived types without a type filter', async () => {
      await service.count('System/Configuration', true);
      expect(list.fetch).toHaveBeenCalledWith(expect.objectContaining({
        variables: { ckTypeId: 'System/Configuration', fieldFilters: null },
      }));
    });

    it('the count document selects no items and no attributes (AB#5523)', () => {
      const source = EntityFormGetCountDocumentDto.loc?.source.body ?? '';
      expect(source).toContain('totalCount');
      expect(source).not.toContain('items');
      expect(source).not.toContain('attributes');
    });
  });
});
