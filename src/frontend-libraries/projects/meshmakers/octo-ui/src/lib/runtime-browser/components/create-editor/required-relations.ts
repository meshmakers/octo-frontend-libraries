import {
  AssociationModOptionsDto,
  RtEntityInputDto,
} from '@meshmakers/octo-services';
import {
  AssociationCandidate,
  PARENT_CHILD_RT_ROLE_ID,
  RequiredAssociationRole,
} from '../../services/required-association.service';

/** The association inputs of the create mutation. */
export type CreateAssociationInput = NonNullable<RtEntityInputDto['associations']>[number];

/** The chosen target per required relation, keyed by {@link RequiredAssociationRole.roleName}. */
export type RelationValues = Record<string, AssociationCandidate | null | undefined>;

/**
 * The required relations the create form asks for. A tree parent already sets the parent link, so with a tree parent
 * the parent-child role is left out; without one it is a relation like any other (the server requires it).
 */
export function relationsToAsk(
  roles: readonly RequiredAssociationRole[],
  hasTreeParent: boolean,
): RequiredAssociationRole[] {
  return roles.filter((role) => !(hasTreeParent && role.rtRoleId === PARENT_CHILD_RT_ROLE_ID));
}

/** One association input per relation with a chosen target (created in the same statement as the entity). */
export function relationAssociationInputs(
  roles: readonly RequiredAssociationRole[],
  values: RelationValues,
): CreateAssociationInput[] {
  const inputs: CreateAssociationInput[] = [];
  for (const role of roles) {
    const target = values[role.roleName];
    if (!target) {
      continue;
    }
    inputs.push({
      roleName: role.roleName,
      targets: [
        {
          modOption: AssociationModOptionsDto.CreateDto,
          target: { ckTypeId: target.ckTypeId, rtId: target.rtId },
        },
      ],
    });
  }
  return inputs;
}

/** The relations still without a target. */
export function missingRelations(
  roles: readonly RequiredAssociationRole[],
  values: RelationValues,
): RequiredAssociationRole[] {
  return roles.filter((role) => !values[role.roleName]);
}

/** The name of a relation for people: the navigation property split into words, e.g. `ParentFolder` gives `Parent Folder`. */
export function relationLabel(role: Pick<RequiredAssociationRole, 'navigationPropertyName'>): string {
  return role.navigationPropertyName
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .trim();
}

/** The type name of a type id without model and version, e.g. `System/Tenant` or `System-2.8.0/Tenant-1` give `Tenant`. */
export function typeNameOf(ckTypeId: string): string {
  const slash = ckTypeId.lastIndexOf('/');
  const name = slash >= 0 ? ckTypeId.substring(slash + 1) : ckTypeId;
  return name.replace(/-\d+$/, '');
}

/** Replaces every `{key}` of the template with its parameter. */
export function formatMessage(template: string, params: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    Object.prototype.hasOwnProperty.call(params, key) ? String(params[key]) : match,
  );
}
