import {
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  ChangeDetectionStrategy
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, FormGroup, ReactiveFormsModule } from '@angular/forms';
import {
  AssociationModOptionsDto,
  RtEntityInputDto,
} from '@meshmakers/octo-services';
import { KENDO_BUTTONS } from '@progress/kendo-angular-buttons';
import { KENDO_DATEINPUTS } from '@progress/kendo-angular-dateinputs';
import { KENDO_DROPDOWNLIST } from '@progress/kendo-angular-dropdowns';
import { KENDO_INPUTS } from '@progress/kendo-angular-inputs';
import { KENDO_LABEL } from '@progress/kendo-angular-label';
import { CardModule } from '@progress/kendo-angular-layout';
import { CkTypeSelectorItem } from '@meshmakers/octo-services';
import { firstValueFrom, of, startWith, switchMap } from 'rxjs';
import { CreateEntitiesDtoGQL } from '../../../graphQL/createEntities';
import { CkTypeSelectorInputComponent } from '../../../ck-type-selector-input/ck-type-selector-input.component';
import { Attribute } from '../../models/attribute';
import {
  injectRuntimeBrowserMessages,
  RuntimeBrowserMessages,
} from '../../runtime-browser.model';
import { AttributeCoordinatorService } from '../../services/attribute-coordinator.service';
import { AttributeDataService } from '../../services/attribute-data.service';
import { AttributeMapperService } from '../../services/attribute-mapper.service';
import {
  AssociationCandidate,
  RequiredAssociationRole,
  RequiredAssociationService,
} from '../../services/required-association.service';
import { AttributesGroupComponent } from '../attributes-group/attributes-group.component';
import { SharedEditor } from '../shared-editor/shared-editor';
import {
  formatMessage,
  missingRelations,
  relationAssociationInputs,
  relationLabel,
  relationsToAsk,
  RelationValues,
  typeNameOf,
} from './required-relations';

/** A required relation of the chosen type as the form shows it. */
export interface RelationField {
  role: RequiredAssociationRole;
  /** Name of the relation for people, e.g. `Parent Folder`. */
  label: string;
  /** Name of the target type, e.g. `Folder`. */
  typeName: string;
  /** The candidates the dropdown shows now (the loaded ones, narrowed by the filter text). */
  candidates: AssociationCandidate[];
  /** How many candidates were loaded (before any filter). */
  loadedCount: number;
  /** The dropdown offers a filter box: decided once from the loaded list, so filtering never removes it. */
  filterable: boolean;
  /** How many entities of the target type exist (more than `loadedCount` when the list was cut). */
  totalCount: number;
  /** The candidates could not be loaded. */
  loadFailed: boolean;
}

/** A relation dropdown offers a filter box above this many loaded candidates. */
export const RELATION_FILTER_THRESHOLD = 10;

/** State of the required relations of the chosen type. */
export type RelationLoadState = 'idle' | 'loading' | 'ready' | 'error';

@Component({
  selector: 'mm-create-editor-component',
  imports: [
    ReactiveFormsModule,
    CardModule,
    KENDO_INPUTS,
    KENDO_LABEL,
    KENDO_BUTTONS,
    KENDO_DATEINPUTS,
    KENDO_DROPDOWNLIST,
    CkTypeSelectorInputComponent,
    AttributesGroupComponent,
  ],
  template: `
    <div class="entity-editor-container">
      <kendo-card class="basic-info-card">
        <kendo-card-header>
          <h3 class="title">
            {{ resolvedMessages().createEntity }}
          </h3>
        </kendo-card-header>
        <kendo-card-body>
          <div class="info-item">
            <label>{{ targetLocationLabel() }}</label>
            <kendo-textbox
              [disabled]="true"
              [value]="targetLocationText()"
            ></kendo-textbox>
          </div>

          <div class="info-item">
            <label>{{ resolvedMessages().entityType }}</label>
            @if (createInput().relatedTypesOnly) {
              @if (relatedTypesState() === 'error') {
                <p class="relation-error">{{ resolvedMessages().relatedTypesLoadFailed }}</p>
              } @else if (relatedTypesState() === 'ready' && relatedTypes().length === 0) {
                <p class="relation-message">{{ resolvedMessages().noRelatedTypes }}</p>
              } @else {
                <kendo-dropdownlist
                  class="related-type-select"
                  [data]="relatedTypes()"
                  textField="rtCkTypeId"
                  valueField="rtCkTypeId"
                  [loading]="relatedTypesState() === 'loading'"
                  [defaultItem]="relatedTypePlaceholder()"
                  (valueChange)="onRelatedTypeChosen($event)"
                ></kendo-dropdownlist>
              }
            } @else {
              <mm-ck-type-selector-input
                [placeholder]="resolvedMessages().selectType"
                [allowAbstract]="false"
                [derivedFromRtCkTypeId]="createInput()!.derivedFromRtCkTypeId"
                [excludedCkModels]="createInput()!.excludedCkModels ?? []"
                [dialogTitle]="resolvedMessages().selectType"
                [messages]="resolvedMessages().ckTypeSelectorInput"
                (ckTypeSelected)="onCkTypeSelected($event)"
                (ckTypeCleared)="onCkTypeCleared()"
              >
              </mm-ck-type-selector-input>
            }
          </div>

          @if (relationState() === 'loading') {
            <p class="relation-message required-relations-loading">{{ resolvedMessages().requiredRelationsLoading }}</p>
          } @else if (relationState() === 'error') {
            <p class="relation-error required-relations-error">{{ resolvedMessages().requiredRelationsLoadFailed }}</p>
          } @else if (relationState() === 'ready' && relationFields().length > 0) {
            <div class="required-relations">
              <h4 class="required-relations-title">{{ resolvedMessages().requiredRelations }}</h4>
              @for (field of relationFields(); track field.role.roleName) {
                <div class="relation-field" [attr.data-relation]="field.role.roleName">
                  <label [for]="'relation-' + field.role.roleName">{{ field.label }} *</label>
                  <kendo-dropdownlist
                    [id]="'relation-' + field.role.roleName"
                    [data]="field.candidates"
                    textField="label"
                    valueField="key"
                    [value]="relationValues()[field.role.roleName] ?? null"
                    [defaultItem]="relationPlaceholder(field)"
                    [filterable]="field.filterable"
                    (filterChange)="onRelationFilter(field, $event)"
                    (valueChange)="onRelationChosen(field, $event)"
                    (blur)="markRelationTouched(field)"
                  ></kendo-dropdownlist>
                  @if (field.loadFailed) {
                    <p class="relation-error">{{ resolvedMessages().relationCandidatesLoadFailed }}</p>
                  } @else if (field.totalCount === 0) {
                    <p class="relation-message">{{ format(resolvedMessages().noRelationCandidates, { type: field.typeName }) }}</p>
                  } @else if (field.totalCount > field.loadedCount) {
                    <p class="relation-message">
                      {{ format(resolvedMessages().relationCandidatesTruncated, { count: field.loadedCount, total: field.totalCount }) }}
                    </p>
                  }
                  @if (showRelationError(field)) {
                    <p class="relation-error">{{ format(resolvedMessages().requiredRelationMissing, { relation: field.label }) }}</p>
                  }
                </div>
              }
            </div>
          }
        </kendo-card-body>
      </kendo-card>

      <div class="attributes-form-container">
        @if (selectedRtCkTypeId() && form()) {
          <mm-attributes-group
            [ckId]="selectedRtCkTypeId()!"
            [parentFormGroup]="form()!"
            [isRecord]="false"
            [messages]="resolvedMessages()"
          />
        } @else {
          <p class="select-type-prompt">
            {{ resolvedMessages().selectTypePrompt }}
          </p>
        }
      </div>

      @if (missingRelationNames()) {
        <p class="missing-relations">{{ format(resolvedMessages().missingRequiredRelations, { relations: missingRelationNames() }) }}</p>
      }

      <div class="entity-editor-actions">
        <button
          kendoButton
          (click)="onCreate()"
          [disabled]="!isCreateButtonEnabled()"
        >
          {{ resolvedMessages().save }}
        </button>
        <button
          kendoButton
          [disabled]="!isCancelButtonEnabled()"
          (click)="cancelRequested.emit()"
        >
          {{ resolvedMessages().cancel }}
        </button>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['../shared-editor/shared-editor.scss'],
})
/**
 * Editor for creating a new runtime entity: type selection, attribute form via mm-attributes-group, the required
 * relations of the type, and the createEntities mutation with the tree parent and the relations as associations of
 * the same statement. The server refuses an entity without its required outbound associations (multiplicity One), so
 * Save is enabled only when every required relation has a target, the relations of the type were loaded, the form is
 * valid, the coordinator is ready, and the form changed (or the type has required relations).
 */
export class CreateEditorComponent {
  // Inputs
  createInput = input.required<CreateInput>();
  messages = input<Partial<RuntimeBrowserMessages>>({});
  private readonly resolveMessages = injectRuntimeBrowserMessages();
  protected readonly resolvedMessages = computed<Required<RuntimeBrowserMessages>>(
    () => this.resolveMessages(this.messages()) as Required<RuntimeBrowserMessages>,
  );
  // Outputs
  createOutput = output<CreateOutput>();
  cancelRequested = output<void>();
  // State
  protected isCreating = signal(false);
  protected isCanceling = signal(false);
  protected form = signal<FormGroup | null>(null);
  protected selectedCkTypeId = signal<string | null>(null);
  protected selectedRtCkTypeId = signal<string | null>(null);
  /** State of the required relations of the chosen type; Save needs 'ready'. */
  readonly relationState = signal<RelationLoadState>('idle');
  /** The required relations of the chosen type. */
  readonly relationFields = signal<RelationField[]>([]);
  /** The chosen target per relation, keyed by role name. */
  readonly relationValues = signal<RelationValues>({});
  /** Relations the user left (or tried to save) without a target: their message shows. */
  private readonly touchedRelations = signal<ReadonlySet<string>>(new Set<string>());
  /** All candidates per relation; the dropdown data is filtered from it. */
  private readonly allCandidates = new Map<string, AssociationCandidate[]>();
  /** Increases with every type change: an older relation load must not overwrite a newer one. */
  private relationLoadToken = 0;
  /** Types that can be related to the context entity (Create for a related entity). */
  readonly relatedTypes = signal<CkTypeSelectorItem[]>([]);
  readonly relatedTypesState = signal<RelationLoadState>('idle');
  /** Snapshot of form value when coordinator is ready; used for dirty check. */
  private initialValue = signal<string | null>(null);
  // Dependencies
  private readonly createEntitiesGQL = inject(CreateEntitiesDtoGQL);
  private readonly formBuilder = inject(FormBuilder);
  private readonly dataService = inject(AttributeDataService);
  private readonly mapperService = inject(AttributeMapperService);
  private readonly coordinatorService = inject(AttributeCoordinatorService);
  private readonly sharedEditor = inject(SharedEditor);
  private readonly requiredAssociationService = inject(RequiredAssociationService);

  /** Label of the target location field. */
  protected readonly targetLocationLabel = computed(() =>
    this.createInput()?.contextEntity
      ? this.resolvedMessages().relatedTo
      : this.resolvedMessages().targetLocation,
  );

  /** Text of the target location field: the context entity, the tree parent or root level. */
  protected readonly targetLocationText = computed(() => {
    const input = this.createInput();
    return (
      input?.contextEntity?.name ||
      input?.parent?.name ||
      this.resolvedMessages().rootLevel
    );
  });

  /** Placeholder entry of the related type list. */
  protected readonly relatedTypePlaceholder = computed(() => ({
    rtCkTypeId: this.resolvedMessages().selectType,
  }));

  /** The names of the relations still without a target, or '' when none is missing (or none is known yet). */
  readonly missingRelationNames = computed(() => {
    if (this.relationState() !== 'ready') {
      return '';
    }
    const fields = this.relationFields();
    const missing = missingRelations(
      fields.map((f) => f.role),
      this.relationValues(),
    );
    return missing
      .map((role) => fields.find((f) => f.role.roleName === role.roleName)?.label ?? role.navigationPropertyName)
      .join(', ');
  });

  isCreateButtonEnabled = computed(() => {
    const status = this.formStatusSignal();
    const isLoaded = this.coordinatorService.isFullyLoaded();
    const relationsReady = this.relationState() === 'ready' && this.missingRelationNames() === '';
    const isDirty = this.formIsDifferentFromInitial() || (relationsReady && this.relationFields().length > 0);

    return (
      !this.isCreating() &&
      !this.isCanceling() &&
      status === 'VALID' &&
      isLoaded &&
      relationsReady &&
      isDirty
    );
  });

  isCancelButtonEnabled = computed(() => {
    return !this.isCreating() && !this.isCanceling();
  });

  formIsDifferentFromInitial = computed(() => {
    const current = this.formValueSignal();
    const initial = this.initialValue();

    if (!current || initial == null) return false;

    return JSON.stringify(current) !== initial;
  });

  formStatusSignal = toSignal(
    toObservable(this.form).pipe(
      switchMap((f) => {
        if (!f) return of('INVALID');
        return f.statusChanges.pipe(startWith(f.status));
      }),
    ),
  );

  formValueSignal = toSignal(
    toObservable(this.form).pipe(
      switchMap((f) => {
        if (!f) return of(null);
        return f.valueChanges.pipe(startWith(f.getRawValue()));
      }),
    ),
  );

  constructor() {
    this.coordinatorService.reset();
    effect(() => {
      if (this.coordinatorService.isFullyLoaded()) {
        const currentForm = this.form();
        if (currentForm) {
          const val = currentForm.getRawValue();
          this.initialValue.set(JSON.stringify(val));
        }
      }
    });
    // Create for a related entity: offer the types that can be related to it.
    effect(() => {
      const input = this.createInput();
      if (input?.relatedTypesOnly && input.contextEntity?.ckTypeId) {
        void this.loadRelatedTypes(input.contextEntity.ckTypeId, input.excludedCkModels ?? []);
      }
    });
  }

  protected format(template: string, params: Record<string, string | number>): string {
    return formatMessage(template, params);
  }

  protected relationPlaceholder(field: RelationField): AssociationCandidate {
    return {
      key: '',
      rtId: '',
      ckTypeId: '',
      label: formatMessage(this.resolvedMessages().requiredRelationPlaceholder, { type: field.typeName }),
    };
  }

  protected showRelationError(field: RelationField): boolean {
    return this.touchedRelations().has(field.role.roleName) && !this.relationValues()[field.role.roleName];
  }

  protected markRelationTouched(field: RelationField): void {
    const touched = new Set(this.touchedRelations());
    touched.add(field.role.roleName);
    this.touchedRelations.set(touched);
  }

  protected onRelationChosen(field: RelationField, value: AssociationCandidate | null): void {
    // The placeholder entry has no rtId: it clears the relation.
    const chosen = value?.rtId ? value : null;
    this.relationValues.set({ ...this.relationValues(), [field.role.roleName]: chosen });
    this.markRelationTouched(field);
  }

  protected onRelationFilter(field: RelationField, filter: string): void {
    const all = this.allCandidates.get(field.role.roleName) ?? [];
    const term = (filter ?? '').trim().toLowerCase();
    const candidates = term ? all.filter((c) => c.label.toLowerCase().includes(term)) : all;
    this.relationFields.set(
      this.relationFields().map((f) => (f.role.roleName === field.role.roleName ? { ...f, candidates } : f)),
    );
  }

  /**
   * Validates preconditions, maps form to attributes, builds create payload, runs mutation, emits result.
   */
  protected async onCreate(): Promise<void> {
    const currentForm = this.form();
    const ckTypeId = this.selectedCkTypeId();
    const rtCkTypeId = this.selectedRtCkTypeId();

    if (this.isCreating() || !currentForm?.valid || !ckTypeId || !rtCkTypeId) {
      return;
    }
    if (this.relationState() !== 'ready' || this.missingRelationNames() !== '') {
      // Never send a create the server must refuse: show the message of every empty relation.
      this.touchedRelations.set(new Set(this.relationFields().map((f) => f.role.roleName)));
      return;
    }

    this.isCreating.set(true);

    try {
      const attributesMetadata = await this.fetchAttributesMetadata(rtCkTypeId);
      const mappedAttributes = await firstValueFrom(
        this.mapFormToAttributes$(
          currentForm.getRawValue(),
          attributesMetadata,
        ),
      );

      if (!this.hasValidMappedAttributes(mappedAttributes)) {
        this.sharedEditor.showErrorNotification(
          this.resolvedMessages().failedToCreateEntity,
        );
        return;
      }

      const entityInput = this.buildCreatePayload(mappedAttributes);
      const options = this.sharedEditor.prepareMutationOptions(entityInput);
      const result = await firstValueFrom(
        this.createEntitiesGQL.mutate(options),
      );

      const createdRtId =
        result.data?.runtime?.runtimeEntities?.create?.[0]?.rtId;
      if (createdRtId != null) {
        this.createOutput.emit({
          success: true,
          data: {
            createdRtEntityId: createdRtId,
            createdCkTypeId: entityInput.ckTypeId,
          },
        });
      } else {
        this.sharedEditor.showErrorNotification(
          this.resolvedMessages().failedToCreateEntity,
        );
      }
    } catch (error) {
      console.error('Error saving entity:', error);
      this.sharedEditor.showErrorNotification(
        this.resolvedMessages().failedToCreateEntity,
      );
    } finally {
      this.isCreating.set(false);
    }
  }

  /** Fetches attribute definitions for the given runtime CK type (single emission). */
  private fetchAttributesMetadata(rtCkTypeId: string): Promise<Attribute[]> {
    return firstValueFrom(
      this.dataService.getAttributesDefinition$(rtCkTypeId, false),
    );
  }

  /** Maps form raw value to GraphQL attributes (Observable for composition/retry). */
  private mapFormToAttributes$(
    formValue: unknown,
    attributesMetadata: Attribute[],
  ) {
    return this.mapperService.mapFormValueToGraphQLAttributes$(
      formValue,
      attributesMetadata,
    );
  }

  /** Ensures we have at least one mapped attribute (validation). */
  private hasValidMappedAttributes(
    mapped: { attributeName: string; value: unknown }[] | null | undefined,
  ): boolean {
    return Array.isArray(mapped) && mapped.length > 0;
  }

  /** True when the create has a tree parent (a selected Basic tree entry): it sets the parent link itself. */
  private hasTreeParent(): boolean {
    const parent = this.createInput()?.parent;
    return !!(parent?.ckTypeId && parent?.rtId);
  }

  /**
   * Builds the create mutation payload: ckTypeId, attributes, the optional tree parent association and one
   * association per required relation. The parent role defaults to "parent" (Basic/TreeNode convention) and can be
   * overridden via CreateInput.parentRoleName for CK Types that expose the parent link under a different role name.
   */
  private buildCreatePayload(
    attributes: { attributeName: string; value: unknown }[],
  ): RtEntityInputDto {
    const ckTypeId = this.selectedCkTypeId() ?? this.selectedRtCkTypeId();
    const entity: RtEntityInputDto = {
      ckTypeId: ckTypeId!,
      attributes,
    };

    const input = this.createInput();
    const parent = input?.parent;
    const associations: NonNullable<RtEntityInputDto['associations']> = [];
    if (parent?.ckTypeId && parent?.rtId) {
      associations.push({
        roleName: input?.parentRoleName ?? 'parent',
        targets: [
          {
            modOption: AssociationModOptionsDto.CreateDto,
            target: { ckTypeId: parent.ckTypeId, rtId: parent.rtId },
          },
        ],
      });
    }
    associations.push(
      ...relationAssociationInputs(
        this.relationFields().map((f) => f.role),
        this.relationValues(),
      ),
    );
    if (associations.length > 0) {
      entity.associations = associations;
    }

    return entity;
  }

  /**
   * Handles type selection from the CkTypeSelectorInput.
   * CkTypeSelectorItem has fullName and rtCkTypeId.
   * - selectedRtCkTypeId = fullName → used as [ckId] for attributes-group (getCkAttributesDetailed expects type id).
   * - selectedCkTypeId = rtCkTypeId → used in create mutation payload as entity.ckTypeId.
   */
  protected onCkTypeSelected(selectedType: CkTypeSelectorItem) {
    const rtCkTypeId = selectedType.fullName;
    const ckTypeId = selectedType.rtCkTypeId;

    if (ckTypeId && rtCkTypeId) {
      this.form.set(this.formBuilder.group({}));
      this.selectedRtCkTypeId.set(rtCkTypeId);
      this.selectedCkTypeId.set(ckTypeId);
      void this.loadRelations(ckTypeId);
    } else {
      this.onCkTypeCleared();
    }
  }

  protected onCkTypeCleared() {
    this.form.set(null);
    this.selectedRtCkTypeId.set(null);
    this.selectedCkTypeId.set(null);
    this.resetRelations('idle');
  }

  /** A type of the related type list was chosen (the placeholder entry clears the type). */
  protected onRelatedTypeChosen(type: CkTypeSelectorItem | null): void {
    if (type?.fullName && type.rtCkTypeId) {
      this.onCkTypeSelected(type);
    } else {
      this.onCkTypeCleared();
    }
  }

  private resetRelations(state: RelationLoadState): void {
    this.relationLoadToken++;
    this.relationState.set(state);
    this.relationFields.set([]);
    this.relationValues.set({});
    this.touchedRelations.set(new Set<string>());
    this.allCandidates.clear();
  }

  /**
   * Loads the required relations of the chosen type, their candidates and the preset from the context entity (or the
   * tree parent). A failing role query leaves the state 'error', so Save stays disabled.
   */
  async loadRelations(rtCkTypeId: string): Promise<void> {
    this.resetRelations('loading');
    const token = this.relationLoadToken;
    const input = this.createInput();
    const presetEntity = input?.contextEntity?.rtId
      ? input.contextEntity
      : input?.parent?.rtId && input.parent.ckTypeId
        ? input.parent
        : null;
    try {
      const roles = relationsToAsk(
        await this.requiredAssociationService.requiredRolesOf(rtCkTypeId),
        this.hasTreeParent(),
      );
      const fields: RelationField[] = [];
      const values: RelationValues = {};
      const loaded = new Map<string, AssociationCandidate[]>();
      for (const role of roles) {
        let candidates: AssociationCandidate[] = [];
        let totalCount = 0;
        let loadFailed = false;
        try {
          const result = await this.requiredAssociationService.candidatesOf(role.targetRtCkTypeId);
          candidates = result.items;
          totalCount = result.totalCount;
        } catch (error) {
          console.error('Could not load the candidates of relation', role.rtRoleId, error);
          loadFailed = true;
        }
        if (presetEntity?.rtId && presetEntity.ckTypeId) {
          try {
            if (await this.requiredAssociationService.acceptsType(role.targetRtCkTypeId, presetEntity.ckTypeId)) {
              const key = `${presetEntity.ckTypeId}@${presetEntity.rtId}`;
              const preset =
                candidates.find((c) => c.key === key) ?? {
                  key,
                  rtId: presetEntity.rtId,
                  ckTypeId: presetEntity.ckTypeId,
                  label: presetEntity.name || key,
                };
              if (!candidates.some((c) => c.key === key)) {
                candidates = [preset, ...candidates];
                totalCount = Math.max(totalCount, candidates.length);
              }
              values[role.roleName] = preset;
            }
          } catch (error) {
            console.warn('Could not check whether the context entity fits relation', role.rtRoleId, error);
          }
        }
        loaded.set(role.roleName, candidates);
        fields.push({
          role,
          label: relationLabel(role),
          typeName: typeNameOf(role.targetRtCkTypeId),
          candidates,
          loadedCount: candidates.length,
          filterable: candidates.length > RELATION_FILTER_THRESHOLD,
          totalCount,
          loadFailed,
        });
      }
      if (token !== this.relationLoadToken) {
        // A newer type was chosen meanwhile: its state must not get this load's candidates.
        return;
      }
      loaded.forEach((candidates, roleName) => this.allCandidates.set(roleName, candidates));
      this.relationFields.set(fields);
      this.relationValues.set(values);
      this.relationState.set('ready');
    } catch (error) {
      if (token !== this.relationLoadToken) {
        return;
      }
      console.error('Could not load the required relations of', rtCkTypeId, error);
      this.relationState.set('error');
    }
  }

  private async loadRelatedTypes(contextRtCkTypeId: string, excludedCkModels: readonly string[]): Promise<void> {
    this.relatedTypesState.set('loading');
    try {
      this.relatedTypes.set(
        await this.requiredAssociationService.relatedTypesOf(contextRtCkTypeId, excludedCkModels),
      );
      this.relatedTypesState.set('ready');
    } catch (error) {
      console.error('Could not load the types related to', contextRtCkTypeId, error);
      this.relatedTypes.set([]);
      this.relatedTypesState.set('error');
    }
  }
}

export interface CreateInput {
  /**
   * Parent context: object is always present; ckTypeId, rtId and name are optional (undefined for root-level creation, e.g. when creating under a CK Type or when parentNode is null).
   * A parent with ckTypeId and rtId is the tree parent: the create links the new entity to it with the parent role.
   */
  parent: {
    ckTypeId?: string;
    rtId?: string;
    name?: string;
  };
  /**
   * Base CK type ID used to filter the type selector to only show derived types.
   * The Runtime Browser passes 'Basic/TreeNode' under a selected Basic tree entry and 'System/Entity' otherwise.
   */
  derivedFromRtCkTypeId?: string;
  /**
   * CK models the type selector leaves out, each with every model below it. The Runtime Browser passes ['System']
   * at root level. A UI filter only: the server decides whether a user may create an entity of a type.
   */
  excludedCkModels?: readonly string[];
  /**
   * Optional override for the parent association role name. Defaults to "parent" (Basic/TreeNode convention).
   * Set this when creating an entity whose CK Type defines the parent link under a different role name.
   */
  parentRoleName?: string;
  /**
   * An existing entity the new one is created in relation to (no tree parent): every required relation whose target
   * type accepts this entity's type is preset to it. ckTypeId in RtCkTypeId format.
   */
  contextEntity?: {
    ckTypeId: string;
    rtId: string;
    name?: string;
  };
  /**
   * With `contextEntity`: the type list offers only the types that can be related to the context entity (the origins
   * of its type's inbound associations and their derived types, without `excludedCkModels`) instead of the type
   * selector.
   */
  relatedTypesOnly?: boolean;
}

export interface CreateOutput {
  success: boolean;
  data?: {
    /**
     * The RT ID of the newly created entity. This is returned after a successful creation operation and can be used for further operations or navigation. It is optional because the creation might fail, in which case this value would be undefined.
     */
    createdRtEntityId: string;
    /** The CK type of the new entity in RtCkTypeId format (e.g. `System/Tenant`), as sent in the create mutation. */
    createdCkTypeId?: string;
  };
}
