import { Injectable, inject } from '@angular/core';
import {
  CkTypeSelectorItem,
  CkTypeSelectorService,
  MultiplicitiesDto,
} from '@meshmakers/octo-services';
import { firstValueFrom } from 'rxjs';
import { withoutExcludedCkModels } from '../../ck-type-selector-input/excluded-ck-models';
import { GetAssociationTargetCandidatesDtoGQL } from '../../graphQL/getAssociationTargetCandidates';
import { GetCkTypeAssociationRolesDtoGQL } from '../../graphQL/getCkTypeAssociationRoles';
import { entityDisplayName } from '../models/entity-display-name';

/** Role of the hierarchical parent link; the create form sets it from the tree parent, not as a relation field. */
export const PARENT_CHILD_RT_ROLE_ID = 'System/ParentChild';

/** Universal base type: a role whose origin is `System/Entity` (e.g. `System/Related`) relates every type. */
const ANY_ENTITY_RT_CK_TYPE_ID = 'System/Entity';

/** How many candidate targets the create form loads for one relation. */
export const ASSOCIATION_CANDIDATE_LIMIT = 200;

/**
 * An outbound association the server requires when an entity of the type is created: multiplicity One on the
 * outbound role (the create is refused without it).
 */
export interface RequiredAssociationRole {
  /** Role id in RtCkId format, e.g. `System/ParentChild`. */
  rtRoleId: string;
  /** Navigation property name of the outbound side as the CK model declares it, e.g. `Parent`. */
  navigationPropertyName: string;
  /** Role name the generic create mutation takes: the navigation property name in lowerCamelCase, e.g. `parent`. */
  roleName: string;
  /** Target type in RtCkTypeId format; entities of derived types are valid targets too. */
  targetRtCkTypeId: string;
}

/** An entity the create form offers as target of a required relation. */
export interface AssociationCandidate {
  /** `ckTypeId@rtId`: the value of the picker. */
  key: string;
  rtId: string;
  ckTypeId: string;
  /** Text shown in the picker (the runtime browser label rule). */
  label: string;
}

/** The candidates of one relation. */
export interface AssociationCandidates {
  items: AssociationCandidate[];
  /** How many entities of the target type exist; more than `items.length` when the list was cut at the limit. */
  totalCount: number;
}

/**
 * Reads what the create form needs to set the required associations of a new entity: the roles the server requires,
 * the entities that can be their target, and the types that can be created in relation to an existing entity.
 * Every read throws when its query fails: the caller must not let a user save without knowing the required roles.
 */
@Injectable({
  providedIn: 'root',
})
export class RequiredAssociationService {
  private readonly rolesGQL = inject(GetCkTypeAssociationRolesDtoGQL);
  private readonly candidatesGQL = inject(GetAssociationTargetCandidatesDtoGQL);
  private readonly ckTypeSelectorService = inject(CkTypeSelectorService);

  /**
   * The outbound associations of the type with multiplicity One, one entry per role and navigation property.
   *
   * @param rtCkTypeId the type in RtCkTypeId format (the id the create mutation sends)
   */
  async requiredRolesOf(rtCkTypeId: string): Promise<RequiredAssociationRole[]> {
    const result = await firstValueFrom(
      this.rolesGQL.fetch({ variables: { ckTypeId: rtCkTypeId }, fetchPolicy: 'network-only' }),
    );
    const type = result.data?.constructionKit?.types?.items?.[0];
    if (!type) {
      // i18n-raw-ok: developer-facing exception (logged, never shown as UI text)
      throw new Error(`The CK type ${rtCkTypeId} was not found.`);
    }
    const roles: RequiredAssociationRole[] = [];
    const seen = new Set<string>();
    for (const role of type.associations?.out?.all ?? []) {
      if (!role || role.multiplicity !== MultiplicitiesDto.OneDto) {
        continue;
      }
      const rtRoleId = String(role.rtRoleId ?? '');
      const navigationPropertyName = role.navigationPropertyName ?? '';
      const targetRtCkTypeId = String(role.rtTargetCkTypeId ?? '');
      const key = `${rtRoleId}|${navigationPropertyName}`;
      if (!rtRoleId || !navigationPropertyName || !targetRtCkTypeId || seen.has(key)) {
        continue;
      }
      seen.add(key);
      roles.push({
        rtRoleId,
        navigationPropertyName,
        roleName: associationRoleName(navigationPropertyName),
        targetRtCkTypeId,
      });
    }
    return roles;
  }

  /**
   * The entities that can be the target of a relation to `targetRtCkTypeId` (derived types included), sorted by
   * label, at most {@link ASSOCIATION_CANDIDATE_LIMIT}.
   */
  async candidatesOf(targetRtCkTypeId: string): Promise<AssociationCandidates> {
    const result = await firstValueFrom(
      this.candidatesGQL.fetch({
        variables: { ckTypeId: targetRtCkTypeId, first: ASSOCIATION_CANDIDATE_LIMIT },
        fetchPolicy: 'network-only',
      }),
    );
    const connection = result.data?.runtime?.runtimeEntities;
    const items = (connection?.items ?? [])
      .filter((item): item is NonNullable<typeof item> => item != null && !!item.rtId && !!item.ckTypeId)
      .map((item) => {
        const rtId = String(item.rtId);
        const ckTypeId = String(item.ckTypeId);
        return {
          key: `${ckTypeId}@${rtId}`,
          rtId,
          ckTypeId,
          label: entityDisplayName({ ...item, rtId, ckTypeId }),
        };
      })
      .sort((a, b) => a.label.localeCompare(b.label));
    return { items, totalCount: connection?.totalCount ?? items.length };
  }

  /**
   * True when an entity of `entityRtCkTypeId` can be the target of a relation to `targetRtCkTypeId`: the same type
   * or a type derived from it.
   */
  async acceptsType(targetRtCkTypeId: string, entityRtCkTypeId: string): Promise<boolean> {
    if (targetRtCkTypeId === entityRtCkTypeId) {
      return true;
    }
    const derived = await firstValueFrom(
      this.ckTypeSelectorService.getDerivedCkTypes(targetRtCkTypeId, { ignoreAbstractTypes: false, includeSelf: true }),
    );
    return derived.items.some((item) => item.rtCkTypeId === entityRtCkTypeId);
  }

  /**
   * The non-abstract types whose entities can be related to an entity of `rtCkTypeId`: the origins of the type's
   * inbound associations and the types derived from them, without the types of the excluded CK models and without
   * the universal roles whose origin is `System/Entity`. Sorted by type id.
   */
  async relatedTypesOf(rtCkTypeId: string, excludedCkModels: readonly string[]): Promise<CkTypeSelectorItem[]> {
    const result = await firstValueFrom(
      this.rolesGQL.fetch({ variables: { ckTypeId: rtCkTypeId }, fetchPolicy: 'network-only' }),
    );
    const type = result.data?.constructionKit?.types?.items?.[0];
    if (!type) {
      // i18n-raw-ok: developer-facing exception (logged, never shown as UI text)
      throw new Error(`The CK type ${rtCkTypeId} was not found.`);
    }
    const origins = new Set<string>();
    for (const role of type.associations?.in?.all ?? []) {
      const origin = role?.rtOriginCkTypeId != null ? String(role.rtOriginCkTypeId) : '';
      if (origin && origin !== ANY_ENTITY_RT_CK_TYPE_ID) {
        origins.add(origin);
      }
    }
    const byId = new Map<string, CkTypeSelectorItem>();
    for (const origin of origins) {
      const derived = await firstValueFrom(
        this.ckTypeSelectorService.getDerivedCkTypes(origin, { ignoreAbstractTypes: true, includeSelf: true }),
      );
      for (const item of withoutExcludedCkModels(derived.items, excludedCkModels)) {
        if (!item.isAbstract && !byId.has(item.rtCkTypeId)) {
          byId.set(item.rtCkTypeId, item);
        }
      }
    }
    return [...byId.values()].sort((a, b) => a.rtCkTypeId.localeCompare(b.rtCkTypeId));
  }
}

/** `Parent` gives `parent`: the generic create input takes the navigation property name in lowerCamelCase. */
export function associationRoleName(name: string): string {
  return name ? name.charAt(0).toLowerCase() + name.slice(1) : name;
}
