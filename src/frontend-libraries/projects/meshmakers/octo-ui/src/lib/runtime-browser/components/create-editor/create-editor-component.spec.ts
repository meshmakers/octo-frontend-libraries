import type { Mock } from 'vitest';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormGroup } from '@angular/forms';
import { AssociationModOptionsDto, CkTypeSelectorItem } from '@meshmakers/octo-services';
import { of } from 'rxjs';
import { CreateEntitiesDtoGQL } from '../../../graphQL/createEntities';
import { AttributeCoordinatorService } from '../../services/attribute-coordinator.service';
import { AttributeDataService } from '../../services/attribute-data.service';
import { AttributeMapperService } from '../../services/attribute-mapper.service';
import {
  AssociationCandidate,
  RequiredAssociationRole,
  RequiredAssociationService,
} from '../../services/required-association.service';
import { SharedEditor } from '../shared-editor/shared-editor';
import { CreateEditorComponent, CreateInput } from './create-editor-component';

const ITEM_TYPE: CkTypeSelectorItem = {
  fullName: 'Test-1.0.0/Item-1',
  rtCkTypeId: 'Test/Item',
  isAbstract: false,
  isFinal: false,
};

const CONTAINER_ROLE: RequiredAssociationRole = {
  rtRoleId: 'Test/ItemOf',
  navigationPropertyName: 'ParentContainer',
  roleName: 'parentContainer',
  targetRtCkTypeId: 'Test/Container',
};

const PARENT_ROLE: RequiredAssociationRole = {
  rtRoleId: 'System/ParentChild',
  navigationPropertyName: 'Parent',
  roleName: 'parent',
  targetRtCkTypeId: 'Test/Container',
};

const CONTAINER_A: AssociationCandidate = { key: 'Test/Container@a1', rtId: 'a1', ckTypeId: 'Test/Container', label: 'Container A' };
const CONTAINER_B: AssociationCandidate = { key: 'Test/Container@b1', rtId: 'b1', ckTypeId: 'Test/Container', label: 'Container B' };

/** Lets the pending promises of the relation load settle. */
async function settle(): Promise<void> {
  for (let i = 0; i < 5; i++) {
    await Promise.resolve();
  }
}

describe('CreateEditorComponent: required relations', () => {
  let fixture: ComponentFixture<CreateEditorComponent>;
  let component: CreateEditorComponent;
  let requiredRolesOf: Mock;
  let candidatesOf: Mock;
  let acceptsType: Mock;
  let relatedTypesOf: Mock;
  let mutate: Mock;
  let showErrorNotification: Mock;
  const fullyLoaded = signal(true);

  /** The component's protected members, for the tests. */
  interface CreateEditorInternals {
    onCkTypeSelected(type: CkTypeSelectorItem): void;
    onRelationChosen(field: unknown, value: AssociationCandidate | null): void;
    onCreate(): Promise<void>;
    isCreateButtonEnabled(): boolean;
    showRelationError(field: unknown): boolean;
    form: { (): FormGroup | null; set(value: FormGroup): void };
  }
  const internals = () => component as unknown as CreateEditorInternals;

  function setUp(createInput: CreateInput): void {
    fixture = TestBed.createComponent(CreateEditorComponent);
    fixture.componentRef.setInput('createInput', createInput);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  /** Chooses the item type and gives it a valid form with one changed attribute. */
  async function chooseItemType(): Promise<void> {
    internals().onCkTypeSelected(ITEM_TYPE);
    internals().form.set(new FormGroup({ name: new FormControl('Item 1') }));
    await settle();
    fixture.detectChanges();
  }

  beforeEach(() => {
    requiredRolesOf = vi.fn().mockResolvedValue([CONTAINER_ROLE]);
    candidatesOf = vi.fn().mockResolvedValue({ items: [CONTAINER_A, CONTAINER_B], totalCount: 2 });
    acceptsType = vi.fn().mockResolvedValue(true);
    relatedTypesOf = vi.fn().mockResolvedValue([ITEM_TYPE]);
    mutate = vi.fn().mockReturnValue(of({ data: { runtime: { runtimeEntities: { create: [{ rtId: 'new1' }] } } } }));
    showErrorNotification = vi.fn();
    fullyLoaded.set(true);

    TestBed.configureTestingModule({
      imports: [CreateEditorComponent],
      providers: [
        { provide: RequiredAssociationService, useValue: { requiredRolesOf, candidatesOf, acceptsType, relatedTypesOf } },
        { provide: CreateEntitiesDtoGQL, useValue: { mutate } },
        { provide: AttributeDataService, useValue: { getAttributesDefinition$: vi.fn().mockReturnValue(of([])) } },
        {
          provide: AttributeMapperService,
          useValue: { mapFormValueToGraphQLAttributes$: vi.fn().mockReturnValue(of([{ attributeName: 'name', value: 'Item 1' }])) },
        },
        { provide: AttributeCoordinatorService, useValue: { reset: vi.fn(), isFullyLoaded: fullyLoaded } },
        {
          provide: SharedEditor,
          useValue: {
            showErrorNotification,
            prepareMutationOptions: vi.fn((entity: unknown) => ({ variables: { entities: [entity] } })),
          },
        },
      ],
    }).overrideComponent(CreateEditorComponent, { set: { template: '<div></div>', imports: [] } });
  });

  it('asks for every required relation of the chosen type and keeps Save disabled until it has a target', async () => {
    setUp({ parent: {} });
    await chooseItemType();

    expect(requiredRolesOf).toHaveBeenCalledWith('Test/Item');
    expect(component.relationState()).toBe('ready');
    expect(component.relationFields().map((f) => f.label)).toEqual(['Parent Container']);
    expect(component.relationFields()[0].typeName).toBe('Container');
    expect(component.missingRelationNames()).toBe('Parent Container');
    expect(internals().isCreateButtonEnabled()).toBe(false);

    internals().onRelationChosen(component.relationFields()[0], CONTAINER_B);

    expect(component.missingRelationNames()).toBe('');
    expect(internals().isCreateButtonEnabled()).toBe(true);
  });

  it('sends the chosen target as association of the same create statement', async () => {
    setUp({ parent: {} });
    await chooseItemType();
    internals().onRelationChosen(component.relationFields()[0], CONTAINER_B);

    await internals().onCreate();

    const entity = mutate.mock.calls[0][0].variables.entities[0];
    expect(entity.ckTypeId).toBe('Test/Item');
    expect(entity.associations).toEqual([
      {
        roleName: 'parentContainer',
        targets: [{ modOption: AssociationModOptionsDto.CreateDto, target: { ckTypeId: 'Test/Container', rtId: 'b1' } }],
      },
    ]);
  });

  it('never sends a create without a required relation and shows the message of the empty relation', async () => {
    setUp({ parent: {} });
    await chooseItemType();
    const field = component.relationFields()[0];
    expect(internals().showRelationError(field)).toBe(false);

    await internals().onCreate();

    expect(mutate).not.toHaveBeenCalled();
    expect(internals().showRelationError(field)).toBe(true);
  });

  it('clears a relation when the placeholder entry is chosen again', async () => {
    setUp({ parent: {} });
    await chooseItemType();
    const field = component.relationFields()[0];
    internals().onRelationChosen(field, CONTAINER_A);

    internals().onRelationChosen(field, { key: '', rtId: '', ckTypeId: '', label: 'Select Container...' });

    expect(component.missingRelationNames()).toBe('Parent Container');
    expect(internals().showRelationError(field)).toBe(true);
  });

  it('keeps Save disabled with an error when the required relations cannot be loaded', async () => {
    requiredRolesOf.mockRejectedValue(new Error('network down'));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    setUp({ parent: {} });
    await chooseItemType();

    expect(component.relationState()).toBe('error');
    expect(internals().isCreateButtonEnabled()).toBe(false);
    await internals().onCreate();
    expect(mutate).not.toHaveBeenCalled();
  });

  it('presets a relation whose target accepts the context entity', async () => {
    setUp({ parent: {}, contextEntity: { ckTypeId: 'Test/Container', rtId: 'a1', name: 'Container A' } });
    await chooseItemType();

    expect(acceptsType).toHaveBeenCalledWith('Test/Container', 'Test/Container');
    expect(component.relationValues()['parentContainer']).toEqual(CONTAINER_A);
    expect(internals().isCreateButtonEnabled()).toBe(true);
  });

  it('does not preset a relation whose target does not accept the context entity', async () => {
    acceptsType.mockResolvedValue(false);
    setUp({ parent: {}, contextEntity: { ckTypeId: 'Test/Other', rtId: 'o1', name: 'Other' } });
    await chooseItemType();

    expect(component.relationValues()['parentContainer']).toBeUndefined();
    expect(internals().isCreateButtonEnabled()).toBe(false);
  });

  it('adds the context entity to the candidates when the list was cut before it', async () => {
    candidatesOf.mockResolvedValue({ items: [CONTAINER_B], totalCount: 500 });
    setUp({ parent: {}, contextEntity: { ckTypeId: 'Test/Container', rtId: 'a1', name: 'Container A' } });
    await chooseItemType();

    expect(component.relationFields()[0].candidates.map((c) => c.key)).toEqual(['Test/Container@a1', 'Test/Container@b1']);
    expect(component.relationValues()['parentContainer']?.label).toBe('Container A');
  });

  it('leaves the parent-child role to the tree parent and sends it once', async () => {
    requiredRolesOf.mockResolvedValue([PARENT_ROLE]);
    setUp({ parent: { ckTypeId: 'Test/Container', rtId: 'p1', name: 'Tree parent' } });
    await chooseItemType();

    expect(component.relationFields()).toEqual([]);
    // Without relations Save needs a changed form, as before.
    expect(internals().isCreateButtonEnabled()).toBe(false);
    internals().form()?.get('name')?.setValue('Item 2');
    fixture.detectChanges();
    expect(internals().isCreateButtonEnabled()).toBe(true);
    await internals().onCreate();
    const entity = mutate.mock.calls[0][0].variables.entities[0];
    expect(entity.associations).toHaveLength(1);
    expect(entity.associations[0].roleName).toBe('parent');
  });

  it('asks for the parent-child role without a tree parent (the server requires it)', async () => {
    requiredRolesOf.mockResolvedValue([PARENT_ROLE]);
    setUp({ parent: {} });
    await chooseItemType();

    expect(component.relationFields().map((f) => f.role.roleName)).toEqual(['parent']);
    expect(internals().isCreateButtonEnabled()).toBe(false);
  });

  it('marks a relation whose candidates cannot be loaded and keeps Save disabled without a target', async () => {
    candidatesOf.mockRejectedValue(new Error('candidates down'));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    setUp({ parent: {} });
    await chooseItemType();

    expect(component.relationState()).toBe('ready');
    expect(component.relationFields()[0].loadFailed).toBe(true);
    expect(internals().isCreateButtonEnabled()).toBe(false);
  });

  it('offers only the types that can be related to the context entity in Create for a related entity', async () => {
    setUp({
      parent: {},
      contextEntity: { ckTypeId: 'Test/Container', rtId: 'a1', name: 'Container A' },
      excludedCkModels: ['System'],
      relatedTypesOnly: true,
    });
    await settle();

    expect(relatedTypesOf).toHaveBeenCalledWith('Test/Container', ['System']);
    expect(component.relatedTypesState()).toBe('ready');
    expect(component.relatedTypes()).toEqual([ITEM_TYPE]);
  });

  it('shows an error state when the related types cannot be loaded', async () => {
    relatedTypesOf.mockRejectedValue(new Error('down'));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    setUp({ parent: {}, contextEntity: { ckTypeId: 'Test/Container', rtId: 'a1' }, relatedTypesOnly: true });
    await settle();

    expect(component.relatedTypesState()).toBe('error');
    expect(component.relatedTypes()).toEqual([]);
  });

  it('keeps the filter box and the cut-list hint while the filter narrows the candidates', async () => {
    const many = Array.from({ length: 12 }, (_, i) => ({
      key: `Test/Container@c${i}`,
      rtId: `c${i}`,
      ckTypeId: 'Test/Container',
      label: `Container ${i}`,
    }));
    candidatesOf.mockResolvedValue({ items: many, totalCount: 30 });
    setUp({ parent: {} });
    await chooseItemType();
    const filter = (component as unknown as { onRelationFilter(field: unknown, text: string): void }).onRelationFilter.bind(component);

    expect(component.relationFields()[0].filterable).toBe(true);
    filter(component.relationFields()[0], 'Container 1');

    const field = component.relationFields()[0];
    expect(field.candidates.map((c) => c.label)).toEqual(['Container 1', 'Container 10', 'Container 11']);
    expect(field.filterable).toBe(true);
    expect(field.loadedCount).toBe(12);
    expect(field.totalCount).toBe(30);

    filter(field, '');
    expect(component.relationFields()[0].candidates).toHaveLength(12);
  });

  it('ignores the relations of a type that was replaced while they loaded', async () => {
    let resolveFirst: (roles: RequiredAssociationRole[]) => void = () => undefined;
    requiredRolesOf
      .mockImplementationOnce(() => new Promise<RequiredAssociationRole[]>((resolve) => (resolveFirst = resolve)))
      .mockResolvedValueOnce([]);
    setUp({ parent: {} });
    internals().onCkTypeSelected(ITEM_TYPE);
    internals().onCkTypeSelected({ ...ITEM_TYPE, fullName: 'Test-1.0.0/Note-1', rtCkTypeId: 'Test/Note' });
    await settle();

    resolveFirst([CONTAINER_ROLE]);
    await settle();

    expect(component.relationFields()).toEqual([]);
    expect(component.relationState()).toBe('ready');
  });

  it('never filters a newer type with the candidates of an older load of the same role', async () => {
    let resolveFirstCandidates: (value: { items: AssociationCandidate[]; totalCount: number }) => void = () => undefined;
    const OTHER: AssociationCandidate = { key: 'Test/Other@o1', rtId: 'o1', ckTypeId: 'Test/Other', label: 'Other' };
    candidatesOf
      .mockImplementationOnce(() => new Promise((resolve) => (resolveFirstCandidates = resolve)))
      .mockResolvedValueOnce({ items: [CONTAINER_B], totalCount: 1 });
    setUp({ parent: {} });
    internals().onCkTypeSelected(ITEM_TYPE);
    await settle();
    internals().onCkTypeSelected({ ...ITEM_TYPE, fullName: 'Test-1.0.0/Note-1', rtCkTypeId: 'Test/Note' });
    await settle();

    resolveFirstCandidates({ items: [OTHER], totalCount: 1 });
    await settle();
    (component as unknown as { onRelationFilter(field: unknown, text: string): void }).onRelationFilter(component.relationFields()[0], '');

    expect(component.relationFields()[0].candidates).toEqual([CONTAINER_B]);
  });
});
