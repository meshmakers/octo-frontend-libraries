import { DataPermissionDto, DataPolicyDto } from '../shared/dataPermissionDto';
import {inject, Injectable} from '@angular/core';
import {firstValueFrom, Observable} from 'rxjs';
import {HttpClient, HttpContext, HttpErrorResponse, HttpParams, HttpHeaders, HttpResponse } from '@angular/common/http';
import {CONFIGURATION_SERVICE} from './configuration.service';
import {DiagnosticsModel} from '../shared/diagnosticsModel';
import {UserDto} from '../shared/userDto';
import {UserDirectoryEntryDto} from '../shared/userDirectoryEntryDto';
import {RoleDto} from '../shared/roleDto';
import {MM_CALLER_HANDLED_STATUSES, PagedResultDto} from '@meshmakers/shared-services';
import {ClientDto} from '../shared/clientDto';
import {ClientMirrorBackfillResponseDto, ClientMirrorDto, ClientMirrorProvisionResponseDto} from '../shared/clientMirrorDto';
import {CleanOverlayEntriesResultDto} from '../shared/clientOverlayDto';
import {IdentityProviderDto, IdentityProvidersResult, IdentityProviderType} from '../shared/identityProviderDto';
import {EmailDomainGroupRuleDto, EmailDomainGroupRulesResult} from '../shared/emailDomainGroupRuleDto';
import {CreateEmailIdentifierBindingDto, EmailIdentifierBindingDto} from '../shared/emailIdentifierBindingDto';
import {GeneratedPasswordDto} from '../shared/generatedPasswordDto';
import {MergeUsersRequestDto} from '../shared/mergeUsersRequestDto';
import {ResetUserPasswordRequestDto} from '../shared/resetUserPasswordRequestDto';
import {CreateGroupDto, GroupDto, UpdateGroupDto} from '../shared/groupDto';
import {
  CreateExternalTenantUserMappingDto,
  ExternalTenantUserMappingDto,
  SourceUserLookupRequestDto,
  SourceUserLookupResultDto
} from '../shared/externalTenantUserMappingDto';
import {
  CrossTenantGrantError,
  CrossTenantGrantProblemCodes,
  CrossTenantGrantRoute,
  isHttpErrorLike,
  problemCodeOf,
  toCrossTenantGrantError
} from '../shared/crossTenantGrantError';
import {
  CROSS_TENANT_GRANT_PERMISSIONS_TYPED_STATUSES,
  CrossTenantGrantPermissionsDto,
  CrossTenantGrantPermissionsResult,
  toCrossTenantGrantPermissionsError
} from '../shared/crossTenantGrantPermissionsDto';
import {ProvisioningSourceUserDto} from '../shared/provisioningSourceUserDto';
import {CreateExternalTenantUserGroupMappingDto, ProvisioningGroupDto} from '../shared/provisioningGroupDto';
import {TENANT_ID_PROVIDER, TenantIdProvider} from './tenant-provider';
import {Apollo, gql} from 'apollo-angular';
import type {DocumentNode} from 'graphql';
import {
  IdentityUserCreateUserDocumentDto,
  IdentityUserCreateUserMutationDto,
  IdentityUserCreateUserMutationVariablesDto
} from '../graphQL/identityUserCreateUser';
import {
  IdentityUserResetPasswordDocumentDto,
  IdentityUserResetPasswordMutationDto,
  IdentityUserResetPasswordMutationVariablesDto
} from '../graphQL/identityUserResetPassword';
import {OCTO_SILENT_ERRORS} from '../shared/octo-error-link';
import {
  IdentityUserSetRolesDocumentDto,
  IdentityUserSetRolesMutationDto,
  IdentityUserSetRolesMutationVariablesDto
} from '../graphQL/identityUserSetRoles';
import {
  IdentityUserAddRoleDocumentDto,
  IdentityUserAddRoleMutationDto,
  IdentityUserAddRoleMutationVariablesDto
} from '../graphQL/identityUserAddRole';
import {
  IdentityUserRemoveRoleDocumentDto,
  IdentityUserRemoveRoleMutationDto,
  IdentityUserRemoveRoleMutationVariablesDto
} from '../graphQL/identityUserRemoveRole';
import {
  IdentityUserMergeDocumentDto,
  IdentityUserMergeMutationDto,
  IdentityUserMergeMutationVariablesDto
} from '../graphQL/identityUserMerge';
import {
  IdentityMethodError,
  identityMethodErrorOf,
  IdentityMethodMessages,
  IdentityMethodNames,
  isGraphQlSchemaMismatch,
  isMethodHandlerNotAvailable,
  methodFailureOf,
  METHOD_TARGET_NOT_FOUND_CODE,
  ROLE_NOT_FOUND_CODE,
  userNotFoundMessage
} from '../shared/identity-method-error';
import {CkMethodFallback} from '../shared/ck-method-fallback';
import {
  FieldFilterOperatorsDto,
  SystemIdentityClientUpdateClientMethodInputDto,
  SystemIdentityDataPolicyEnforcementModeDto,
  SystemIdentityDataPolicyScopeDto,
  SystemIdentityGroupMemberKindDto,
  SystemIdentityIdentityProviderCreateIdentityProviderMethodInputDto
} from '../graphQL/globalTypes';
import {
  IdentityRoleNamesByIdsDocumentDto,
  IdentityRoleNamesByIdsQueryDto,
  IdentityRoleNamesByIdsQueryVariablesDto
} from '../graphQL/identityRoleNamesByIds';
import {
  IdentityGroupCreateGroupDocumentDto,
  IdentityGroupCreateGroupMutationDto,
  IdentityGroupCreateGroupMutationVariablesDto
} from '../graphQL/identityGroupCreateGroup';
import {
  IdentityGroupUpdateGroupDocumentDto,
  IdentityGroupUpdateGroupMutationDto,
  IdentityGroupUpdateGroupMutationVariablesDto
} from '../graphQL/identityGroupUpdateGroup';
import {
  IdentityGroupDeleteGroupDocumentDto,
  IdentityGroupDeleteGroupMutationDto,
  IdentityGroupDeleteGroupMutationVariablesDto
} from '../graphQL/identityGroupDeleteGroup';
import {
  IdentityGroupSetRolesDocumentDto,
  IdentityGroupSetRolesMutationDto,
  IdentityGroupSetRolesMutationVariablesDto
} from '../graphQL/identityGroupSetRoles';
import {
  IdentityGroupAddMemberDocumentDto,
  IdentityGroupAddMemberMutationDto,
  IdentityGroupAddMemberMutationVariablesDto
} from '../graphQL/identityGroupAddMember';
import {
  IdentityGroupRemoveMemberDocumentDto,
  IdentityGroupRemoveMemberMutationDto,
  IdentityGroupRemoveMemberMutationVariablesDto
} from '../graphQL/identityGroupRemoveMember';
import {
  IdentityGroupAddChildGroupDocumentDto,
  IdentityGroupAddChildGroupMutationDto,
  IdentityGroupAddChildGroupMutationVariablesDto
} from '../graphQL/identityGroupAddChildGroup';
import {
  IdentityGroupRemoveChildGroupDocumentDto,
  IdentityGroupRemoveChildGroupMutationDto,
  IdentityGroupRemoveChildGroupMutationVariablesDto
} from '../graphQL/identityGroupRemoveChildGroup';

import {
  IdentityMappingProvisionAdminDocumentDto,
  IdentityMappingProvisionAdminMutationDto,
  IdentityMappingProvisionAdminMutationVariablesDto
} from '../graphQL/identityMappingProvisionAdmin';
import {
  IdentityMappingProvisionAdminWithGroupsDocumentDto,
  IdentityMappingProvisionAdminWithGroupsMutationDto,
  IdentityMappingProvisionAdminWithGroupsMutationVariablesDto
} from '../graphQL/identityMappingProvisionAdminWithGroups';
import {
  IdentityMappingProvisionCurrentUserDocumentDto,
  IdentityMappingProvisionCurrentUserMutationDto,
  IdentityMappingProvisionCurrentUserMutationVariablesDto
} from '../graphQL/identityMappingProvisionCurrentUser';
import {
  IdentityMappingRemoveAdminProvisioningDocumentDto,
  IdentityMappingRemoveAdminProvisioningMutationDto,
  IdentityMappingRemoveAdminProvisioningMutationVariablesDto
} from '../graphQL/identityMappingRemoveAdminProvisioning';
import {
  IdentityMappingCreateMappingDocumentDto,
  IdentityMappingCreateMappingMutationDto,
  IdentityMappingCreateMappingMutationVariablesDto
} from '../graphQL/identityMappingCreateMapping';
import {
  IdentityMappingDeleteMappingDocumentDto,
  IdentityMappingDeleteMappingMutationDto,
  IdentityMappingDeleteMappingMutationVariablesDto
} from '../graphQL/identityMappingDeleteMapping';

import {
  IdentityRoleCreateRoleDocumentDto,
  IdentityRoleCreateRoleMutationDto,
  IdentityRoleCreateRoleMutationVariablesDto
} from '../graphQL/identityRoleCreateRole';
import {
  IdentityRoleUpdateRoleDocumentDto,
  IdentityRoleUpdateRoleMutationDto,
  IdentityRoleUpdateRoleMutationVariablesDto
} from '../graphQL/identityRoleUpdateRole';
import {
  IdentityRoleDeleteRoleDocumentDto,
  IdentityRoleDeleteRoleMutationDto,
  IdentityRoleDeleteRoleMutationVariablesDto
} from '../graphQL/identityRoleDeleteRole';

import {
  IdentityClientCreateClientDocumentDto,
  IdentityClientCreateClientMutationDto,
  IdentityClientCreateClientMutationVariablesDto
} from '../graphQL/identityClientCreateClient';
import {
  IdentityClientUpdateClientDocumentDto,
  IdentityClientUpdateClientMutationDto,
  IdentityClientUpdateClientMutationVariablesDto
} from '../graphQL/identityClientUpdateClient';
import {
  IdentityClientDeleteClientDocumentDto,
  IdentityClientDeleteClientMutationDto,
  IdentityClientDeleteClientMutationVariablesDto
} from '../graphQL/identityClientDeleteClient';
import {
  IdentityClientSetRolesDocumentDto,
  IdentityClientSetRolesMutationDto,
  IdentityClientSetRolesMutationVariablesDto
} from '../graphQL/identityClientSetRoles';
import {
  IdentityClientAddRoleDocumentDto,
  IdentityClientAddRoleMutationDto,
  IdentityClientAddRoleMutationVariablesDto
} from '../graphQL/identityClientAddRole';
import {
  IdentityClientRemoveRoleDocumentDto,
  IdentityClientRemoveRoleMutationDto,
  IdentityClientRemoveRoleMutationVariablesDto
} from '../graphQL/identityClientRemoveRole';
import {
  IdentityClientProvisionMirrorsDocumentDto,
  IdentityClientProvisionMirrorsMutationDto,
  IdentityClientProvisionMirrorsMutationVariablesDto
} from '../graphQL/identityClientProvisionMirrors';
import {
  IdentityClientProvisionMirrorInTenantDocumentDto,
  IdentityClientProvisionMirrorInTenantMutationDto,
  IdentityClientProvisionMirrorInTenantMutationVariablesDto
} from '../graphQL/identityClientProvisionMirrorInTenant';
import {
  IdentityClientRemoveMirrorDocumentDto,
  IdentityClientRemoveMirrorMutationDto,
  IdentityClientRemoveMirrorMutationVariablesDto
} from '../graphQL/identityClientRemoveMirror';
import {
  IdentityClientSetMirrorAutoProvisionDocumentDto,
  IdentityClientSetMirrorAutoProvisionMutationDto,
  IdentityClientSetMirrorAutoProvisionMutationVariablesDto
} from '../graphQL/identityClientSetMirrorAutoProvision';
import {
  IdentityClientCleanOverlayEntriesDocumentDto,
  IdentityClientCleanOverlayEntriesMutationDto,
  IdentityClientCleanOverlayEntriesMutationVariablesDto
} from '../graphQL/identityClientCleanOverlayEntries';
import {
  IdentityEmailDomainGroupRuleCreateDocumentDto,
  IdentityEmailDomainGroupRuleCreateMutationDto,
  IdentityEmailDomainGroupRuleCreateMutationVariablesDto
} from '../graphQL/identityEmailDomainGroupRuleCreate';
import {
  IdentityEmailDomainGroupRuleUpdateDocumentDto,
  IdentityEmailDomainGroupRuleUpdateMutationDto,
  IdentityEmailDomainGroupRuleUpdateMutationVariablesDto
} from '../graphQL/identityEmailDomainGroupRuleUpdate';
import {
  IdentityEmailDomainGroupRuleDeleteDocumentDto,
  IdentityEmailDomainGroupRuleDeleteMutationDto,
  IdentityEmailDomainGroupRuleDeleteMutationVariablesDto
} from '../graphQL/identityEmailDomainGroupRuleDelete';
import {
  IdentityDataPermissionCreateDocumentDto,
  IdentityDataPermissionCreateMutationDto,
  IdentityDataPermissionCreateMutationVariablesDto
} from '../graphQL/identityDataPermissionCreate';
import {
  IdentityDataPermissionDeleteDocumentDto,
  IdentityDataPermissionDeleteMutationDto,
  IdentityDataPermissionDeleteMutationVariablesDto
} from '../graphQL/identityDataPermissionDelete';
import {
  IdentityDataPermissionCreatePolicyDocumentDto,
  IdentityDataPermissionCreatePolicyMutationDto,
  IdentityDataPermissionCreatePolicyMutationVariablesDto
} from '../graphQL/identityDataPermissionCreatePolicy';
import {
  IdentityDataPermissionGrantToRoleDocumentDto,
  IdentityDataPermissionGrantToRoleMutationDto,
  IdentityDataPermissionGrantToRoleMutationVariablesDto
} from '../graphQL/identityDataPermissionGrantToRole';
import {
  IdentityDataPermissionRevokeFromRoleDocumentDto,
  IdentityDataPermissionRevokeFromRoleMutationDto,
  IdentityDataPermissionRevokeFromRoleMutationVariablesDto
} from '../graphQL/identityDataPermissionRevokeFromRole';
import {
  IdentityDataPolicyDeleteDocumentDto,
  IdentityDataPolicyDeleteMutationDto,
  IdentityDataPolicyDeleteMutationVariablesDto
} from '../graphQL/identityDataPolicyDelete';
import {
  IdentityDataPolicySetEnforcementModeDocumentDto,
  IdentityDataPolicySetEnforcementModeMutationDto,
  IdentityDataPolicySetEnforcementModeMutationVariablesDto
} from '../graphQL/identityDataPolicySetEnforcementMode';
import {
  IdentityDataPermissionByPermissionIdDocumentDto,
  IdentityDataPermissionByPermissionIdQueryDto,
  IdentityDataPermissionByPermissionIdQueryVariablesDto
} from '../graphQL/identityDataPermissionByPermissionId';

/** Identity user operations that run a CK method through GraphQL and fall back to REST (AB#8864, AB#8863). */
export type IdentityUserMethodOperation =
  'createUser' | 'resetPassword' | 'updateUserRoles' | 'addUserToRole' | 'removeRoleFromUser' | 'mergeUsers';

/** Identity admin writes that run a CK method through GraphQL and fall back to REST (AB#10949). */
export type IdentityAdminMethodOperation =
  | 'createGroup' | 'updateGroup' | 'deleteGroup' | 'updateGroupRoles'
  | 'addUserToGroup' | 'removeUserFromGroup' | 'addClientToGroup' | 'removeClientFromGroup'
  | 'addGroupToGroup' | 'removeGroupFromGroup'
  | 'provisionCurrentUser' | 'createAdminProvisioning' | 'createAdminProvisioningWithGroups' | 'deleteAdminProvisioning'
  | 'createExternalTenantUserMapping' | 'deleteExternalTenantUserMapping'
  | 'createRole' | 'updateRole' | 'deleteRole'
  | 'createClient' | 'updateClient' | 'deleteClient' | 'updateClientRoles' | 'addClientToRole' | 'removeRoleFromClient'
  | 'provisionClientInExistingTenants' | 'provisionClientInTenant' | 'unprovisionClientFromTenant'
  | 'setClientAutoProvisionInChildTenants' | 'cleanOverlayEntries'
  | 'createIdentityProvider' | 'updateIdentityProvider' | 'deleteIdentityProvider'
  | 'createEmailDomainGroupRule' | 'updateEmailDomainGroupRule' | 'deleteEmailDomainGroupRule'
  | 'createDataPermission' | 'deleteDataPermission' | 'createDataPolicy' | 'deleteDataPolicy'
  | 'setDataPolicyEnforcementMode' | 'grantDataPermissionToRole' | 'revokeDataPermissionFromRole';

/** A 24-digit hex runtime id (OctoObjectId). */
const OBJECT_ID_PATTERN = /^[0-9a-f]{24}$/i;

/** Text of the group REST endpoints for an unknown group (they answer `404` without a body). */
function groupNotFoundMessage(rtId: string): string {
  return `Group '${rtId}' not found.`;
}

/** Text of the group member REST endpoints for an unknown client. */
function clientNotFoundMessage(clientId: string): string {
  return `Client '${clientId}' not found. Name the client by its client id or by its rtId.`;
}

/** Text of the role REST endpoints for an unknown role. */
function roleNotFoundMessage(roleName: string): string {
  return `Role '${roleName}' not found.`;
}

/** Text of the client REST endpoints (CRUD and mirrors) for an unknown client. */
function clientDoesNotExistMessage(clientId: string): string {
  return `Client with id '${clientId}' does not exist.`;
}

/** Text of the client role REST endpoints for an unknown client. */
function clientRoleNotFoundMessage(clientId: string): string {
  return `Client with id '${clientId}' not found.`;
}

/** Text of the client and mirror REST endpoints for a concurrent change they could not resolve (`409`). */
const CLIENT_CONCURRENT_CHANGE_MESSAGE = 'The client was changed concurrently by other requests. Please retry.';

/** Texts of the client mirror REST endpoints (ClientMirrorController) for the mirror method errors. */
function clientMirrorMessages(clientId: string, childTenantId?: string): IdentityMethodMessages {
  return {
    [METHOD_TARGET_NOT_FOUND_CODE]: clientDoesNotExistMessage(clientId),
    AUTO_PROVISION_DISABLED: `Client '${clientId}' is not flagged AutoProvisionInChildTenants. Set the flag first.`,
    BACKFILL_NOT_STARTED: `Backfill could not be started for client '${clientId}'.`,
    MIRROR_NOT_FOUND: `No mirror tracked for client '${clientId}' in child tenant '${childTenantId ?? ''}'.`,
    CONCURRENT_CHANGE: CLIENT_CONCURRENT_CHANGE_MESSAGE
  };
}

/** Text of the data-permission REST endpoints for an unknown data permission. */
function dataPermissionNotFoundMessage(permissionId: string): string {
  return `Data permission '${permissionId}' not found.`;
}

/** Text of the data-policy REST endpoints for an unknown data policy. */
function dataPolicyNotFoundMessage(policyRtId: string): string {
  return `Data policy '${policyRtId}' not found.`;
}

/** Text of a refused field (`METHOD_VALIDATION_FAILED` with `field`), as the REST model state names it. */
function invalidFieldMessage(parameters: Record<string, string>): string {
  return parameters['field'] ? `The value of '${parameters['field']}' is missing or invalid.` : 'The value is missing or invalid.';
}

/** Text of the identity provider REST endpoints for an invalid provider name (IdentityProvidersController). */
const PROVIDER_NAME_VALIDATION_MESSAGE =
  "The Name may only contain ASCII letters, digits and the separators '.', '_' and '-' (no spaces or other special characters), " +
  "and must not be 'xt' or start with 'xt_' (reserved for cross-tenant users), because it is used to build user names for " +
  'externally provisioned accounts.';

/** Texts of the identity provider REST endpoints for the provider method errors. */
function identityProviderMessages(dto: IdentityProviderDto, rtId?: string): IdentityMethodMessages {
  return {
    IDENTITY_PROVIDER_ALREADY_EXISTS: 'Name must be unique',
    PARENT_TENANT_NOT_ANCESTOR: `Tenant '${dto.parentTenantId ?? ''}' is not a parent or other ancestor of this tenant in ` +
      'the tenant registry. An OctoTenant identity provider may only name a registry ancestor.',
    SECRET_ENCRYPTION_NOT_CONFIGURED: 'The client secret cannot be saved because no secret encryption key ring is configured ' +
      '(configuration section SecretEncryption). Configure the key ring and retry.',
    METHOD_VALIDATION_FAILED: parameters => parameters['field']?.toLowerCase() === 'name'
      ? PROVIDER_NAME_VALIDATION_MESSAGE
      : invalidFieldMessage(parameters),
    ...(rtId ? {[METHOD_TARGET_NOT_FOUND_CODE]: `Identity provider '${rtId}' not found.`} : {})
  };
}

/** Texts of the e-mail domain group rule REST endpoints for the rule method errors. */
function emailDomainGroupRuleMessages(rtId?: string): IdentityMethodMessages {
  return {
    EMAIL_DOMAIN_GROUP_RULE_ALREADY_EXISTS: 'EmailDomainPattern must be unique',
    METHOD_VALIDATION_FAILED: invalidFieldMessage,
    ...(rtId ? {[METHOD_TARGET_NOT_FOUND_CODE]: `E-mail domain group rule '${rtId}' not found.`} : {})
  };
}

/**
 * The provider types (`IdentityProviderDto.$type`) and the CK type name their identity provider methods are called on: the
 * methods belong to every concrete provider type (AB#10949).
 */
const IDENTITY_PROVIDER_METHOD_TYPES: Readonly<Record<number, string>> = {
  [IdentityProviderType.Google]: 'Google',
  [IdentityProviderType.Microsoft]: 'Microsoft',
  [IdentityProviderType.MicrosoftAzureAd]: 'AzureEntraId',
  [IdentityProviderType.MicrosoftActiveDirectory]: 'MicrosoftAd',
  [IdentityProviderType.OpenLdap]: 'OpenLdap',
  [IdentityProviderType.Facebook]: 'Facebook',
  [IdentityProviderType.OctoTenant]: 'OctoTenant'
};

type IdentityProviderMethod = 'createIdentityProvider' | 'updateIdentityProvider' | 'deleteIdentityProvider';

const IDENTITY_PROVIDER_METHOD_SHAPES: Readonly<Record<IdentityProviderMethod, {operation: string; declare: string; args: string; select: string}>> = {
  createIdentityProvider: {
    operation: 'Create', declare: '($input: SystemIdentityIdentityProviderCreateIdentityProviderMethodInput!)',
    args: '(input: $input)', select: 'invocationId result'
  },
  updateIdentityProvider: {
    operation: 'Update',
    declare: '($rtId: OctoObjectId!, $input: SystemIdentityIdentityProviderUpdateIdentityProviderMethodInput!)',
    args: '(rtId: $rtId, input: $input)', select: 'invocationId'
  },
  deleteIdentityProvider: {
    operation: 'Delete', declare: '($rtId: OctoObjectId!)', args: '(rtId: $rtId)', select: 'invocationId'
  }
};

/**
 * The mutation of an identity provider method on a provider type, e.g. `identityGoogleIdentityProviderCreate`:
 * `runtime.systemIdentity<Type>IdentityProviders.<method>`. Built from one shape per method instead of one generated
 * document per type and method, to keep 21 near-identical documents out of the bundle. `null` for an unknown `$type`.
 */
function identityProviderMethodDocument(type: number | undefined, method: IdentityProviderMethod):
  {document: DocumentNode; root: string} | null {
  const typeName = type === undefined ? undefined : IDENTITY_PROVIDER_METHOD_TYPES[type];
  if (!typeName) {
    return null;
  }
  const shape = IDENTITY_PROVIDER_METHOD_SHAPES[method];
  const root = `systemIdentity${typeName}IdentityProviders`;
  return {
    root,
    document: gql(`mutation identity${typeName}IdentityProvider${shape.operation}${shape.declare} {
  runtime { ${root} { ${method}${shape.args} { ${shape.select} } } }
}`)
  };
}

/**
 * The parameters of the identity provider methods from a REST DTO, by the mapping of the REST facade
 * (`IdentityProvidersController.MethodParametersOf`): the common fields plus the fields of the provider's type. An empty
 * `clientSecret` is omitted, as REST treats `null` and `""` (an update keeps the stored secret).
 */
function identityProviderInputOf(dto: IdentityProviderDto): SystemIdentityIdentityProviderCreateIdentityProviderMethodInputDto {
  const input: SystemIdentityIdentityProviderCreateIdentityProviderMethodInputDto = {
    name: dto.name ?? '',
    enabled: dto.isEnabled,
    description: dto.description,
    allowSelfRegistration: dto.allowSelfRegistration,
    defaultGroupRtId: dto.defaultGroupRtId
  };
  const secret = dto.clientSecret ? {clientSecret: dto.clientSecret} : {};
  switch (dto.$type) {
    case IdentityProviderType.Google:
    case IdentityProviderType.Microsoft:
    case IdentityProviderType.Facebook:
      return {...input, clientId: dto.clientId, ...secret};
    case IdentityProviderType.MicrosoftAzureAd:
      return {...input, clientId: dto.clientId, ...secret, tenantId: dto.tenantId, authority: dto.authority};
    case IdentityProviderType.MicrosoftActiveDirectory:
      return {...input, host: dto.host, port: dto.port, useTls: dto.useTls};
    case IdentityProviderType.OpenLdap:
      return {
        ...input, host: dto.host, port: dto.port, useTls: dto.useTls, userBaseDn: dto.userBaseDn,
        userNameAttribute: dto.userNameAttribute
      };
    case IdentityProviderType.OctoTenant:
      return {...input, parentTenantId: dto.parentTenantId};
    default:
      return input;
  }
}

/**
 * The parameters of `Client.CreateClient-1` / `UpdateClient-1` from a REST `ClientDto`, by the mapping of the REST facade
 * (`ClientsController.ChangeOf`). An empty `clientSecret` is omitted: the method, like REST, sets no secret for it.
 */
function clientInputOf(dto: ClientDto): SystemIdentityClientUpdateClientMethodInputDto {
  return {
    clientId: dto.clientId,
    enabled: dto.isEnabled,
    clientName: dto.clientName,
    clientUri: dto.clientUri,
    allowedGrantTypes: dto.allowedGrantTypes,
    redirectUris: dto.redirectUris,
    postLogoutRedirectUris: dto.postLogoutRedirectUris,
    allowedCorsOrigins: dto.allowedCorsOrigins,
    allowedScopes: dto.allowedScopes,
    allowOfflineAccess: dto.isOfflineAccessEnabled,
    requireClientSecret: dto.requireClientSecret,
    ...(dto.clientSecret ? {clientSecret: dto.clientSecret} : {}),
    frontChannelLogoutUri: dto.frontChannelLogoutUri,
    frontChannelLogoutSessionRequired: dto.frontChannelLogoutSessionRequired,
    backChannelLogoutUri: dto.backChannelLogoutUri,
    backChannelLogoutSessionRequired: dto.backChannelLogoutSessionRequired,
    autoProvisionInChildTenants: dto.autoProvisionInChildTenants
  };
}

/** A GraphQL enum value of a data policy from the REST string (`Enforce`, `AuditOnly`, `All`, `OwnedOnly`; not case sensitive). */
function enforcementModeOf(value: string): SystemIdentityDataPolicyEnforcementModeDto | null {
  switch (value?.toLowerCase()) {
    case 'enforce': return SystemIdentityDataPolicyEnforcementModeDto.EnforceDto;
    case 'auditonly': return SystemIdentityDataPolicyEnforcementModeDto.AuditOnlyDto;
    default: return null;
  }
}

function policyScopeOf(value: string): SystemIdentityDataPolicyScopeDto | null {
  switch (value?.toLowerCase()) {
    case 'all': return SystemIdentityDataPolicyScopeDto.AllDto;
    case 'ownedonly': return SystemIdentityDataPolicyScopeDto.OwnedOnlyDto;
    default: return null;
  }
}

/**
 * Texts of the role create/rename REST endpoints (ASP.NET Core Identity's error describer, which they answer as a `400`
 * `OperationFailedErrorDto`).
 */
function roleNameMessages(roleName: string): IdentityMethodMessages {
  return {
    ROLE_ALREADY_EXISTS: `Role name '${roleName}' is already taken.`,
    METHOD_VALIDATION_FAILED: `Role name '${roleName}' is invalid.`
  };
}

/** The `AdminProvisioningResult` of the mapping methods in the shape of the REST answer (`ExternalTenantUserMappingDto`). */
function mappingOf(result: {
  mappingRtId: string;
  sourceTenantId: string;
  sourceUserId: string;
  sourceUserName: string;
  roleIds: string[];
  groupNames: string[];
} | null | undefined): ExternalTenantUserMappingDto | null {
  if (!result) {
    return null;
  }
  return {
    id: result.mappingRtId,
    sourceTenantId: result.sourceTenantId,
    sourceUserId: result.sourceUserId,
    sourceUserName: result.sourceUserName,
    roleIds: [...result.roleIds],
    groupNames: [...result.groupNames]
  };
}

/** Texts of the admin provisioning REST routes for the method codes they map (`AdminProvisioningController`). */
function adminProvisioningMessages(targetTenantId: string): IdentityMethodMessages {
  return {
    TENANT_NOT_FOUND: `Tenant '${targetTenantId}' not found.`,
    TENANT_INITIALIZING: `Tenant '${targetTenantId}' is still initializing. Please try again shortly.`,
    MAPPING_ALREADY_EXISTS: 'A mapping for this source user already exists',
    CALLER_NOT_A_USER: parameters => parameters['missing'] === 'tenant'
      ? 'Cannot determine source tenant from token.'
      : 'Cannot determine user identity from token.',
    HOME_IDENTITY_UNRESOLVED: 'Home identity of the cross-tenant user could not be resolved'
  };
}

/** REST status of the role change guard's refusals (`METHOD_FORBIDDEN` `reason`), as the mapping routes answer them. */
const ROLE_CHANGE_STATUS: Readonly<Record<string, number>> = {
  'self-grant': 403,
  'role-not-held': 403,
  'last-administrator': 409
};

/**
 * The {@link CrossTenantGrantError} the cross-tenant grant REST routes answer for a method refusal (AB#10949), or `null`
 * for a refusal they do not type: `SOURCE_TENANT_NOT_PERMITTED` (403), `UNKNOWN_GROUP` (400, `unknownGroupIds` from the
 * comma-separated parameter), `MAPPING_ALREADY_EXISTS` (409, `existingMappingId`), `METHOD_FORBIDDEN` with a role change
 * `reason` (`RoleChangeRefused`, `roleNames`) and any other `METHOD_FORBIDDEN` (`Forbidden`).
 */
function crossTenantGrantErrorOfMethod(error: IdentityMethodError): CrossTenantGrantError | null {
  const list = (value: string | undefined): string[] =>
    (value ?? '').split(',').map(entry => entry.trim()).filter(entry => entry.length > 0);
  switch (error.code) {
    case 'SOURCE_TENANT_NOT_PERMITTED':
      return new CrossTenantGrantError('SourceTenantNotPermitted', 403,
        CrossTenantGrantProblemCodes.SourceTenantNotPermitted, 'Source tenant not permitted');
    case 'UNKNOWN_GROUP':
      return new CrossTenantGrantError('UnknownGroup', 400, CrossTenantGrantProblemCodes.UnknownGroup, 'Unknown group',
        {unknownGroupIds: list(error.parameters['unknownGroupIds'])});
    case 'MAPPING_ALREADY_EXISTS':
      return new CrossTenantGrantError('ExternalTenantUserMappingAlreadyExists', 409,
        CrossTenantGrantProblemCodes.ExternalTenantUserMappingAlreadyExists,
        'A mapping for this source user already exists',
        {existingMappingId: error.parameters['existingMappingId'] || undefined});
    case 'METHOD_FORBIDDEN': {
      const reason = error.parameters['reason'] ?? '';
      if (Object.hasOwn(ROLE_CHANGE_STATUS, reason)) {
        const roleNames = list(error.parameters['roleNames']);
        return new CrossTenantGrantError('RoleChangeRefused', ROLE_CHANGE_STATUS[reason], reason, error.message,
          roleNames.length > 0 ? {roleNames} : {});
      }
      return new CrossTenantGrantError('Forbidden', 403, null, error.message);
    }
    default:
      return null;
  }
}

@Injectable({
  providedIn: 'root'
})
export class IdentityService {
  private readonly httpClient = inject(HttpClient);
  private readonly configurationService = inject(CONFIGURATION_SERVICE);
  private readonly tenantIdProvider: TenantIdProvider | null = inject(TENANT_ID_PROVIDER, {optional: true});
  /**
   * The host's Apollo client (tenant GraphQL endpoint); `null` in apps without GraphQL — they use REST. The method
   * goes to the tenant of the default client, the REST fallback to the tenant of `TENANT_ID_PROVIDER`: hosts keep both
   * on the same tenant (the Refinery Studio does).
   */
  private readonly apollo: Apollo | null = inject(Apollo, {optional: true});
  /** `<tenantId>|<operation>` pairs that use REST for the rest of the session (AB#8864). */
  private readonly restFallbacks = new Set<string>();
  /** The same rule for the identity admin writes (AB#10949). */
  private readonly methodFallback = new CkMethodFallback('IdentityService');

  /** True when the host provides Apollo with a default client (`Apollo.client` throws without one). */
  private hasApolloClient(): boolean {
    if (!this.apollo) {
      return false;
    }
    try {
      return !!this.apollo.client;
    } catch {
      return false;
    }
  }

  private async currentTenantId(): Promise<string> {
    return (this.tenantIdProvider ? await this.tenantIdProvider() : null) ?? 'octosystem';
  }

  /**
   * Runs an identity user operation through its CK method and falls back to REST (AB#8864, AB#8863):
   *
   * - without an Apollo client (or without a default client) in the host, the operation uses REST;
   * - a GraphQL schema without the method (validation error) and `METHOD_HANDLER_NOT_AVAILABLE` (no live handler, e.g.
   *   the password methods are switched off) both mean the method did not run: the same request is completed through
   *   REST, and the operation uses REST for this tenant for the rest of the session. That is logged once with `console.info`, no toast;
   * - every other method error is raised to the caller as {@link IdentityMethodError}, never retried through REST.
   *
   * Neither the log line nor the error carries a request value.
   */
  private async runUserMethod<T>(
    operation: IdentityUserMethodOperation,
    userName: string | undefined,
    method: () => Promise<T>,
    rest: () => Promise<T>,
    names: IdentityMethodNames = {}
  ): Promise<T> {
    const tenantId = await this.currentTenantId();
    const key = `${tenantId}|${operation}`;
    if (!this.hasApolloClient() || this.restFallbacks.has(key)) {
      return rest();
    }
    try {
      return await method();
    } catch (error) {
      if (error instanceof IdentityMethodError) {
        throw error;
      }
      const schemaMismatch = isGraphQlSchemaMismatch(error);
      if (!schemaMismatch && !isMethodHandlerNotAvailable(error)) {
        const failure = methodFailureOf(error, userName, names);
        if (failure) {
          throw new IdentityMethodError(failure);
        }
        throw error;
      }
      if (this.restFallbacks.has(key)) {
        return rest();
      }
      this.restFallbacks.add(key);
      console.info(`IdentityService.${operation}: tenant '${tenantId}' uses REST for this session (${
        schemaMismatch ? 'the GraphQL schema has no such method' : 'METHOD_HANDLER_NOT_AVAILABLE'}).`);
      return rest();
    }
  }

  /**
   * Runs an identity admin write (groups, admin provisioning, cross-tenant grants, roles, clients, providers, rules, data
   * permissions; AB#10949) through its CK method and falls back to REST by the rules of {@link CkMethodFallback}: a
   * schema without the method or `METHOD_HANDLER_NOT_AVAILABLE` completes the request through REST and keeps the
   * operation on REST for the tenant for the session (one `console.info` without values); every other method error
   * rejects with an {@link IdentityMethodError} (`code`, `parameters`, `message` from `messages`, worded like the
   * replaced REST endpoint) and is never retried through REST.
   *
   * The method goes to the tenant of the host's Apollo client, the current tenant of `TENANT_ID_PROVIDER`. A host
   * without Apollo, or a call for another tenant (`tenantId` given and not the current one), uses REST.
   */
  private async runAdminMethod<T>(
    operation: IdentityAdminMethodOperation,
    method: () => Promise<T>,
    rest: () => Promise<T>,
    messages: IdentityMethodMessages = {},
    tenantId?: string
  ): Promise<T> {
    const current = await this.currentTenantId();
    if (!this.hasApolloClient() || (tenantId !== undefined && tenantId !== current)) {
      return rest();
    }
    return this.methodFallback.run(current, operation, method, rest,
      error => identityMethodErrorOf(error, messages));
  }

  /**
   * Runs one method mutation silently, without the Apollo cache and with `errorPolicy: 'none'`, so a refusal rejects
   * whatever default error policy the host sets and the caller shows its own message.
   */
  private async mutate<TData, TVariables extends Record<string, unknown> = Record<string, unknown>>(
    mutation: DocumentNode,
    variables: TVariables
  ): Promise<TData | null> {
    const result = await firstValueFrom(this.apollo!.mutate<TData, TVariables>({
      mutation,
      variables,
      fetchPolicy: 'no-cache',
      // Pinned: a host default of 'all' or 'ignore' would resolve a GraphQL error and skip the REST fallback.
      errorPolicy: 'none',
      context: {[OCTO_SILENT_ERRORS]: true}
    }));
    return (result.data ?? null) as TData | null;
  }

  /**
   * The names of roles given by rtId, in the given order (AB#10949): the identity REST endpoints name roles by id, the
   * methods by name. An id that names no role readable for the caller is an {@link IdentityMethodError}
   * `ROLE_NOT_FOUND` with the text of the REST endpoints (`Role with id 'x' not found.`), and nothing is written.
   */
  private async roleNamesOf(roleIds: readonly string[]): Promise<string[]> {
    if (roleIds.length === 0) {
      return [];
    }
    const result = await firstValueFrom(this.apollo!.query<IdentityRoleNamesByIdsQueryDto, IdentityRoleNamesByIdsQueryVariablesDto>({
      query: IdentityRoleNamesByIdsDocumentDto,
      variables: {rtIds: [...roleIds], first: roleIds.length},
      fetchPolicy: 'no-cache',
      errorPolicy: 'none',
      context: {[OCTO_SILENT_ERRORS]: true}
    }));
    const names = new Map<string, string>();
    for (const item of result.data?.runtime?.systemIdentityRole?.items ?? []) {
      if (item?.rtId && item.name) {
        names.set(String(item.rtId), item.name);
      }
    }
    return roleIds.map(roleId => {
      const name = names.get(roleId);
      if (!name) {
        throw new IdentityMethodError({
          // i18n-raw-ok: mirrors the REST endpoint's server message (shown as sent)
          code: ROLE_NOT_FOUND_CODE, message: `Role with id '${roleId}' not found.`, parameters: {}, details: []
        });
      }
      return name;
    });
  }

  private async getApiBaseUrl(): Promise<string | null> {
    if (!this.configurationService.config?.issuer) return null;
    let tenantId = 'octosystem';
    if (this.tenantIdProvider) {
      tenantId = await this.tenantIdProvider() ?? 'octosystem';
    }
    return this.getApiBaseUrlForTenant(tenantId);
  }

  /**
   * Builds the identity API base URL for an explicit tenant, bypassing the ambient
   * {@link TENANT_ID_PROVIDER}. Used when an operation must target a tenant other than the
   * currently-routed one — e.g. cleaning overlay URIs on a child tenant before its backup.
   */
  private getApiBaseUrlForTenant(tenantId: string): string | null {
    if (!this.configurationService.config?.issuer) return null;
    return `${this.configurationService.config.issuer}${tenantId}/v1/`;
  }

  async userDiagnostics(): Promise<DiagnosticsModel | null> {
    const baseUrl = await this.getApiBaseUrl();
    if (baseUrl) {
      return await firstValueFrom(this.httpClient.get<DiagnosticsModel>(
        baseUrl + 'Diagnostics'
      ));
    }
    return null;
  }

  async getUsers(skip: number, take: number): Promise<PagedResultDto<UserDto> | null> {
    const params = new HttpParams().set('skip', '' + skip.toString()).set('take', '' + take.toString());

    const baseUrl = await this.getApiBaseUrl();
    if (baseUrl) {
      const response = await firstValueFrom(
        this.httpClient.get<PagedResultDto<UserDto> | null>(baseUrl + 'users/getPaged', {
          params,
          observe: 'response'
        })
      );
      return response.body;
    }
    return null;
  }

  /**
   * Reads one page of the slim user directory of the current tenant
   * (`GET {tenant}/v1/users/directory?skip=&take=&search=`, AB#5859): id and display name only.
   *
   * Unlike {@link getUsers} (`users/getPaged`, which requires the `UserManagement` role once the
   * identity service enforces tenant roles), the directory is available to any signed-in user of
   * the own tenant — the token's tenant must equal the route tenant. It is meant for pickers
   * (group members, assignees, ...) that need nothing but a user id and a name.
   *
   * Availability: introduced on the identity branch `feat/gerald/identity-rest-role-authz`, not yet
   * released. Identity versions without the endpoint answer **404**; the error is propagated as
   * `HttpErrorResponse`. Use {@link getUserDirectoryWithFallback} to transparently fall back to
   * `users/getPaged` on such versions.
   *
   * @param skip Number of entries to skip (negative values are treated as 0).
   * @param take Page size; clamped to 1..500 (the server limit). Non-finite values use 100.
   * @param search Optional case-insensitive substring of the display name; omitted when empty.
   *   The server never matches user names or e-mail addresses.
   * @returns The page (sorted by display name, then id), or `null` when no identity URL is configured.
   */
  async getUserDirectory(skip: number, take: number, search?: string): Promise<PagedResultDto<UserDirectoryEntryDto> | null> {
    const baseUrl = await this.getApiBaseUrl();
    if (!baseUrl) {
      return null;
    }
    return this.fetchUserDirectory(baseUrl, skip, take, search);
  }

  /**
   * Like {@link getUserDirectory}, but falls back to `users/getPaged` when the identity service does
   * not know the directory endpoint yet (404). The missing capability is remembered per tenant for
   * the lifetime of this (root) service, so the 404 is hit at most once per tenant and session.
   *
   * The fallback maps {@link UserDto} to {@link UserDirectoryEntryDto} with the server's display
   * name rule ("First Last", else the user name) and applies `search` to the returned page only —
   * it is a best-effort bridge for old identity versions, and it still needs `UserManagement`
   * wherever `getPaged` requires it. Errors other than the 404 (401, 403, 5xx, ...) are propagated.
   */
  async getUserDirectoryWithFallback(skip: number, take: number, search?: string): Promise<PagedResultDto<UserDirectoryEntryDto> | null> {
    const baseUrl = await this.getApiBaseUrl();
    if (!baseUrl) {
      return null;
    }

    if (!this.tenantsWithoutUserDirectory.has(baseUrl)) {
      try {
        return await this.fetchUserDirectory(baseUrl, skip, take, search);
      } catch (error) {
        if (!(error instanceof HttpErrorResponse) || error.status !== 404) {
          throw error;
        }
        this.tenantsWithoutUserDirectory.add(baseUrl);
      }
    }

    const page = await this.getUsers(Math.max(0, Math.trunc(skip) || 0), IdentityService.clampDirectoryTake(take));
    if (!page) {
      return null;
    }
    const term = search?.trim().toLowerCase() ?? '';
    const list = (page.list ?? [])
      .map(user => IdentityService.toUserDirectoryEntry(user))
      .filter(entry => !term || entry.displayName.toLowerCase().includes(term));
    return {
      skip: page.skip,
      take: page.take,
      totalCount: term ? list.length : page.totalCount,
      list
    };
  }

  /** Base URLs (= tenants) whose identity service answered 404 for `users/directory`. */
  private readonly tenantsWithoutUserDirectory = new Set<string>();

  private static readonly maxUserDirectoryPageSize = 500;

  private static clampDirectoryTake(take: number): number {
    if (!Number.isFinite(take)) {
      return 100;
    }
    return Math.min(IdentityService.maxUserDirectoryPageSize, Math.max(1, Math.trunc(take)));
  }

  private static toUserDirectoryEntry(user: UserDto): UserDirectoryEntryDto {
    const fullName = [user.firstName, user.lastName]
      .filter(n => !!n && n.trim().length > 0)
      .map(n => n.trim())
      .join(' ');
    return { userId: user.userId, displayName: fullName.length > 0 ? fullName : (user.name ?? '') };
  }

  private async fetchUserDirectory(baseUrl: string, skip: number, take: number, search?: string): Promise<PagedResultDto<UserDirectoryEntryDto> | null> {
    let params = new HttpParams()
      .set('skip', Math.max(0, Math.trunc(skip) || 0).toString())
      .set('take', IdentityService.clampDirectoryTake(take).toString());
    const term = search?.trim();
    if (term) {
      // HttpParams URL-encodes the value.
      params = params.set('search', term);
    }
    const response = await firstValueFrom(
      this.httpClient.get<PagedResultDto<UserDirectoryEntryDto> | null>(baseUrl + 'users/directory', {
        params,
        observe: 'response'
      })
    );
    return response.body;
  }

  async getUserDetails(userName: string): Promise<UserDto | null> {
    const baseUrl = await this.getApiBaseUrl();
    if (baseUrl) {
      const response = await firstValueFrom(
        this.httpClient.get<UserDto | null>(baseUrl + `users/${userName}`, {
          observe: 'response'
        })
      );
      return response.body;
    }
    return null;
  }

  /**
   * Creates a user (AB#8864). Runs the static CK method `System.Identity/User.CreateUser-1`
   * (`runtime.systemIdentityUsers.createUser`) and falls back to `POST users` where the method is not available
   * (see {@link runUserMethod}). The password (`RegisterUserDto.password`) travels only in the GraphQL variables or the
   * JSON body; the mutation runs with `fetchPolicy: 'no-cache'`, so the Apollo cache never holds it, and with
   * `errorPolicy: 'none'`, so a refusal rejects whatever default error policy the host sets.
   *
   * A user with `resetPasswordOnLogin: true` is always created through REST: the method has no such parameter, the REST
   * endpoint sets the flag after the method ran.
   *
   * Refusals: on the method path an {@link IdentityMethodError} (`PASSWORD_POLICY_VIOLATION`, `USER_ALREADY_EXISTS`,
   * `METHOD_VALIDATION_FAILED`, `METHOD_FORBIDDEN`, ...), on the REST path the `HttpErrorResponse`.
   * `identityUserFailureOf(error)` reads both the same way (same code, same text).
   */
  async createUser(userDto: UserDto): Promise<void> {
    const baseUrl = await this.getApiBaseUrl();
    if (!baseUrl) {
      return;
    }
    const rest = async (): Promise<void> => {
      await firstValueFrom(
        this.httpClient.post<void>(baseUrl + 'users', userDto, {
          observe: 'response'
        })
      );
    };
    const extra = userDto as UserDto & { password?: string | null; resetPasswordOnLogin?: boolean };
    if (extra.resetPasswordOnLogin === true) {
      return rest();
    }
    const blankToNull = (value: string | null | undefined): string | null => value?.trim() ? value : null;
    return this.runUserMethod('createUser', userDto.name, async () => {
      const variables: IdentityUserCreateUserMutationVariablesDto = {
        input: {
          userName: userDto.name,
          email: blankToNull(userDto.email),
          firstName: userDto.firstName ?? null,
          lastName: userDto.lastName ?? null,
          password: blankToNull(extra.password)
        }
      };
      await firstValueFrom(this.apollo!.mutate<IdentityUserCreateUserMutationDto, IdentityUserCreateUserMutationVariablesDto>({
        mutation: IdentityUserCreateUserDocumentDto,
        variables,
        fetchPolicy: 'no-cache',
        // Pinned: a host default of 'all' or 'ignore' would resolve a GraphQL error and skip the REST fallback.
        errorPolicy: 'none',
        context: {[OCTO_SILENT_ERRORS]: true}
      }));
    }, rest);
  }

  async updateUser(userName: string, userDto: UserDto): Promise<void> {
    const baseUrl = await this.getApiBaseUrl();
    if (baseUrl) {
      await firstValueFrom(
        this.httpClient.put<void>(baseUrl + `users/${userName}`, userDto, {
          observe: 'response'
        })
      );
    }
  }

  async deleteUser(userName: string): Promise<void> {
    const baseUrl = await this.getApiBaseUrl();
    if (baseUrl) {
      await firstValueFrom(
        this.httpClient.delete<void>(baseUrl + `users/${userName}`, {
          observe: 'response'
        })
      );
    }
  }

  async getUserRoles(userName: string): Promise<RoleDto[] | null> {
    const baseUrl = await this.getApiBaseUrl();
    if (baseUrl) {
      const response = await firstValueFrom(
        this.httpClient.get<RoleDto[] | null>(baseUrl + `users/${userName}/roles`, {
          observe: 'response'
        })
      );
      return response.body;
    }
    return null;
  }

  async getUserDirectRoles(userName: string): Promise<RoleDto[] | null> {
    const baseUrl = await this.getApiBaseUrl();
    if (baseUrl) {
      const response = await firstValueFrom(
        this.httpClient.get<RoleDto[] | null>(baseUrl + `users/${userName}/directRoles`, {
          observe: 'response'
        })
      );
      return response.body;
    }
    return null;
  }

  /**
   * Replaces the direct roles of a user (AB#8863). Runs the CK method `System.Identity/User.SetRoles-1`
   * (`runtime.systemIdentityUsers.setRoles`) with the role **names** of `roles` and falls back to
   * `PUT users/{userName}/roles` (role **ids**) where the method is not available (see {@link runUserMethod}).
   *
   * @param userName The user name.
   * @param roles The complete list of direct roles; the method uses `name`, the REST fallback `id`.
   * @param userRtId The user's rtId (`UserDto.userId`) when the caller has it; without it the method path reads it once
   *   with `GET users/{userName}`.
   * @throws IdentityMethodError on the method path (`ROLE_NOT_FOUND`, `METHOD_TARGET_NOT_FOUND`, `METHOD_FORBIDDEN`, ...);
   *   the `HttpErrorResponse` on the REST path.
   */
  async updateUserRoles(userName: string, roles: RoleDto[], userRtId?: string): Promise<void> {
    const baseUrl = await this.getApiBaseUrl();
    if (!baseUrl) {
      return;
    }
    const rest = async (): Promise<void> => {
      const roleIds = roles.map((role) => role.id);
      await firstValueFrom(
        this.httpClient.put<void>(baseUrl + `users/${encodeURIComponent(userName)}/roles`, roleIds, {
          observe: 'response'
        })
      );
    };
    await this.runUserTargetMethod<IdentityUserSetRolesMutationDto, IdentityUserSetRolesMutationVariablesDto, void>(
      'updateUserRoles', baseUrl, userName, userRtId, IdentityUserSetRolesDocumentDto,
      rtId => ({ rtId, input: { roleNames: roles.map((role) => role.name) } }), rest, undefined,
      { targetNotFoundMessage: `User with name '${userName}' not found.` });
  }

  /**
   * Adds one direct role to a user (AB#8863). Runs the CK method `System.Identity/User.AddRole-1`
   * (`runtime.systemIdentityUsers.addRole`) and falls back to `PUT users/{userName}/roles/{roleName}` where the method is
   * not available (see {@link runUserMethod}).
   *
   * Difference between the paths: REST also refuses a role the user holds only through a group; the method looks at the
   * direct roles only and adds it.
   *
   * @param userRtId The user's rtId (`UserDto.userId`) when the caller has it; without it the method path reads it once
   *   with `GET users/{userName}`.
   * @throws IdentityMethodError on the method path (`ROLE_NOT_FOUND`, `ROLE_ALREADY_ASSIGNED`, `METHOD_TARGET_NOT_FOUND`,
   *   `METHOD_FORBIDDEN`, ...); the `HttpErrorResponse` on the REST path.
   */
  async addUserToRole(userName: string, roleName: string, userRtId?: string): Promise<void> {
    const baseUrl = await this.getApiBaseUrl();
    if (!baseUrl) {
      return;
    }
    const rest = async (): Promise<void> => {
      await firstValueFrom(
        this.httpClient.put<void>(baseUrl + `users/${encodeURIComponent(userName)}/roles/${encodeURIComponent(roleName)}`, null, {
          observe: 'response'
        })
      );
    };
    await this.runUserTargetMethod<IdentityUserAddRoleMutationDto, IdentityUserAddRoleMutationVariablesDto, void>(
      'addUserToRole', baseUrl, userName, userRtId, IdentityUserAddRoleDocumentDto,
      rtId => ({ rtId, input: { roleName } }), rest, undefined,
      { roleName, targetNotFoundMessage: `User with name '${userName}' not found.` });
  }

  /**
   * Removes one direct role from a user (AB#8863). Runs the CK method `System.Identity/User.RemoveRole-1`
   * (`runtime.systemIdentityUsers.removeRole`) and falls back to `DELETE users/{userName}/roles/{roleName}` where the
   * method is not available (see {@link runUserMethod}).
   *
   * Difference between the paths: REST accepts a role the user holds only through a group and changes nothing; the
   * method answers `ROLE_NOT_ASSIGNED`.
   *
   * @param userRtId The user's rtId (`UserDto.userId`) when the caller has it; without it the method path reads it once
   *   with `GET users/{userName}`.
   * @throws IdentityMethodError on the method path (`ROLE_NOT_FOUND`, `ROLE_NOT_ASSIGNED`, `METHOD_TARGET_NOT_FOUND`,
   *   `METHOD_FORBIDDEN`, ...); the `HttpErrorResponse` on the REST path.
   */
  async removeRoleFromUser(userName: string, roleName: string, userRtId?: string): Promise<void> {
    const baseUrl = await this.getApiBaseUrl();
    if (!baseUrl) {
      return;
    }
    const rest = async (): Promise<void> => {
      await firstValueFrom(
        this.httpClient.delete<void>(baseUrl + `users/${encodeURIComponent(userName)}/roles/${encodeURIComponent(roleName)}`, {
          observe: 'response'
        })
      );
    };
    await this.runUserTargetMethod<IdentityUserRemoveRoleMutationDto, IdentityUserRemoveRoleMutationVariablesDto, void>(
      'removeRoleFromUser', baseUrl, userName, userRtId, IdentityUserRemoveRoleDocumentDto,
      rtId => ({ rtId, input: { roleName } }), rest, undefined,
      { roleName, targetNotFoundMessage: `User with name '${userName}' not found.` });
  }

  // ----- Client role assignment (AB#4183) -----

  async getClientRoles(clientId: string): Promise<string[] | null> {
    const baseUrl = await this.getApiBaseUrl();
    if (baseUrl) {
      const response = await firstValueFrom(
        this.httpClient.get<string[] | null>(baseUrl + `clients/${clientId}/roles`, {
          observe: 'response'
        })
      );
      return response.body;
    }
    return null;
  }

  /**
   * Replaces the directly assigned roles of a client (role ids). Runs the CK method `System.Identity/Client.SetRoles-1`
   * (role ids read as names first, client rtId read with `GET clients/{clientId}`) and falls back to
   * `PUT clients/{clientId}/roles` where the method is not available (AB#10949, see {@link runAdminMethod}).
   *
   * @throws IdentityMethodError on the method path (`ROLE_NOT_FOUND` `Role with id 'x' not found.` and nothing written,
   *   `METHOD_TARGET_NOT_FOUND` for an unknown client, `METHOD_FORBIDDEN` for a built-in role the caller does not hold);
   *   the `HttpErrorResponse` on the REST path.
   */
  async updateClientRoles(clientId: string, roleIds: string[]): Promise<void> {
    const baseUrl = await this.getApiBaseUrl();
    if (!baseUrl) {
      return;
    }
    await this.runAdminMethod('updateClientRoles', async () => {
      const rtId = await this.findClientRtId(baseUrl, clientId, clientRoleNotFoundMessage(clientId));
      const roleNames = await this.roleNamesOf(roleIds);
      await this.mutate<IdentityClientSetRolesMutationDto, IdentityClientSetRolesMutationVariablesDto>(
        IdentityClientSetRolesDocumentDto, {rtId, input: {roleNames}});
    }, async () => {
      await firstValueFrom(
        this.httpClient.put<void>(baseUrl + `clients/${clientId}/roles`, roleIds, {
          observe: 'response'
        })
      );
    }, {[METHOD_TARGET_NOT_FOUND_CODE]: clientRoleNotFoundMessage(clientId)});
  }

  /**
   * Assigns a role (by name) to a client. Runs the CK method `System.Identity/Client.AddRole-1` and falls back to
   * `PUT clients/{clientId}/roles/{roleName}` where the method is not available (AB#10949). A role the client already
   * holds is a success, as on REST.
   *
   * @throws IdentityMethodError on the method path (`ROLE_NOT_FOUND` `Role with name 'x' not found.`,
   *   `METHOD_TARGET_NOT_FOUND`, `METHOD_FORBIDDEN`); the `HttpErrorResponse` on the REST path.
   */
  async addClientToRole(clientId: string, roleName: string): Promise<void> {
    const baseUrl = await this.getApiBaseUrl();
    if (!baseUrl) {
      return;
    }
    await this.runAdminMethod('addClientToRole', async () => {
      const rtId = await this.findClientRtId(baseUrl, clientId, clientRoleNotFoundMessage(clientId));
      await this.mutate<IdentityClientAddRoleMutationDto, IdentityClientAddRoleMutationVariablesDto>(
        IdentityClientAddRoleDocumentDto, {rtId, input: {roleName}});
    }, async () => {
      await firstValueFrom(
        this.httpClient.put<void>(baseUrl + `clients/${clientId}/roles/${roleName}`, null, {
          observe: 'response'
        })
      );
    }, {
      [ROLE_NOT_FOUND_CODE]: `Role with name '${roleName}' not found.`,
      [METHOD_TARGET_NOT_FOUND_CODE]: clientRoleNotFoundMessage(clientId)
    });
  }

  /**
   * Removes a role (by name) from a client. Runs the CK method `System.Identity/Client.RemoveRole-1` and falls back to
   * `DELETE clients/{clientId}/roles/{roleName}` where the method is not available (AB#10949). A role the client does
   * not hold, and an unknown role, are a success, as on REST.
   *
   * @throws IdentityMethodError on the method path (`METHOD_TARGET_NOT_FOUND`, `METHOD_FORBIDDEN` for a role the caller
   *   may not read); the `HttpErrorResponse` on the REST path.
   */
  async removeRoleFromClient(clientId: string, roleName: string): Promise<void> {
    const baseUrl = await this.getApiBaseUrl();
    if (!baseUrl) {
      return;
    }
    await this.runAdminMethod('removeRoleFromClient', async () => {
      const rtId = await this.findClientRtId(baseUrl, clientId, clientRoleNotFoundMessage(clientId));
      await this.mutateTolerating([ROLE_NOT_FOUND_CODE], () =>
        this.mutate<IdentityClientRemoveRoleMutationDto, IdentityClientRemoveRoleMutationVariablesDto>(
          IdentityClientRemoveRoleDocumentDto, {rtId, input: {roleName}}));
    }, async () => {
      await firstValueFrom(
        this.httpClient.delete<void>(baseUrl + `clients/${clientId}/roles/${roleName}`, {
          observe: 'response'
        })
      );
    }, {[METHOD_TARGET_NOT_FOUND_CODE]: clientRoleNotFoundMessage(clientId)});
  }

  /**
   * The rtId of a client by client id (`GET clients/{clientId}`, a REST read); an unknown client is an
   * {@link IdentityMethodError} `METHOD_TARGET_NOT_FOUND` with `notFoundMessage` (the text of the replaced REST endpoint),
   * and nothing is written.
   */
  private async findClientRtId(baseUrl: string, clientId: string, notFoundMessage: string): Promise<string> {
    const notFound = (): IdentityMethodError => new IdentityMethodError({
      code: METHOD_TARGET_NOT_FOUND_CODE, message: notFoundMessage, parameters: {}, details: []
    });
    try {
      const response = await firstValueFrom(
        this.httpClient.get<ClientDto | null>(baseUrl + `clients/${encodeURIComponent(clientId)}`, {
          observe: 'response',
          context: new HttpContext().set(MM_CALLER_HANDLED_STATUSES, [404])
        })
      );
      if (!response.body?.rtId) {
        throw notFound();
      }
      return response.body.rtId;
    } catch (error) {
      if (isHttpErrorLike(error) && error.status === 404) {
        throw notFound();
      }
      throw error;
    }
  }

  /**
   * Moves the external logins of `sourceUserName` to `targetUserName` and deletes the source user (AB#8863). Runs the CK
   * method `System.Identity/User.Merge-1` (`runtime.systemIdentityUsers.merge`) on the target user and falls back to
   * `POST users/{targetUserName}/merge` where the method is not available (see {@link runUserMethod}).
   *
   * @param targetUserRtId The target user's rtId (`UserDto.userId`) when the caller has it; without it the method path
   *   reads it once with `GET users/{targetUserName}`.
   * @throws IdentityMethodError on the method path (`SOURCE_USER_NOT_FOUND`, `CANNOT_MERGE_INTO_ITSELF`, `MERGE_FAILED`,
   *   `METHOD_TARGET_NOT_FOUND`, `METHOD_FORBIDDEN`, ...); the `HttpErrorResponse` on the REST path.
   */
  async mergeUsers(targetUserName: string, sourceUserName: string, targetUserRtId?: string): Promise<void> {
    const baseUrl = await this.getApiBaseUrl();
    if (!baseUrl) {
      return;
    }
    const rest = async (): Promise<void> => {
      const request: MergeUsersRequestDto = { sourceUserName };
      await firstValueFrom(
        this.httpClient.post<void>(
          baseUrl + `users/${encodeURIComponent(targetUserName)}/merge`,
          request,
          { observe: 'response' }
        )
      );
    };
    await this.runUserTargetMethod<IdentityUserMergeMutationDto, IdentityUserMergeMutationVariablesDto, void>(
      'mergeUsers', baseUrl, targetUserName, targetUserRtId, IdentityUserMergeDocumentDto,
      rtId => ({ rtId, input: { sourceUserName } }), rest, undefined,
      { sourceUserName, targetNotFoundMessage: `Target user '${targetUserName}' not found.` });
  }

  /**
   * Runs a CK method of `System.Identity/User` on one user (the target, by rtId) through {@link runUserMethod}
   * (AB#8863): the rtId is `userRtId` or read once with `GET users/{userName}`; the mutation runs silently, without the
   * Apollo cache and with `errorPolicy: 'none'`, so a refusal rejects whatever default error policy the host sets.
   *
   * @param variables Builds the mutation variables (typed by `TVariables`, the generated `…MutationVariablesDto`) from
   *   the rtId.
   * @param methodResult What the operation returns when the method ran (the REST path returns what `rest` returns).
   */
  private async runUserTargetMethod<TMutation, TVariables extends { rtId: string }, TResult>(
    operation: IdentityUserMethodOperation,
    baseUrl: string,
    userName: string,
    userRtId: string | undefined,
    mutation: DocumentNode,
    variables: (rtId: string) => TVariables,
    rest: () => Promise<TResult>,
    methodResult: TResult,
    names: IdentityMethodNames = {}
  ): Promise<TResult> {
    return this.runUserMethod(operation, userName, async () => {
      const rtId = userRtId || await this.findUserRtId(baseUrl, userName, names.targetNotFoundMessage);
      await firstValueFrom(this.apollo!.mutate<TMutation, TVariables>({
        mutation,
        variables: variables(rtId),
        fetchPolicy: 'no-cache',
        // Pinned: a host default of 'all' or 'ignore' would resolve a GraphQL error and skip the REST fallback.
        errorPolicy: 'none',
        context: {[OCTO_SILENT_ERRORS]: true}
      }));
      return methodResult;
    }, rest, names);
  }

  /**
   * Sets a new password for a user (administrator reset, AB#8864). Runs the CK method
   * `System.Identity/User.ResetPassword-1` (`runtime.systemIdentityUsers.resetPassword`) on the user, whose rtId is read
   * once with `GET users/{userName}`, and falls back to `POST users/ResetPassword` where the method is not available
   * (see {@link runUserMethod}). The password travels only in the GraphQL variables or the JSON body, never in a URL;
   * the mutation runs with `fetchPolicy: 'no-cache'`, so the Apollo cache never holds it, and with `errorPolicy: 'none'`,
   * so a refusal rejects whatever default error policy the host sets.
   *
   * Difference between the paths: the REST endpoint also sends the user the password-reset e-mail; the method sends no
   * e-mail yet (AB#7775).
   *
   * Refusals: on the method path an {@link IdentityMethodError} (`PASSWORD_POLICY_VIOLATION`, `METHOD_TARGET_NOT_FOUND`
   * for an unknown user, `METHOD_FORBIDDEN`, `SHADOW_USER_PASSWORD_NOT_ALLOWED`, ...), on the REST path the
   * `HttpErrorResponse`. `identityUserFailureOf(error, userName)` reads both the same way (same code, same text).
   *
   * @returns The REST response body, or `null` (method path, or no identity URL configured).
   */
  async resetPassword(userName: string, password: string): Promise<unknown> {
    const baseUrl = await this.getApiBaseUrl();
    if (!baseUrl) {
      return null;
    }
    const rest = async (): Promise<unknown> => {
      const request: ResetUserPasswordRequestDto = { userName, password };
      const response = await firstValueFrom(
        this.httpClient.post<unknown>(baseUrl + 'users/ResetPassword', request, {
          observe: 'response'
        })
      );
      return response.body;
    };
    return this.runUserTargetMethod<IdentityUserResetPasswordMutationDto, IdentityUserResetPasswordMutationVariablesDto, unknown>(
      'resetPassword', baseUrl, userName, undefined, IdentityUserResetPasswordDocumentDto,
      rtId => ({ rtId, input: { newPassword: password } }), rest, null);
  }

  /**
   * The rtId (`userId`) of a user; an unknown user is an {@link IdentityMethodError} `METHOD_TARGET_NOT_FOUND` with
   * `notFoundMessage` (default `User 'x' not found.`, the text of the REST endpoint the method replaces).
   */
  private async findUserRtId(baseUrl: string, userName: string, notFoundMessage?: string): Promise<string> {
    const notFound = (): IdentityMethodError => new IdentityMethodError({
      code: METHOD_TARGET_NOT_FOUND_CODE,
      message: notFoundMessage ?? userNotFoundMessage(userName),
      parameters: {},
      details: []
    });
    try {
      const response = await firstValueFrom(
        this.httpClient.get<UserDto | null>(baseUrl + `users/${encodeURIComponent(userName)}`, {
          observe: 'response',
          context: new HttpContext().set(MM_CALLER_HANDLED_STATUSES, [404])
        })
      );
      if (!response.body?.userId) {
        throw notFound();
      }
      return response.body.userId;
    } catch (error) {
      // Structural check like restFailureOf: the error may come from a second @angular/common copy.
      if (isHttpErrorLike(error) && error.status === 404) {
        throw notFound();
      }
      throw error;
    }
  }

  async getClients(skip: number, take: number): Promise<PagedResultDto<ClientDto> | null> {
    const params = new HttpParams().set('skip', '' + skip.toString()).set('take', '' + take.toString());

    const baseUrl = await this.getApiBaseUrl();
    if (baseUrl) {
      const response = await firstValueFrom(
        this.httpClient.get<PagedResultDto<ClientDto> | null>(baseUrl + 'clients/getPaged', {
          params,
          observe: 'response'
        })
      );
      return response.body;
    }
    return null;
  }

  async getClientDetails(clientId: string): Promise<ClientDto | null> {
    const baseUrl = await this.getApiBaseUrl();
    if (baseUrl) {
      const response = await firstValueFrom(
        this.httpClient.get<ClientDto>(baseUrl + `clients/${clientId}`, {
          observe: 'response'
        })
      );
      return response.body;
    }
    return null;
  }

  /**
   * Creates a client. Runs the CK method `System.Identity/Client.CreateClient-1` (static) and falls back to `POST clients`
   * where the method is not available (AB#10949, see {@link runAdminMethod}). The method is offered through GraphQL only
   * with the identity switch for secret-carrying methods; without it the gateway answers `METHOD_HANDLER_NOT_AVAILABLE` and
   * the call uses REST. The fields map as in the REST facade; an empty `clientSecret` sets no secret.
   *
   * @throws IdentityMethodError on the method path (`CLIENT_ALREADY_EXISTS` `Client with id 'x' already exists.`,
   *   `METHOD_FORBIDDEN` for a secret without `SecretManagement`, ...); the `HttpErrorResponse` on the REST path.
   */
  async createClient(clientDto: ClientDto): Promise<void> {
    const baseUrl = await this.getApiBaseUrl();
    if (!baseUrl) {
      return;
    }
    await this.runAdminMethod('createClient', async () => {
      await this.mutate<IdentityClientCreateClientMutationDto, IdentityClientCreateClientMutationVariablesDto>(
        IdentityClientCreateClientDocumentDto, {input: {...clientInputOf(clientDto), clientId: clientDto.clientId}});
    }, async () => {
      await firstValueFrom(
        this.httpClient.post<void>(baseUrl + 'clients', clientDto, {
          observe: 'response'
        })
      );
    }, {CLIENT_ALREADY_EXISTS: `Client with id '${clientDto.clientId}' already exists.`});
  }

  /**
   * Updates a client. Runs the CK method `System.Identity/Client.UpdateClient-1` on the client (rtId read with
   * `GET clients/{clientId}`) and falls back to `PUT clients/{clientId}` where the method is not available (AB#10949; same
   * secret switch as {@link createClient}). As on REST, a DTO without `allowedScopes` resets them to the defaults.
   *
   * @throws IdentityMethodError on the method path (`METHOD_TARGET_NOT_FOUND` `Client with id 'x' does not exist.`,
   *   `CONCURRENT_CHANGE`, ...); the `HttpErrorResponse` on the REST path.
   */
  async updateClient(clientId: string, clientDto: ClientDto): Promise<void> {
    const baseUrl = await this.getApiBaseUrl();
    if (!baseUrl) {
      return;
    }
    await this.runAdminMethod('updateClient', async () => {
      const rtId = await this.findClientRtId(baseUrl, clientId, clientDoesNotExistMessage(clientId));
      await this.mutate<IdentityClientUpdateClientMutationDto, IdentityClientUpdateClientMutationVariablesDto>(
        IdentityClientUpdateClientDocumentDto,
        {rtId, input: {...clientInputOf(clientDto), allowedScopes: clientDto.allowedScopes ?? []}});
    }, async () => {
      await firstValueFrom(this.httpClient.put<void>(baseUrl + `clients/${clientId}`, clientDto, {
        observe: 'response'
      }));
    }, {
      [METHOD_TARGET_NOT_FOUND_CODE]: clientDoesNotExistMessage(clientId),
      CONCURRENT_CHANGE: CLIENT_CONCURRENT_CHANGE_MESSAGE
    });
  }

  /**
   * Deletes a client. Runs the CK method `System.Identity/Client.DeleteClient-1` on the client (rtId read with
   * `GET clients/{clientId}`) and falls back to `DELETE clients/{clientId}` where the method is not available (AB#10949).
   *
   * @throws IdentityMethodError on the method path (`METHOD_TARGET_NOT_FOUND` `Client with id 'x' does not exist.`, ...);
   *   the `HttpErrorResponse` on the REST path.
   */
  async deleteClient(clientId: string): Promise<void> {
    const baseUrl = await this.getApiBaseUrl();
    if (!baseUrl) {
      return;
    }
    await this.runAdminMethod('deleteClient', async () => {
      const rtId = await this.findClientRtId(baseUrl, clientId, clientDoesNotExistMessage(clientId));
      await this.mutate<IdentityClientDeleteClientMutationDto, IdentityClientDeleteClientMutationVariablesDto>(
        IdentityClientDeleteClientDocumentDto, {rtId});
    }, async () => {
      await firstValueFrom(this.httpClient.delete<void>(baseUrl + `clients/${clientId}`, {
        observe: 'response'
      }));
    }, {[METHOD_TARGET_NOT_FOUND_CODE]: clientDoesNotExistMessage(clientId)});
  }

  // ---- Multi-tenant client mirrors (Epic 3054 #4045) -----------------------

  /**
   * Lists the sub-tenants this `ClientCredentials` client has been
   * auto-provisioned into. Empty array when the client has no mirrors.
   */
  async getClientMirrors(clientId: string): Promise<ClientMirrorDto[]> {
    const baseUrl = await this.getApiBaseUrl();
    if (baseUrl) {
      const response = await firstValueFrom(
        this.httpClient.get<ClientMirrorDto[]>(baseUrl + `clients/${clientId}/mirrors`, {
          observe: 'response'
        })
      );
      return response.body ?? [];
    }
    return [];
  }

  /**
   * Backfill: provisions a flagged client into every existing sub-tenant of the calling tenant. Runs the CK method
   * `System.Identity/Client.ProvisionMirrors-1` on the client and falls back to
   * `POST clients/{clientId}/mirrors/provisionInExistingTenants` where the method is not available (AB#10949).
   *
   * @throws IdentityMethodError on the method path (`AUTO_PROVISION_DISABLED` with the REST text when the client is not
   *   flagged, `BACKFILL_NOT_STARTED`, `METHOD_TARGET_NOT_FOUND`, ...); the `HttpErrorResponse` (`400`) on the REST path.
   */
  async provisionClientInExistingTenants(clientId: string): Promise<ClientMirrorBackfillResponseDto | null> {
    const baseUrl = await this.getApiBaseUrl();
    if (!baseUrl) {
      return null;
    }
    return this.runAdminMethod('provisionClientInExistingTenants', async () => {
      const rtId = await this.findClientRtId(baseUrl, clientId, clientDoesNotExistMessage(clientId));
      const data = await this.mutate<IdentityClientProvisionMirrorsMutationDto, IdentityClientProvisionMirrorsMutationVariablesDto>(
        IdentityClientProvisionMirrorsDocumentDto, {rtId});
      const result = data?.runtime?.systemIdentityClients?.provisionMirrors?.result;
      return result
        ? {
          childTenantsConsidered: result.childTenantsConsidered, newlyProvisioned: result.newlyProvisioned,
          alreadyPresent: result.alreadyPresent
        }
        : null;
    }, async () => {
      const response = await firstValueFrom(
        this.httpClient.post<ClientMirrorBackfillResponseDto>(
          baseUrl + `clients/${clientId}/mirrors/provisionInExistingTenants`,
          null,
          { observe: 'response' }
        )
      );
      return response.body;
    }, clientMirrorMessages(clientId));
  }

  /**
   * Provisions the flagged clients into one specific sub-tenant. Runs the CK method
   * `System.Identity/Client.ProvisionMirrorInTenant-1` on the client and falls back to
   * `POST clients/{clientId}/mirrors/provisionInTenant` where the method is not available (AB#10949).
   *
   * @throws IdentityMethodError on the method path (`AUTO_PROVISION_DISABLED`, `METHOD_FORBIDDEN` for a child tenant
   *   outside the caller's subtree, ...); the `HttpErrorResponse` on the REST path.
   */
  async provisionClientInTenant(clientId: string, childTenantId: string): Promise<ClientMirrorProvisionResponseDto | null> {
    const baseUrl = await this.getApiBaseUrl();
    if (!baseUrl) {
      return null;
    }
    return this.runAdminMethod('provisionClientInTenant', async () => {
      const rtId = await this.findClientRtId(baseUrl, clientId, clientDoesNotExistMessage(clientId));
      const data = await this.mutate<IdentityClientProvisionMirrorInTenantMutationDto,
        IdentityClientProvisionMirrorInTenantMutationVariablesDto>(
        IdentityClientProvisionMirrorInTenantDocumentDto, {rtId, input: {childTenantId}});
      const result = data?.runtime?.systemIdentityClients?.provisionMirrorInTenant?.result;
      return result
        ? {
          flaggedClientsConsidered: result.flaggedClientsConsidered, newlyProvisioned: result.newlyProvisioned,
          alreadyPresent: result.alreadyPresent
        }
        : null;
    }, async () => {
      const params = new HttpParams().set('childTenantId', childTenantId);
      const response = await firstValueFrom(
        this.httpClient.post<ClientMirrorProvisionResponseDto>(
          baseUrl + `clients/${clientId}/mirrors/provisionInTenant`,
          null,
          { params, observe: 'response' }
        )
      );
      return response.body;
    }, clientMirrorMessages(clientId, childTenantId));
  }

  /**
   * Removes a single mirror (drops both the child-side client and the parent's tracking row). Runs the CK method
   * `System.Identity/Client.RemoveMirror-1` on the client and falls back to `DELETE clients/{clientId}/mirrors/{childTenantId}`
   * where the method is not available (AB#10949).
   *
   * @throws IdentityMethodError on the method path (`MIRROR_NOT_FOUND` with the REST text, ...); the `HttpErrorResponse`
   *   on the REST path.
   */
  async unprovisionClientFromTenant(clientId: string, childTenantId: string): Promise<void> {
    const baseUrl = await this.getApiBaseUrl();
    if (!baseUrl) {
      return;
    }
    await this.runAdminMethod('unprovisionClientFromTenant', async () => {
      const rtId = await this.findClientRtId(baseUrl, clientId, clientDoesNotExistMessage(clientId));
      await this.mutate<IdentityClientRemoveMirrorMutationDto, IdentityClientRemoveMirrorMutationVariablesDto>(
        IdentityClientRemoveMirrorDocumentDto, {rtId, input: {childTenantId}});
    }, async () => {
      await firstValueFrom(
        this.httpClient.delete<void>(baseUrl + `clients/${clientId}/mirrors/${childTenantId}`, {
          observe: 'response'
        })
      );
    }, clientMirrorMessages(clientId, childTenantId));
  }

  /**
   * Flips the `AutoProvisionInChildTenants` flag on a client without rewriting the full client object. Flipping
   * `false → true` does NOT auto-backfill — use {@link provisionClientInExistingTenants} for that. Runs the CK method
   * `System.Identity/Client.SetMirrorAutoProvision-1` on the client and falls back to
   * `PATCH clients/{clientId}/autoProvisionInChildTenants` where the method is not available (AB#10949).
   *
   * @throws IdentityMethodError on the method path (`CONCURRENT_CHANGE`, `METHOD_TARGET_NOT_FOUND`, ...); the
   *   `HttpErrorResponse` on the REST path.
   */
  async setClientAutoProvisionInChildTenants(clientId: string, enabled: boolean): Promise<void> {
    const baseUrl = await this.getApiBaseUrl();
    if (!baseUrl) {
      return;
    }
    await this.runAdminMethod('setClientAutoProvisionInChildTenants', async () => {
      const rtId = await this.findClientRtId(baseUrl, clientId, clientDoesNotExistMessage(clientId));
      await this.mutate<IdentityClientSetMirrorAutoProvisionMutationDto, IdentityClientSetMirrorAutoProvisionMutationVariablesDto>(
        IdentityClientSetMirrorAutoProvisionDocumentDto, {rtId, input: {enabled}});
    }, async () => {
      await firstValueFrom(
        this.httpClient.patch<void>(
          baseUrl + `clients/${clientId}/autoProvisionInChildTenants`,
          { enabled },
          { observe: 'response' }
        )
      );
    }, clientMirrorMessages(clientId));
  }

  // ---- Client overlay URIs (AB#4209, deliverable 7) -----------------------

  /**
   * Strips overlay URI entries from every blueprint-managed client of a tenant. Without
   * {@link overlayName} every `overlay:*` source is removed; with it, only `overlay:<name>`.
   * `base` and `api` sourced URIs are always preserved. Destructive — the typical use is
   * producing a template-clean tenant dump; overlays can be re-applied afterwards via the
   * octo-tools `Apply-IdentityOverlay` cmdlet.
   *
   * `tenantId` targets a specific tenant explicitly (e.g. a child tenant being backed up),
   * bypassing the ambient route tenant. Omit it to use the current route tenant.
   *
   * Runs the CK method `System.Identity/Client.CleanOverlayEntries-1` (static) when the target is the current tenant and
   * falls back to `DELETE clients/cleanOverlayEntries` where the method is not available (AB#10949). Another tenant (the
   * child-tenant backup) keeps the REST call unchanged: how a parent administrator runs methods in a child tenant is
   * open (AB#10955).
   *
   * @throws IdentityMethodError on the method path (`INVALID_OVERLAY_NAME` with the REST text, `CONCURRENT_CHANGE`, ...);
   *   the `HttpErrorResponse` on the REST path.
   */
  async cleanOverlayEntries(overlayName?: string, tenantId?: string): Promise<CleanOverlayEntriesResultDto | null> {
    const baseUrl = tenantId
      ? this.getApiBaseUrlForTenant(tenantId)
      : await this.getApiBaseUrl();
    if (!baseUrl) return null;

    const rest = async (): Promise<CleanOverlayEntriesResultDto | null> => {
      let params = new HttpParams();
      if (overlayName) {
        params = params.set('overlayName', overlayName);
      }
      const response = await firstValueFrom(
        this.httpClient.delete<CleanOverlayEntriesResultDto>(baseUrl + 'clients/cleanOverlayEntries', {
          params,
          observe: 'response'
        })
      );
      return response.body;
    };
    return this.runAdminMethod('cleanOverlayEntries', async () => {
      const data = await this.mutate<IdentityClientCleanOverlayEntriesMutationDto,
        IdentityClientCleanOverlayEntriesMutationVariablesDto>(
        IdentityClientCleanOverlayEntriesDocumentDto, {input: overlayName ? {overlayName} : {}});
      const result = data?.runtime?.systemIdentityClients?.cleanOverlayEntries?.result;
      return result
        ? {
          overlayName: result.overlayName ?? null,
          clientsAffected: result.clientsAffected,
          totalEntriesRemoved: result.totalEntriesRemoved,
          clientResults: result.clientResults.map(entry => ({
            clientId: entry.clientId,
            redirectUrisRemoved: entry.redirectUrisRemoved,
            postLogoutRedirectUrisRemoved: entry.postLogoutRedirectUrisRemoved,
            allowedCorsOriginsRemoved: entry.allowedCorsOriginsRemoved
          }))
        }
        : null;
    }, rest, {
      INVALID_OVERLAY_NAME: "overlayName may only contain letters (A-Z, a-z), digits (0-9), and the characters '.', '-', and '_'.",
      CONCURRENT_CHANGE: CLIENT_CONCURRENT_CHANGE_MESSAGE
    }, tenantId);
  }

  async generatePassword(): Promise<GeneratedPasswordDto | null> {
    const params = new HttpParams();

    const baseUrl = await this.getApiBaseUrl();
    if (baseUrl) {
      const r = await firstValueFrom(this.httpClient
        .get<GeneratedPasswordDto>(baseUrl + 'tools/generatePassword', {
          params,
          observe: 'response'
        }));

      return r.body;
    }
    return null;
  }

  // ========================================
  // Role Management
  // ========================================

  async getRoles(skip: number, take: number): Promise<PagedResultDto<RoleDto> | null> {
    const params = new HttpParams().set('skip', '' + skip.toString()).set('take', '' + take.toString());

    const baseUrl = await this.getApiBaseUrl();
    if (baseUrl) {
      const response = await firstValueFrom(
        this.httpClient.get<PagedResultDto<RoleDto> | null>(baseUrl + 'roles/getPaged', {
          params,
          observe: 'response'
        })
      );
      return response.body;
    }
    return null;
  }

  async getRoleDetails(roleName: string): Promise<RoleDto | null> {
    const baseUrl = await this.getApiBaseUrl();
    if (baseUrl) {
      const response = await firstValueFrom(
        this.httpClient.get<RoleDto | null>(baseUrl + `roles/names/${roleName}`, {
          observe: 'response'
        })
      );
      return response.body;
    }
    return null;
  }

  /**
   * Creates a role. Runs the CK method `System.Identity/Role.CreateRole-1` (static) and falls back to `POST roles` where
   * the method is not available (AB#10949, see {@link runAdminMethod}).
   *
   * @throws IdentityMethodError on the method path (`ROLE_ALREADY_EXISTS` with the REST text `Role name 'x' is already
   *   taken.`, `METHOD_VALIDATION_FAILED`, ...); the `HttpErrorResponse` on the REST path.
   */
  async createRole(roleDto: RoleDto): Promise<void> {
    const baseUrl = await this.getApiBaseUrl();
    if (!baseUrl) {
      return;
    }
    await this.runAdminMethod('createRole', async () => {
      await this.mutate<IdentityRoleCreateRoleMutationDto, IdentityRoleCreateRoleMutationVariablesDto>(
        IdentityRoleCreateRoleDocumentDto, {input: {name: roleDto.name}});
    }, async () => {
      await firstValueFrom(
        this.httpClient.post<void>(baseUrl + 'roles', roleDto, {
          observe: 'response'
        })
      );
    }, roleNameMessages(roleDto.name));
  }

  /**
   * Renames a role. Runs the CK method `System.Identity/Role.UpdateRole-1` on the role (its rtId read once with
   * `GET roles/names/{roleName}`) and falls back to `PUT roles/{roleName}` where the method is not available (AB#10949).
   *
   * @throws IdentityMethodError on the method path (`METHOD_TARGET_NOT_FOUND` `Role 'x' not found.`,
   *   `ROLE_ALREADY_EXISTS`, `METHOD_FORBIDDEN` for a built-in role, ...); the `HttpErrorResponse` on the REST path.
   */
  async updateRole(roleName: string, roleDto: RoleDto): Promise<void> {
    const baseUrl = await this.getApiBaseUrl();
    if (!baseUrl) {
      return;
    }
    await this.runAdminMethod('updateRole', async () => {
      const rtId = await this.findRoleRtId(baseUrl, roleName);
      await this.mutate<IdentityRoleUpdateRoleMutationDto, IdentityRoleUpdateRoleMutationVariablesDto>(
        IdentityRoleUpdateRoleDocumentDto, {rtId, input: {name: roleDto.name}});
    }, async () => {
      await firstValueFrom(
        this.httpClient.put<void>(baseUrl + `roles/${roleName}`, roleDto, {
          observe: 'response'
        })
      );
    }, {...roleNameMessages(roleDto.name), [METHOD_TARGET_NOT_FOUND_CODE]: roleNotFoundMessage(roleName)});
  }

  /**
   * Deletes a role. Runs the CK method `System.Identity/Role.DeleteRole-1` on the role (its rtId read once with
   * `GET roles/names/{roleName}`) and falls back to `DELETE roles/{roleName}` where the method is not available
   * (AB#10949).
   *
   * @throws IdentityMethodError on the method path (`METHOD_TARGET_NOT_FOUND`, `METHOD_FORBIDDEN` for a built-in role,
   *   ...); the `HttpErrorResponse` on the REST path.
   */
  async deleteRole(roleName: string): Promise<void> {
    const baseUrl = await this.getApiBaseUrl();
    if (!baseUrl) {
      return;
    }
    await this.runAdminMethod('deleteRole', async () => {
      const rtId = await this.findRoleRtId(baseUrl, roleName);
      await this.mutate<IdentityRoleDeleteRoleMutationDto, IdentityRoleDeleteRoleMutationVariablesDto>(
        IdentityRoleDeleteRoleDocumentDto, {rtId});
    }, async () => {
      await firstValueFrom(
        this.httpClient.delete<void>(baseUrl + `roles/${roleName}`, {
          observe: 'response'
        })
      );
    }, {[METHOD_TARGET_NOT_FOUND_CODE]: roleNotFoundMessage(roleName)});
  }

  /**
   * The rtId of a role by name (`GET roles/names/{roleName}`); an unknown role is an {@link IdentityMethodError}
   * `METHOD_TARGET_NOT_FOUND` with the REST text `Role 'x' not found.` (no toast).
   */
  private async findRoleRtId(baseUrl: string, roleName: string): Promise<string> {
    const notFound = (): IdentityMethodError => new IdentityMethodError({
      code: METHOD_TARGET_NOT_FOUND_CODE, message: roleNotFoundMessage(roleName), parameters: {}, details: []
    });
    try {
      const response = await firstValueFrom(
        this.httpClient.get<RoleDto | null>(baseUrl + `roles/names/${encodeURIComponent(roleName)}`, {
          observe: 'response',
          context: new HttpContext().set(MM_CALLER_HANDLED_STATUSES, [404])
        })
      );
      if (!response.body?.id) {
        throw notFound();
      }
      return response.body.id;
    } catch (error) {
      if (isHttpErrorLike(error) && error.status === 404) {
        throw notFound();
      }
      throw error;
    }
  }

  // ========================================
  // Identity Provider Management
  // ========================================

  async getIdentityProviders(): Promise<IdentityProvidersResult | null> {
    const baseUrl = await this.getApiBaseUrl();
    if (baseUrl) {
      const response = await firstValueFrom(
        this.httpClient.get<IdentityProvidersResult | null>(baseUrl + 'identityproviders', {
          observe: 'response'
        })
      );
      return response.body;
    }
    return null;
  }

  async getIdentityProviderDetails(rtId: string): Promise<IdentityProvidersResult | null> {
    const baseUrl = await this.getApiBaseUrl();
    if (baseUrl) {
      const response = await firstValueFrom(
        this.httpClient.get<IdentityProvidersResult | null>(baseUrl + `identityproviders/${rtId}`, {
          observe: 'response'
        })
      );
      return response.body;
    }
    return null;
  }

  /**
   * Creates an identity provider. Runs the CK method `<Type>IdentityProvider.CreateIdentityProvider-1` (static) on the
   * type of the provider (`dto.$type`) and falls back to `POST identityproviders` where the method is not available
   * (AB#10949, see {@link runAdminMethod}). The method is offered through GraphQL only with the identity switch for
   * secret-carrying methods; without it the gateway answers `METHOD_HANDLER_NOT_AVAILABLE` and the call uses REST. A DTO
   * without a known `$type` uses REST. Returns the stored provider (`GET identityproviders/{rtId}`), as REST does.
   *
   * @throws IdentityMethodError on the method path (`IDENTITY_PROVIDER_ALREADY_EXISTS` `Name must be unique`,
   *   `PARENT_TENANT_NOT_ANCESTOR`, `SECRET_ENCRYPTION_NOT_CONFIGURED`, `METHOD_VALIDATION_FAILED` with the REST name rule,
   *   ...); the `HttpErrorResponse` on the REST path.
   */
  async createIdentityProvider(dto: IdentityProviderDto): Promise<IdentityProviderDto | null> {
    const baseUrl = await this.getApiBaseUrl();
    if (!baseUrl) {
      return null;
    }
    const rest = async (): Promise<IdentityProviderDto | null> => {
      const response = await firstValueFrom(
        this.httpClient.post<IdentityProviderDto>(baseUrl + 'identityproviders', dto, {
          observe: 'response'
        })
      );
      return response.body;
    };
    const method = identityProviderMethodDocument(dto.$type, 'createIdentityProvider');
    if (!method) {
      return rest();
    }
    return this.runAdminMethod('createIdentityProvider', async () => {
      const data = await this.mutate<Record<string, Record<string, Record<string, {result?: string | null} | null>>>>(
        method.document, {input: identityProviderInputOf(dto)});
      const rtId = data?.['runtime']?.[method.root]?.['createIdentityProvider']?.result;
      if (!rtId) {
        return null;
      }
      return (await this.getIdentityProviderDetails(rtId))?.identityProviders?.[0] ?? null;
    }, rest, identityProviderMessages(dto));
  }

  /**
   * Replaces an identity provider. Runs the CK method `<Type>IdentityProvider.UpdateIdentityProvider-1` on the provider,
   * called on the type of the DTO, and falls back to `PUT identityproviders/{rtId}` where the method is not available
   * (AB#10949; same switch as {@link createIdentityProvider}). An omitted or empty `clientSecret` keeps the stored one.
   *
   * @throws IdentityMethodError on the method path (`METHOD_TARGET_NOT_FOUND` for an unknown id or another provider type,
   *   `IDENTITY_PROVIDER_ALREADY_EXISTS`, ...); the `HttpErrorResponse` on the REST path.
   */
  async updateIdentityProvider(rtId: string, dto: IdentityProviderDto): Promise<void> {
    const baseUrl = await this.getApiBaseUrl();
    if (!baseUrl) {
      return;
    }
    const rest = async (): Promise<void> => {
      await firstValueFrom(
        this.httpClient.put<void>(baseUrl + `identityproviders/${rtId}`, dto, {
          observe: 'response'
        })
      );
    };
    const method = identityProviderMethodDocument(dto.$type, 'updateIdentityProvider');
    if (!method) {
      return rest();
    }
    await this.runAdminMethod('updateIdentityProvider', async () => {
      await this.mutate(method.document, {rtId, input: identityProviderInputOf(dto)});
    }, rest, identityProviderMessages(dto, rtId));
  }

  /**
   * Deletes an identity provider. Reads its type with `GET identityproviders/{rtId}` (an unknown id is
   * `METHOD_TARGET_NOT_FOUND`, as REST answers `404`), runs the CK method `<Type>IdentityProvider.DeleteIdentityProvider-1`
   * on it and falls back to `DELETE identityproviders/{rtId}` where the method is not available (AB#10949).
   *
   * @throws IdentityMethodError on the method path; the `HttpErrorResponse` on the REST path.
   */
  async deleteIdentityProvider(rtId: string): Promise<void> {
    const baseUrl = await this.getApiBaseUrl();
    if (!baseUrl) {
      return;
    }
    const notFound = `Identity provider '${rtId}' not found.`;
    await this.runAdminMethod('deleteIdentityProvider', async () => {
      const stored = await this.readCallerHandled404(
        () => this.httpClient.get<IdentityProvidersResult | null>(baseUrl + `identityproviders/${rtId}`, {
          observe: 'response',
          context: new HttpContext().set(MM_CALLER_HANDLED_STATUSES, [404])
        }), notFound);
      const method = identityProviderMethodDocument(stored?.identityProviders?.[0]?.$type, 'deleteIdentityProvider');
      if (!method) {
        throw new IdentityMethodError({code: METHOD_TARGET_NOT_FOUND_CODE, message: notFound, parameters: {}, details: []});
      }
      await this.mutate(method.document, {rtId});
    }, async () => {
      await firstValueFrom(
        this.httpClient.delete<void>(baseUrl + `identityproviders/${rtId}`, {
          observe: 'response'
        })
      );
    }, {[METHOD_TARGET_NOT_FOUND_CODE]: notFound});
  }

  /**
   * Reads one REST resource whose `404` the caller handles (no toast); a `404` (or an empty body) is an
   * {@link IdentityMethodError} `METHOD_TARGET_NOT_FOUND` with `notFoundMessage`, and nothing is written.
   */
  private async readCallerHandled404<T>(
    request: () => Observable<HttpResponse<T | null>>,
    notFoundMessage: string
  ): Promise<T> {
    const notFound = (): IdentityMethodError => new IdentityMethodError({
      code: METHOD_TARGET_NOT_FOUND_CODE, message: notFoundMessage, parameters: {}, details: []
    });
    try {
      const response = await firstValueFrom(request());
      if (!response.body) {
        throw notFound();
      }
      return response.body;
    } catch (error) {
      if (isHttpErrorLike(error) && error.status === 404) {
        throw notFound();
      }
      throw error;
    }
  }

  // ========================================
  // Email Domain Group Rules
  // ========================================

  async getEmailDomainGroupRules(): Promise<EmailDomainGroupRulesResult | null> {
    const baseUrl = await this.getApiBaseUrl();
    if (baseUrl) {
      const response = await firstValueFrom(
        this.httpClient.get<EmailDomainGroupRulesResult | null>(baseUrl + 'emaildomaingrouprules', {
          observe: 'response'
        })
      );
      return response.body;
    }
    return null;
  }

  async getEmailDomainGroupRuleDetails(rtId: string): Promise<EmailDomainGroupRuleDto | null> {
    const baseUrl = await this.getApiBaseUrl();
    if (baseUrl) {
      const response = await firstValueFrom(
        this.httpClient.get<EmailDomainGroupRuleDto | null>(baseUrl + `emaildomaingrouprules/${rtId}`, {
          observe: 'response'
        })
      );
      return response.body;
    }
    return null;
  }

  /**
   * Creates an e-mail domain group rule. Runs the CK method
   * `System.Identity/EmailDomainGroupRule.CreateEmailDomainGroupRule-1` (static) and falls back to
   * `POST emaildomaingrouprules` where the method is not available (AB#10949). Returns the stored rule
   * (`GET emaildomaingrouprules/{rtId}`), as REST does.
   *
   * @throws IdentityMethodError on the method path (`EMAIL_DOMAIN_GROUP_RULE_ALREADY_EXISTS`
   *   `EmailDomainPattern must be unique`, `METHOD_VALIDATION_FAILED`, ...); the `HttpErrorResponse` on the REST path.
   */
  async createEmailDomainGroupRule(dto: EmailDomainGroupRuleDto): Promise<EmailDomainGroupRuleDto | null> {
    const baseUrl = await this.getApiBaseUrl();
    if (!baseUrl) {
      return null;
    }
    return this.runAdminMethod('createEmailDomainGroupRule', async () => {
      const data = await this.mutate<IdentityEmailDomainGroupRuleCreateMutationDto,
        IdentityEmailDomainGroupRuleCreateMutationVariablesDto>(IdentityEmailDomainGroupRuleCreateDocumentDto, {
        input: {
          emailDomainPattern: dto.emailDomainPattern ?? '', targetGroupRtId: dto.targetGroupRtId ?? '',
          description: dto.description
        }
      });
      const rtId = data?.runtime?.systemIdentityEmailDomainGroupRules?.createEmailDomainGroupRule?.result;
      return rtId ? this.getEmailDomainGroupRuleDetails(rtId) : null;
    }, async () => {
      const response = await firstValueFrom(
        this.httpClient.post<EmailDomainGroupRuleDto>(baseUrl + 'emaildomaingrouprules', dto, {
          observe: 'response'
        })
      );
      return response.body;
    }, emailDomainGroupRuleMessages());
  }

  /**
   * Updates an e-mail domain group rule. Runs the CK method
   * `System.Identity/EmailDomainGroupRule.UpdateEmailDomainGroupRule-1` on the rule and falls back to
   * `PUT emaildomaingrouprules/{rtId}` where the method is not available (AB#10949). An omitted description clears it,
   * as on REST.
   *
   * @throws IdentityMethodError on the method path (`METHOD_TARGET_NOT_FOUND`, `EMAIL_DOMAIN_GROUP_RULE_ALREADY_EXISTS`,
   *   ...); the `HttpErrorResponse` on the REST path.
   */
  async updateEmailDomainGroupRule(rtId: string, dto: EmailDomainGroupRuleDto): Promise<void> {
    const baseUrl = await this.getApiBaseUrl();
    if (!baseUrl) {
      return;
    }
    await this.runAdminMethod('updateEmailDomainGroupRule', async () => {
      await this.mutate<IdentityEmailDomainGroupRuleUpdateMutationDto, IdentityEmailDomainGroupRuleUpdateMutationVariablesDto>(
        IdentityEmailDomainGroupRuleUpdateDocumentDto, {
          rtId,
          input: {
            emailDomainPattern: dto.emailDomainPattern ?? '', targetGroupRtId: dto.targetGroupRtId ?? '',
            description: dto.description
          }
        });
    }, async () => {
      await firstValueFrom(
        this.httpClient.put<void>(baseUrl + `emaildomaingrouprules/${rtId}`, dto, {
          observe: 'response'
        })
      );
    }, emailDomainGroupRuleMessages(rtId));
  }

  /**
   * Deletes an e-mail domain group rule. Runs the CK method
   * `System.Identity/EmailDomainGroupRule.DeleteEmailDomainGroupRule-1` on the rule and falls back to
   * `DELETE emaildomaingrouprules/{rtId}` where the method is not available (AB#10949).
   *
   * @throws IdentityMethodError on the method path (`METHOD_TARGET_NOT_FOUND`, ...); the `HttpErrorResponse` on the REST
   *   path.
   */
  async deleteEmailDomainGroupRule(rtId: string): Promise<void> {
    const baseUrl = await this.getApiBaseUrl();
    if (!baseUrl) {
      return;
    }
    await this.runAdminMethod('deleteEmailDomainGroupRule', async () => {
      await this.mutate<IdentityEmailDomainGroupRuleDeleteMutationDto, IdentityEmailDomainGroupRuleDeleteMutationVariablesDto>(
        IdentityEmailDomainGroupRuleDeleteDocumentDto, {rtId});
    }, async () => {
      await firstValueFrom(
        this.httpClient.delete<void>(baseUrl + `emaildomaingrouprules/${rtId}`, {
          observe: 'response'
        })
      );
    }, emailDomainGroupRuleMessages(rtId));
  }

  // ========================================
  // E-mail Identifier Bindings (AB#5125)
  // Admin-managed e-mail→user verified whitelist for the tenant. A whitelisted address is only as
  // trusted per message as its DKIM/DMARC verdict (evaluated on ingest); a message without a valid,
  // aligned DKIM/DMARC pass never authorizes an elevated operation.
  // ========================================

  async getEmailIdentifierBindings(): Promise<EmailIdentifierBindingDto[]> {
    const baseUrl = await this.getApiBaseUrl();
    if (baseUrl) {
      const response = await firstValueFrom(
        this.httpClient.get<EmailIdentifierBindingDto[] | null>(baseUrl + 'emailidentifierbindings', {
          observe: 'response'
        })
      );
      return response.body ?? [];
    }
    return [];
  }

  async createEmailIdentifierBinding(dto: CreateEmailIdentifierBindingDto): Promise<void> {
    const baseUrl = await this.getApiBaseUrl();
    if (baseUrl) {
      await firstValueFrom(
        this.httpClient.post(baseUrl + 'emailidentifierbindings', dto, {
          observe: 'response'
        })
      );
    }
  }

  async deleteEmailIdentifierBinding(email: string): Promise<void> {
    const baseUrl = await this.getApiBaseUrl();
    if (baseUrl) {
      const params = new HttpParams().set('email', email);
      await firstValueFrom(
        this.httpClient.delete(baseUrl + 'emailidentifierbindings', {
          params,
          observe: 'response'
        })
      );
    }
  }

  // ========================================
  // Group Management
  // ========================================

  async getGroups(): Promise<GroupDto[] | null> {
    const baseUrl = await this.getApiBaseUrl();
    if (baseUrl) {
      const response = await firstValueFrom(
        this.httpClient.get<GroupDto[] | null>(baseUrl + 'groups', {
          observe: 'response'
        })
      );
      return response.body;
    }
    return null;
  }

  async getGroupsPaged(skip: number, take: number): Promise<GroupDto[] | null> {
    const params = new HttpParams().set('skip', skip.toString()).set('take', take.toString());
    const baseUrl = await this.getApiBaseUrl();
    if (baseUrl) {
      const response = await firstValueFrom(
        this.httpClient.get<GroupDto[] | null>(baseUrl + 'groups/getPaged', {
          params,
          observe: 'response'
        })
      );
      return response.body;
    }
    return null;
  }

  async getGroupById(rtId: string): Promise<GroupDto | null> {
    const baseUrl = await this.getApiBaseUrl();
    if (baseUrl) {
      const response = await firstValueFrom(
        this.httpClient.get<GroupDto | null>(baseUrl + `groups/${rtId}`, {
          observe: 'response'
        })
      );
      return response.body;
    }
    return null;
  }

  async getGroupByName(groupName: string): Promise<GroupDto | null> {
    const baseUrl = await this.getApiBaseUrl();
    if (baseUrl) {
      const response = await firstValueFrom(
        this.httpClient.get<GroupDto | null>(baseUrl + `groups/names/${encodeURIComponent(groupName)}`, {
          observe: 'response'
        })
      );
      return response.body;
    }
    return null;
  }

  /**
   * Creates a group. Runs the CK method `System.Identity/Group.CreateGroup-1` (`runtime.systemIdentityGroups.createGroup`,
   * the role **ids** resolved to names first) and reads the new group with `GET groups/{rtId}`; falls back to
   * `POST groups` where the method is not available (AB#10949, see {@link runAdminMethod}).
   *
   * @param context Only for the REST path: lets the caller mark statuses it reports itself (`MM_CALLER_HANDLED_STATUSES`),
   *   so the global error interceptor shows no toast for them (method calls never toast).
   * @throws IdentityMethodError on the method path (`GROUP_ALREADY_EXISTS`, `ROLE_NOT_FOUND`, `METHOD_FORBIDDEN` with
   *   `reason` `self-grant` / `role-not-held`, ...), with the texts of the REST endpoint; the `HttpErrorResponse` on the
   *   REST path.
   */
  async createGroup(dto: CreateGroupDto, context?: HttpContext): Promise<GroupDto | null> {
    const baseUrl = await this.getApiBaseUrl();
    if (!baseUrl) {
      return null;
    }
    const roleIds = dto.roleIds ?? [];
    let roleIdByName = new Map<string, string>();
    return this.runAdminMethod('createGroup', async () => {
      const roleNames = await this.roleNamesOf(roleIds);
      roleIdByName = new Map(roleNames.map((name, index) => [name.toLowerCase(), roleIds[index]]));
      const data = await this.mutate<IdentityGroupCreateGroupMutationDto, IdentityGroupCreateGroupMutationVariablesDto>(
        IdentityGroupCreateGroupDocumentDto, {
          input: {
            groupName: dto.groupName,
            groupDescription: dto.groupDescription ?? null,
            roleNames: roleNames.length > 0 ? roleNames : null
          }
        });
      const rtId = data?.runtime?.systemIdentityGroups?.createGroup?.result;
      return rtId ? this.getGroupById(rtId) : null;
    }, async () => {
      const response = await firstValueFrom(
        this.httpClient.post<GroupDto>(baseUrl + 'groups', dto, {
          observe: 'response',
          context
        })
      );
      return response.body;
    }, {
      GROUP_ALREADY_EXISTS: `A group with name '${dto.groupName}' already exists.`,
      ROLE_NOT_FOUND: parameters =>
        `Role with id '${roleIdByName.get((parameters['roleName'] ?? '').toLowerCase()) ?? parameters['roleName'] ?? ''}' not found.`
    });
  }

  /**
   * Updates the name and the description of a group (an omitted description is cleared). Runs the CK method
   * `System.Identity/Group.UpdateGroup-1` and reads the group with `GET groups/{rtId}`; falls back to `PUT groups/{rtId}`
   * where the method is not available (AB#10949, see {@link runAdminMethod}).
   *
   * @param context Only for the REST path (see {@link createGroup}).
   * @throws IdentityMethodError on the method path (`GROUP_ALREADY_EXISTS`, `METHOD_TARGET_NOT_FOUND`, ...); the
   *   `HttpErrorResponse` on the REST path.
   */
  async updateGroup(rtId: string, dto: UpdateGroupDto, context?: HttpContext): Promise<GroupDto | null> {
    const baseUrl = await this.getApiBaseUrl();
    if (!baseUrl) {
      return null;
    }
    return this.runAdminMethod('updateGroup', async () => {
      await this.mutate<IdentityGroupUpdateGroupMutationDto, IdentityGroupUpdateGroupMutationVariablesDto>(
        IdentityGroupUpdateGroupDocumentDto, {
          rtId,
          input: {groupName: dto.groupName, groupDescription: dto.groupDescription ?? null}
        });
      return this.getGroupById(rtId);
    }, async () => {
      const response = await firstValueFrom(
        this.httpClient.put<GroupDto>(baseUrl + `groups/${rtId}`, dto, {
          observe: 'response',
          context
        })
      );
      return response.body;
    }, {
      GROUP_ALREADY_EXISTS: `A group with name '${dto.groupName}' already exists.`,
      [METHOD_TARGET_NOT_FOUND_CODE]: groupNotFoundMessage(rtId)
    });
  }

  /**
   * Deletes a group. Runs the CK method `System.Identity/Group.DeleteGroup-1`; falls back to `DELETE groups/{rtId}` where
   * the method is not available (AB#10949, see {@link runAdminMethod}).
   *
   * @throws IdentityMethodError on the method path (`METHOD_FORBIDDEN` with `reason` `last-administrator`,
   *   `METHOD_TARGET_NOT_FOUND`, ...); the `HttpErrorResponse` on the REST path.
   */
  async deleteGroup(rtId: string): Promise<void> {
    const baseUrl = await this.getApiBaseUrl();
    if (!baseUrl) {
      return;
    }
    await this.runAdminMethod('deleteGroup', async () => {
      await this.mutate<IdentityGroupDeleteGroupMutationDto, IdentityGroupDeleteGroupMutationVariablesDto>(
        IdentityGroupDeleteGroupDocumentDto, {rtId});
    }, async () => {
      await firstValueFrom(
        this.httpClient.delete<void>(baseUrl + `groups/${rtId}`, {
          observe: 'response'
        })
      );
    }, {[METHOD_TARGET_NOT_FOUND_CODE]: groupNotFoundMessage(rtId)});
  }

  async getGroupRoles(rtId: string): Promise<string[] | null> {
    const baseUrl = await this.getApiBaseUrl();
    if (baseUrl) {
      const response = await firstValueFrom(
        this.httpClient.get<string[] | null>(baseUrl + `groups/${rtId}/roles`, {
          observe: 'response'
        })
      );
      return response.body;
    }
    return null;
  }

  /**
   * Replaces the roles of a group. Runs the CK method `System.Identity/Group.SetRoles-1` with the role **names** (the ids
   * resolved first, an unknown id changes nothing); falls back to `PUT groups/{rtId}/roles` (role **ids**) where the
   * method is not available (AB#10949, see {@link runAdminMethod}).
   *
   * @param context Only for the REST path (see {@link createGroup}).
   * @throws IdentityMethodError on the method path (`ROLE_NOT_FOUND`, `METHOD_FORBIDDEN` with `reason` `self-grant` /
   *   `role-not-held` / `last-administrator`, ...); the `HttpErrorResponse` on the REST path.
   */
  async updateGroupRoles(rtId: string, roleIds: string[], context?: HttpContext): Promise<void> {
    const baseUrl = await this.getApiBaseUrl();
    if (!baseUrl) {
      return;
    }
    let roleIdByName = new Map<string, string>();
    await this.runAdminMethod('updateGroupRoles', async () => {
      const roleNames = await this.roleNamesOf(roleIds);
      roleIdByName = new Map(roleNames.map((name, index) => [name.toLowerCase(), roleIds[index]]));
      await this.mutate<IdentityGroupSetRolesMutationDto, IdentityGroupSetRolesMutationVariablesDto>(
        IdentityGroupSetRolesDocumentDto, {rtId, input: {roleNames}});
    }, async () => {
      await firstValueFrom(
        this.httpClient.put<void>(baseUrl + `groups/${rtId}/roles`, roleIds, {
          observe: 'response',
          context
        })
      );
    }, {
      ROLE_NOT_FOUND: parameters =>
        `Role with id '${roleIdByName.get((parameters['roleName'] ?? '').toLowerCase()) ?? parameters['roleName'] ?? ''}' not found.`,
      [METHOD_TARGET_NOT_FOUND_CODE]: groupNotFoundMessage(rtId)
    });
  }

  /**
   * Adds a user (by rtId) to a group. Runs the CK method `System.Identity/Group.AddMember-1` (`memberKind` `USER`); falls
   * back to `PUT groups/{rtId}/members/users/{userId}` where the method is not available (AB#10949). A user who already is
   * a member is a success, as on REST.
   *
   * @param context Only for the REST path (see {@link createGroup}).
   * @throws IdentityMethodError on the method path (`MEMBER_NOT_FOUND`, `METHOD_FORBIDDEN`, ...); the `HttpErrorResponse`
   *   on the REST path.
   */
  async addUserToGroup(rtId: string, userId: string, context?: HttpContext): Promise<void> {
    await this.changeGroupMember('addUserToGroup', rtId, 'USER', userId, `groups/${rtId}/members/users/${userId}`,
      context, {MEMBER_NOT_FOUND: `User '${userId}' not found.`});
  }

  /**
   * Removes a user (by rtId) from a group. Runs the CK method `System.Identity/Group.RemoveMember-1`; falls back to
   * `DELETE groups/{rtId}/members/users/{userId}` where the method is not available (AB#10949). A user who is no member,
   * or no user at all, is a success, as on REST.
   *
   * @param context Only for the REST path (see {@link createGroup}).
   */
  async removeUserFromGroup(rtId: string, userId: string, context?: HttpContext): Promise<void> {
    await this.changeGroupMember('removeUserFromGroup', rtId, 'USER', userId, `groups/${rtId}/members/users/${userId}`,
      context, {}, ['MEMBER_NOT_FOUND']);
  }

  /**
   * Adds a client (by client id) to a group. Runs the CK method `System.Identity/Group.AddMember-1` (`memberKind`
   * `CLIENT`); falls back to `PUT groups/{rtId}/members/clients/{clientId}` where the method is not available
   * (AB#10949). A client that already is a member is a success, as on REST.
   */
  async addClientToGroup(rtId: string, clientId: string): Promise<void> {
    await this.changeGroupMember('addClientToGroup', rtId, 'CLIENT', clientId,
      `groups/${rtId}/members/clients/${clientId}`, undefined, {MEMBER_NOT_FOUND: clientNotFoundMessage(clientId)});
  }

  /**
   * Removes a client (by client id) from a group. Runs the CK method `System.Identity/Group.RemoveMember-1`; falls back
   * to `DELETE groups/{rtId}/members/clients/{clientId}` where the method is not available (AB#10949). A client that is
   * no member is a success, as on REST; an unknown client id is `MEMBER_NOT_FOUND` (an rtId that names nothing is a
   * success, as on REST).
   */
  async removeClientFromGroup(rtId: string, clientId: string): Promise<void> {
    await this.changeGroupMember('removeClientFromGroup', rtId, 'CLIENT', clientId,
      `groups/${rtId}/members/clients/${clientId}`, undefined, {MEMBER_NOT_FOUND: clientNotFoundMessage(clientId)},
      OBJECT_ID_PATTERN.test(clientId.trim()) ? ['MEMBER_NOT_FOUND'] : []);
  }

  /**
   * Adds a group (by rtId) as a child of a group. Runs the CK method `System.Identity/Group.AddChildGroup-1`; falls back
   * to `PUT groups/{rtId}/members/groups/{childGroupId}` where the method is not available (AB#10949). A child that
   * already is a member is a success, as on REST.
   *
   * @param context Only for the REST path (see {@link createGroup}).
   * @throws IdentityMethodError on the method path (`GROUP_CYCLE` with the REST texts, `CHILD_GROUP_NOT_FOUND`, ...); the
   *   `HttpErrorResponse` on the REST path.
   */
  async addGroupToGroup(rtId: string, childGroupId: string, context?: HttpContext): Promise<void> {
    const baseUrl = await this.getApiBaseUrl();
    if (!baseUrl) {
      return;
    }
    await this.runAdminMethod('addGroupToGroup', async () => {
      await this.mutateTolerating(['CHILD_GROUP_ALREADY_IN_GROUP'], () =>
        this.mutate<IdentityGroupAddChildGroupMutationDto, IdentityGroupAddChildGroupMutationVariablesDto>(
          IdentityGroupAddChildGroupDocumentDto, {rtId, input: {childGroupId}}));
    }, async () => {
      await firstValueFrom(
        this.httpClient.put<void>(baseUrl + `groups/${rtId}/members/groups/${childGroupId}`, null, {
          observe: 'response',
          context
        })
      );
    }, {
      CHILD_GROUP_NOT_FOUND: 'Child group not found.',
      GROUP_CYCLE: parameters => parameters['cycle'] === 'self'
        ? 'A group cannot be a member of itself.'
        : 'Adding this group would create a circular reference.',
      [METHOD_TARGET_NOT_FOUND_CODE]: groupNotFoundMessage(rtId)
    });
  }

  /**
   * Removes a child group from a group. Runs the CK method `System.Identity/Group.RemoveChildGroup-1`; falls back to
   * `DELETE groups/{rtId}/members/groups/{childGroupId}` where the method is not available (AB#10949). A child that is no
   * member is a success, as on REST.
   *
   * @param context Only for the REST path (see {@link createGroup}).
   */
  async removeGroupFromGroup(rtId: string, childGroupId: string, context?: HttpContext): Promise<void> {
    const baseUrl = await this.getApiBaseUrl();
    if (!baseUrl) {
      return;
    }
    await this.runAdminMethod('removeGroupFromGroup', async () => {
      await this.mutateTolerating(['CHILD_GROUP_NOT_IN_GROUP'], () =>
        this.mutate<IdentityGroupRemoveChildGroupMutationDto, IdentityGroupRemoveChildGroupMutationVariablesDto>(
          IdentityGroupRemoveChildGroupDocumentDto, {rtId, input: {childGroupId}}));
    }, async () => {
      await firstValueFrom(
        this.httpClient.delete<void>(baseUrl + `groups/${rtId}/members/groups/${childGroupId}`, {
          observe: 'response',
          context
        })
      );
    }, {
      CHILD_GROUP_NOT_FOUND: 'Child group not found.',
      [METHOD_TARGET_NOT_FOUND_CODE]: groupNotFoundMessage(rtId)
    });
  }

  /** Add/remove of a user or client member through `Group.AddMember-1` / `RemoveMember-1` with the REST route as fallback. */
  private async changeGroupMember(
    operation: 'addUserToGroup' | 'removeUserFromGroup' | 'addClientToGroup' | 'removeClientFromGroup',
    rtId: string,
    memberKind: 'USER' | 'CLIENT',
    memberId: string,
    route: string,
    context: HttpContext | undefined,
    messages: IdentityMethodMessages,
    alsoTolerated: string[] = []
  ): Promise<void> {
    const baseUrl = await this.getApiBaseUrl();
    if (!baseUrl) {
      return;
    }
    const adding = operation === 'addUserToGroup' || operation === 'addClientToGroup';
    const kind = memberKind === 'USER' ? SystemIdentityGroupMemberKindDto.UserDto : SystemIdentityGroupMemberKindDto.ClientDto;
    await this.runAdminMethod(operation, async () => {
      await this.mutateTolerating([adding ? 'MEMBER_ALREADY_IN_GROUP' : 'MEMBER_NOT_IN_GROUP', ...alsoTolerated], () =>
        adding
          ? this.mutate<IdentityGroupAddMemberMutationDto, IdentityGroupAddMemberMutationVariablesDto>(
            IdentityGroupAddMemberDocumentDto, {rtId, input: {memberKind: kind, memberId}})
          : this.mutate<IdentityGroupRemoveMemberMutationDto, IdentityGroupRemoveMemberMutationVariablesDto>(
            IdentityGroupRemoveMemberDocumentDto, {rtId, input: {memberKind: kind, memberId}}));
    }, async () => {
      const request = adding
        ? this.httpClient.put<void>(baseUrl + route, null, {observe: 'response', context})
        : this.httpClient.delete<void>(baseUrl + route, {observe: 'response', context});
      await firstValueFrom(request);
    }, {[METHOD_TARGET_NOT_FOUND_CODE]: groupNotFoundMessage(rtId), ...messages});
  }

  /**
   * Runs a mutation and treats the given method error codes as success: the answers the replaced REST endpoint gave as
   * `200` without a change (a member added twice, a non-member removed), so a page sees the same outcome on both paths.
   */
  private async mutateTolerating(codes: readonly string[], run: () => Promise<unknown>): Promise<void> {
    try {
      await run();
    } catch (error) {
      const code = identityMethodErrorOf(error)?.code;
      if (code && codes.includes(code)) {
        return;
      }
      throw error;
    }
  }

  // ========================================
  // Admin Provisioning (via the caller's tenant)
  // Route: {issuer}{currentTenant}/v1/adminProvisioning/{targetTenantId}
  // The tenant gate denies a user token on any route tenant other than the one it was issued for, so the calls go
  // through the current tenant (the system tenant only as the usual fallback without a tenant from the host). Which
  // targets the caller may address (own tenant or a descendant; every tenant for a system-tenant caller) is decided by
  // the backend from the token (AdminProvisioningTargetScopeFilter), not by this route.
  // ========================================

  async getAdminProvisionedUsers(targetTenantId: string): Promise<ExternalTenantUserMappingDto[] | null> {
    const baseUrl = await this.getApiBaseUrl();
    if (baseUrl) {
      const response = await firstValueFrom(
        this.httpClient.get<ExternalTenantUserMappingDto[]>(
          baseUrl + `adminProvisioning/${encodeURIComponent(targetTenantId)}`, {
            observe: 'response'
          })
      );
      return response.body;
    }
    return null;
  }

  /**
   * Provisions the calling user as an administrator of the target tenant. Runs the CK method
   * `System.Identity/ExternalTenantUserMapping.ProvisionCurrentUser-1` (static, in the caller's tenant) and falls back to
   * `POST adminProvisioning/{targetTenantId}/provisionCurrentUser` where the method is not available (AB#10949, see
   * {@link runAdminMethod}).
   *
   * @throws IdentityMethodError on the method path (`TENANT_NOT_FOUND`, `TENANT_INITIALIZING`, `CALLER_NOT_A_USER`,
   *   `HOME_IDENTITY_UNRESOLVED`, ...) with the REST texts; the `HttpErrorResponse` on the REST path.
   */
  async provisionCurrentUser(targetTenantId: string): Promise<ExternalTenantUserMappingDto | null> {
    const baseUrl = await this.getApiBaseUrl();
    if (!baseUrl) {
      return null;
    }
    return this.runAdminMethod('provisionCurrentUser', async () => {
      const data = await this.mutate<IdentityMappingProvisionCurrentUserMutationDto, IdentityMappingProvisionCurrentUserMutationVariablesDto>(
        IdentityMappingProvisionCurrentUserDocumentDto, {input: {targetTenantId}});
      return mappingOf(data?.runtime?.systemIdentityExternalTenantUserMappings?.provisionCurrentUser?.result);
    }, async () => {
      const response = await firstValueFrom(
        this.httpClient.post<ExternalTenantUserMappingDto>(
          baseUrl + `adminProvisioning/${encodeURIComponent(targetTenantId)}/provisionCurrentUser`, null, {
            observe: 'response'
          })
      );
      return response.body;
    }, adminProvisioningMessages(targetTenantId));
  }

  /**
   * Provisions a user of an ancestor tenant as an administrator of the target tenant (with roles). Runs the CK method
   * `System.Identity/ExternalTenantUserMapping.ProvisionAdmin-1` and falls back to `POST adminProvisioning/{targetTenantId}`
   * where the method is not available (AB#10949, see {@link runAdminMethod}).
   *
   * @throws IdentityMethodError on the method path (`MAPPING_ALREADY_EXISTS` with `parameters.existingMappingId`,
   *   `SOURCE_TENANT_NOT_ANCESTOR`, `TENANT_NOT_FOUND`, ...); the `HttpErrorResponse` on the REST path.
   */
  async createAdminProvisioning(targetTenantId: string, dto: CreateExternalTenantUserMappingDto): Promise<ExternalTenantUserMappingDto | null> {
    const baseUrl = await this.getApiBaseUrl();
    if (!baseUrl) {
      return null;
    }
    return this.runAdminMethod('createAdminProvisioning', async () => {
      const data = await this.mutate<IdentityMappingProvisionAdminMutationDto, IdentityMappingProvisionAdminMutationVariablesDto>(
        IdentityMappingProvisionAdminDocumentDto, {
          input: {
            targetTenantId,
            sourceTenantId: dto.sourceTenantId,
            sourceUserId: dto.sourceUserId,
            sourceUserName: dto.sourceUserName,
            roleIds: dto.roleIds ?? null
          }
        });
      return mappingOf(data?.runtime?.systemIdentityExternalTenantUserMappings?.provisionAdmin?.result);
    }, async () => {
      const response = await firstValueFrom(
        this.httpClient.post<ExternalTenantUserMappingDto>(
          baseUrl + `adminProvisioning/${encodeURIComponent(targetTenantId)}`, dto, {
            observe: 'response'
          })
      );
      return response.body;
    }, adminProvisioningMessages(targetTenantId));
  }

  /**
   * Removes an admin provisioning (the mapping) from the target tenant. Runs the CK method
   * `System.Identity/ExternalTenantUserMapping.RemoveAdminProvisioning-1` and falls back to
   * `DELETE adminProvisioning/{targetTenantId}/{mappingRtId}` where the method is not available (AB#10949).
   *
   * @throws IdentityMethodError on the method path (`MAPPING_NOT_FOUND`, `TENANT_NOT_FOUND`, `METHOD_FORBIDDEN`, ...);
   *   the `HttpErrorResponse` on the REST path.
   */
  async deleteAdminProvisioning(targetTenantId: string, mappingRtId: string): Promise<void> {
    const baseUrl = await this.getApiBaseUrl();
    if (!baseUrl) {
      return;
    }
    await this.runAdminMethod('deleteAdminProvisioning', async () => {
      await this.mutate<IdentityMappingRemoveAdminProvisioningMutationDto, IdentityMappingRemoveAdminProvisioningMutationVariablesDto>(
        IdentityMappingRemoveAdminProvisioningDocumentDto, {input: {targetTenantId, mappingRtId}});
    }, async () => {
      await firstValueFrom(
        this.httpClient.delete<void>(
          baseUrl + `adminProvisioning/${encodeURIComponent(targetTenantId)}/${encodeURIComponent(mappingRtId)}`, {
            observe: 'response'
          })
      );
    }, {
      ...adminProvisioningMessages(targetTenantId),
      MAPPING_NOT_FOUND: `Mapping '${mappingRtId}' not found in tenant '${targetTenantId}'.`
    });
  }

  /**
   * Searches provisionable users from the target tenant's ancestor (parent) tenants. Powers the
   * cross-tenant user picker on the Admin Provisioning page. Matches on username or email; an empty
   * search returns the first users. Cross-tenant shadow users (xt_) are excluded server-side.
   */
  async getProvisioningSourceUsers(
    targetTenantId: string, search?: string, take = 20): Promise<ProvisioningSourceUserDto[] | null> {
    const baseUrl = await this.getApiBaseUrl();
    if (baseUrl) {
      let params = new HttpParams().set('take', take.toString());
      if (search) {
        params = params.set('search', search);
      }
      const response = await firstValueFrom(
        this.httpClient.get<ProvisioningSourceUserDto[]>(
          baseUrl + `adminProvisioning/${encodeURIComponent(targetTenantId)}/sourceUsers`, {
            params,
            observe: 'response'
          })
      );
      return response.body;
    }
    return null;
  }

  /**
   * Returns the roles defined in the target tenant, offered as assignable options when creating a
   * cross-tenant user mapping.
   */
  async getProvisioningRoles(targetTenantId: string): Promise<RoleDto[] | null> {
    const baseUrl = await this.getApiBaseUrl();
    if (baseUrl) {
      const response = await firstValueFrom(
        this.httpClient.get<RoleDto[]>(
          baseUrl + `adminProvisioning/${encodeURIComponent(targetTenantId)}/roles`, {
            observe: 'response'
          })
      );
      return response.body;
    }
    return null;
  }

  /**
   * Returns the groups defined in the target tenant, offered as assignable options when creating a
   * cross-tenant user mapping. Assigning a group makes the mapping a GroupMember (group-based role
   * inheritance) — the idiomatic grant, consistent with provisionCurrentUser.
   */
  async getProvisioningGroups(targetTenantId: string): Promise<ProvisioningGroupDto[] | null> {
    const baseUrl = await this.getApiBaseUrl();
    if (baseUrl) {
      const response = await firstValueFrom(
        this.httpClient.get<ProvisioningGroupDto[]>(
          baseUrl + `adminProvisioning/${encodeURIComponent(targetTenantId)}/groups`, {
            observe: 'response'
          })
      );
      return response.body;
    }
    return null;
  }

  /**
   * Creates a cross-tenant user mapping in the target tenant and makes it a member of the given target-tenant groups, so
   * the user inherits the groups' roles. Runs the CK method
   * `System.Identity/ExternalTenantUserMapping.ProvisionAdminWithGroups-1` and falls back to
   * `POST adminProvisioning/{targetTenantId}/withGroups` where the method is not available (AB#10949).
   *
   * @throws IdentityMethodError on the method path (`MAPPING_ALREADY_EXISTS`, `SOURCE_TENANT_NOT_ANCESTOR`,
   *   `TENANT_NOT_FOUND`, ...); the `HttpErrorResponse` on the REST path.
   */
  async createAdminProvisioningWithGroups(
    targetTenantId: string, dto: CreateExternalTenantUserGroupMappingDto): Promise<ExternalTenantUserMappingDto | null> {
    const baseUrl = await this.getApiBaseUrl();
    if (!baseUrl) {
      return null;
    }
    return this.runAdminMethod('createAdminProvisioningWithGroups', async () => {
      const data = await this.mutate<IdentityMappingProvisionAdminWithGroupsMutationDto, IdentityMappingProvisionAdminWithGroupsMutationVariablesDto>(
        IdentityMappingProvisionAdminWithGroupsDocumentDto, {
          input: {
            targetTenantId,
            sourceTenantId: dto.sourceTenantId,
            sourceUserId: dto.sourceUserId,
            sourceUserName: dto.sourceUserName,
            groupIds: dto.groupIds ?? null
          }
        });
      return mappingOf(data?.runtime?.systemIdentityExternalTenantUserMappings?.provisionAdminWithGroups?.result);
    }, async () => {
      const response = await firstValueFrom(
        this.httpClient.post<ExternalTenantUserMappingDto>(
          baseUrl + `adminProvisioning/${encodeURIComponent(targetTenantId)}/withGroups`, dto, {
            observe: 'response'
          })
      );
      return response.body;
    }, adminProvisioningMessages(targetTenantId));
  }

  // ========================================
  // Cross-tenant grants in the current tenant (AB#8427)
  // Route: {issuer}{currentTenant}/v1/externalTenantUserMappings
  // Contract: octo-identity-services/docs/CONCEPT-SIBLING-TENANT-GRANTS.md
  // Every 403 is typed and marked caller-handled (MM_CALLER_HANDLED_STATUSES): the global error
  // interceptor shows no toast for it, the page shows its own message per `kind`. Untyped errors are
  // rethrown with the interceptor's default reporting (see callerHandles403).
  // ========================================

  /**
   * Finds exactly one user of a source tenant (a registry ancestor of the current tenant, or a tenant that
   * permits it) by exact user name or exact e-mail — `POST .../externalTenantUserMappings/sourceUserLookup`
   * (AB#8341). POST, so the identifier never appears in a URL; this service never logs it.
   *
   * @returns The user (no e-mail address), `null` for `404 SourceUserNotFound` — the one answer of every
   *   negative case — and `null` when no identity URL is configured.
   * @throws CrossTenantGrantError `SourceUserLookupRateLimited` (with `retryAfterSeconds` from the body),
   *   `NotAvailable` (404 without problem code: identity service without AB#8341), `Forbidden`.
   * @throws HttpErrorResponse for every other answer (401, validation 400, 5xx).
   */
  async lookupSourceUser(request: SourceUserLookupRequestDto): Promise<SourceUserLookupResultDto | null> {
    const baseUrl = await this.getApiBaseUrl();
    if (!baseUrl) {
      return null;
    }
    const body: SourceUserLookupRequestDto = {sourceTenantId: request.sourceTenantId, identifier: request.identifier};
    try {
      const response = await firstValueFrom(
        this.httpClient.post<SourceUserLookupResultDto>(
          baseUrl + 'externalTenantUserMappings/sourceUserLookup', body,
          {observe: 'response', context: IdentityService.callerHandles403()}));
      return response.body;
    } catch (error) {
      if (isHttpErrorLike(error) && error.status === 404
        && problemCodeOf(error) === CrossTenantGrantProblemCodes.SourceUserNotFound) {
        return null;
      }
      throw IdentityService.crossTenantGrantErrorOr(error, 'lookup');
    }
  }

  /**
   * Grants a user of a source tenant access to the current tenant. Runs the CK method
   * `System.Identity/ExternalTenantUserMapping.CreateMapping-1` (AB#10949, see {@link runAdminMethod}) and falls back to
   * `POST .../externalTenantUserMappings` where the method is not available. `groupIds` (groups of the current tenant,
   * AB#8343) is sent only when set. Take `sourceUserId`/`sourceUserName` from {@link lookupSourceUser}.
   *
   * @returns The stored mapping (`groupNames` filled), or `null` when no identity URL is configured.
   * @throws CrossTenantGrantError on both paths: `SourceTenantNotPermitted`, `UnknownGroup` (with `unknownGroupIds`),
   *   `ExternalTenantUserMappingAlreadyExists` (with `existingMappingId`), `RoleChangeRefused`, `Forbidden`.
   * @throws IdentityMethodError for another method refusal; HttpErrorResponse for every other REST answer.
   */
  async createExternalTenantUserMapping(dto: CreateExternalTenantUserMappingDto): Promise<ExternalTenantUserMappingDto | null> {
    const baseUrl = await this.getApiBaseUrl();
    if (!baseUrl) {
      return null;
    }
    const {groupIds, ...rest} = dto;
    const body: CreateExternalTenantUserMappingDto = groupIds == null ? rest : {...rest, groupIds};
    return this.runCrossTenantGrantMethod('createExternalTenantUserMapping', async () => {
      const data = await this.mutate<IdentityMappingCreateMappingMutationDto, IdentityMappingCreateMappingMutationVariablesDto>(
        IdentityMappingCreateMappingDocumentDto, {
          input: {
            sourceTenantId: dto.sourceTenantId,
            sourceUserId: dto.sourceUserId,
            sourceUserName: dto.sourceUserName,
            roleIds: dto.roleIds ?? null,
            groupIds: groupIds ?? null
          }
        });
      return mappingOf(data?.runtime?.systemIdentityExternalTenantUserMappings?.createMapping?.result);
    }, async () => {
      try {
        const response = await firstValueFrom(
          this.httpClient.post<ExternalTenantUserMappingDto>(
            baseUrl + 'externalTenantUserMappings', body,
            {observe: 'response', context: IdentityService.callerHandles403()}));
        return response.body;
      } catch (error) {
        throw IdentityService.crossTenantGrantErrorOr(error, 'mapping');
      }
    });
  }

  /**
   * Lists the cross-tenant users granted access to the current tenant (source tenant, user, roles, groups)
   * — `GET .../externalTenantUserMappings`. `sourceTenantId` filters by source tenant (the server then
   * ignores `skip`/`take`).
   *
   * @returns The mappings, or `null` when no identity URL is configured.
   * @throws CrossTenantGrantError `Forbidden`; HttpErrorResponse for every other error.
   */
  async getExternalTenantUserMappings(
    options?: {skip?: number; take?: number; sourceTenantId?: string}): Promise<ExternalTenantUserMappingDto[] | null> {
    const baseUrl = await this.getApiBaseUrl();
    if (!baseUrl) {
      return null;
    }
    let params = new HttpParams();
    if (options?.skip != null) {
      params = params.set('skip', options.skip.toString());
    }
    if (options?.take != null) {
      params = params.set('take', options.take.toString());
    }
    if (options?.sourceTenantId) {
      params = params.set('sourceTenantId', options.sourceTenantId);
    }
    try {
      const response = await firstValueFrom(
        this.httpClient.get<ExternalTenantUserMappingDto[]>(
          baseUrl + 'externalTenantUserMappings',
          {params, observe: 'response', context: IdentityService.callerHandles403()}));
      return response.body;
    } catch (error) {
      throw IdentityService.crossTenantGrantErrorOr(error, 'mapping');
    }
  }

  /**
   * Removes a cross-tenant grant of the current tenant. Runs the CK method
   * `System.Identity/ExternalTenantUserMapping.DeleteMapping-1` (AB#10949) and falls back to
   * `DELETE .../externalTenantUserMappings/{rtId}` where the method is not available. The next token exchange of that
   * user into this tenant is refused (AB#8344).
   *
   * @throws CrossTenantGrantError on both paths: `RoleChangeRefused` (e.g. `last-administrator`), `Forbidden`.
   * @throws IdentityMethodError for another method refusal (`METHOD_TARGET_NOT_FOUND` for an unknown mapping id);
   *   HttpErrorResponse for every other REST answer (404 for an unknown mapping id, 401, 5xx).
   */
  async deleteExternalTenantUserMapping(rtId: string): Promise<void> {
    const baseUrl = await this.getApiBaseUrl();
    if (!baseUrl) {
      return;
    }
    await this.runCrossTenantGrantMethod('deleteExternalTenantUserMapping', async () => {
      await this.mutate<IdentityMappingDeleteMappingMutationDto, IdentityMappingDeleteMappingMutationVariablesDto>(
        IdentityMappingDeleteMappingDocumentDto, {rtId});
    }, async () => {
      try {
        await firstValueFrom(
          this.httpClient.delete<void>(
            baseUrl + `externalTenantUserMappings/${encodeURIComponent(rtId)}`,
            {observe: 'response', context: IdentityService.callerHandles403()}));
      } catch (error) {
        throw IdentityService.crossTenantGrantErrorOr(error, 'mapping');
      }
    }, {[METHOD_TARGET_NOT_FOUND_CODE]: `Mapping '${rtId}' not found.`});
  }

  /**
   * {@link runAdminMethod} for the cross-tenant grant writes: the method refusals the REST routes answer with a typed
   * problem become the same {@link CrossTenantGrantError} (AB#10949), so a page branches on `kind` whichever path ran.
   */
  private async runCrossTenantGrantMethod<T>(
    operation: 'createExternalTenantUserMapping' | 'deleteExternalTenantUserMapping',
    method: () => Promise<T>,
    rest: () => Promise<T>,
    messages: IdentityMethodMessages = {}
  ): Promise<T> {
    try {
      return await this.runAdminMethod(operation, method, rest, messages);
    } catch (error) {
      throw error instanceof IdentityMethodError ? crossTenantGrantErrorOfMethod(error) ?? error : error;
    }
  }

  /**
   * Every `403` of these routes becomes a CrossTenantGrantError (`SourceTenantNotPermitted`,
   * `RoleChangeRefused` or `Forbidden`), so the global interceptor's 403 toast is suppressed and the page
   * shows its own message. Other statuses keep the interceptor's default: the problem-shaped 400/404/409/429
   * answers are not toasted by it anyway, and an untyped error is reported exactly as for any request —
   * callers use `MmHttpErrorInterceptor.reportsToUser(error)` to decide whether to show a generic message.
   */
  private static callerHandles403(): HttpContext {
    return new HttpContext().set(MM_CALLER_HANDLED_STATUSES, [403]);
  }

  /** The typed error for documented answers, otherwise the original error unchanged. */
  private static crossTenantGrantErrorOr(error: unknown, route: CrossTenantGrantRoute): unknown {
    return toCrossTenantGrantError(error, route) ?? error;
  }

  // ========================================
  // Cross-tenant grant permissions of the current tenant as a source (AB#8430)
  // Route: {issuer}{currentTenant}/v1/crossTenantGrantPermissions (AB#8345)
  // Contract: octo-identity-services/docs/CONCEPT-SIBLING-TENANT-GRANTS.md §6
  // Concurrency: ETag on GET/PUT, If-Match on PUT (AB#8432, contract §6.1)
  // Typed statuses (400/403/404/412/428) are caller-handled: no global toast, the page shows its own state.
  // ========================================

  /**
   * Reads the target tenants the current tenant permits to look up its users by exact user name or e-mail
   * and grant them access — `GET .../crossTenantGrantPermissions`. Empty = nobody (the default).
   *
   * @returns The list with its version tag (`etag`, `null` when the server sent none), or `null` when no identity URL
   *   is configured. Keep the tag and pass it to {@link setCrossTenantGrantPermissions} as `ifMatch`.
   * @throws CrossTenantGrantPermissionsError `Forbidden` (no administrator of this tenant), `NotAvailable`
   *   (identity service without AB#8345).
   * @throws HttpErrorResponse for every other answer (401, 5xx).
   */
  async getCrossTenantGrantPermissions(): Promise<CrossTenantGrantPermissionsResult | null> {
    const baseUrl = await this.getApiBaseUrl();
    if (!baseUrl) {
      return null;
    }
    try {
      const response = await firstValueFrom(
        this.httpClient.get<CrossTenantGrantPermissionsDto>(
          baseUrl + 'crossTenantGrantPermissions',
          {observe: 'response', context: IdentityService.callerHandlesPermissionErrors()}));
      return {targetTenantIds: response.body?.targetTenantIds ?? [], etag: IdentityService.etagOf(response.headers)};
    } catch (error) {
      throw toCrossTenantGrantPermissionsError(error) ?? error;
    }
  }

  /**
   * Replaces the whole list of target tenants the current tenant permits — `PUT .../crossTenantGrantPermissions`.
   * `[]` permits nobody. A removed tenant's lookups and new grants stop with its next request; its existing grants
   * are refused at the user's next tenant switch.
   *
   * Concurrency (AB#8432, contract §6.1): pass the `etag` of the list the change is based on as `ifMatch`; it is sent
   * as `If-Match` exactly as received. When the list changed in between, the server writes nothing and answers `412`
   * (`CrossTenantGrantPermissionsError` `Conflict`, with the current tag in `currentEtag`). Without `ifMatch` the list
   * is replaced unconditionally (last writer wins) — unless the server requires `If-Match`
   * (`Identity:CrossTenantGrantPermissions:RequireIfMatch`), then it answers `428` (`PreconditionRequired`).
   *
   * @param targetTenantIds The complete new list; `[]` permits nobody.
   * @param ifMatch The `etag` of the list the change is based on (from {@link getCrossTenantGrantPermissions} or the
   *   previous `set`); `null`/omitted sends no `If-Match`.
   * @returns The stored list (trimmed, lower-cased, de-duplicated by the server) with its new `etag`, or `null` when
   *   no identity URL is configured.
   * @throws CrossTenantGrantPermissionsError `Invalid` (with the server's `validationErrors`: own tenant, invalid
   *   characters, too long, too many), `Forbidden`, `NotAvailable`, `Conflict` (412), `PreconditionRequired` (428).
   * @throws HttpErrorResponse for every other answer (401, 5xx).
   */
  async setCrossTenantGrantPermissions(
    targetTenantIds: readonly string[],
    ifMatch?: string | null
  ): Promise<CrossTenantGrantPermissionsResult | null> {
    const baseUrl = await this.getApiBaseUrl();
    if (!baseUrl) {
      return null;
    }
    const body: CrossTenantGrantPermissionsDto = {targetTenantIds: [...targetTenantIds]};
    try {
      const response = await firstValueFrom(
        this.httpClient.put<CrossTenantGrantPermissionsDto>(
          baseUrl + 'crossTenantGrantPermissions', body,
          {
            observe: 'response',
            context: IdentityService.callerHandlesPermissionErrors(),
            headers: ifMatch ? new HttpHeaders({'If-Match': ifMatch}) : undefined
          }));
      return {
        targetTenantIds: response.body?.targetTenantIds ?? body.targetTenantIds,
        etag: IdentityService.etagOf(response.headers)
      };
    } catch (error) {
      throw toCrossTenantGrantPermissionsError(error) ?? error;
    }
  }

  private static etagOf(headers: HttpHeaders | null | undefined): string | null {
    const etag = headers?.get('ETag');
    return etag ? etag : null;
  }

  private static callerHandlesPermissionErrors(): HttpContext {
    return new HttpContext().set(MM_CALLER_HANDLED_STATUSES, CROSS_TENANT_GRANT_PERMISSIONS_TYPED_STATUSES);
  }

  // ========================================
  // Data Permission Management (AB#4972)
  // ========================================

  async getDataPermissions(): Promise<DataPermissionDto[] | null> {
    const baseUrl = await this.getApiBaseUrl();
    if (baseUrl) {
      const response = await firstValueFrom(
        this.httpClient.get<DataPermissionDto[] | null>(baseUrl + 'dataPermissions', {observe: 'response'}));
      return response.body;
    }
    return null;
  }

  /**
   * Creates a data permission. Runs the CK method `System.Identity/DataPermission.CreateDataPermission-1` (static) and
   * falls back to `POST dataPermissions` where the method is not available (AB#10949, see {@link runAdminMethod}).
   *
   * @throws IdentityMethodError on the method path (`DATA_PERMISSION_ALREADY_EXISTS` `Data permission 'x' already
   *   exists.`, `METHOD_VALIDATION_FAILED` `PermissionId is required.`, ...); the `HttpErrorResponse` on the REST path.
   */
  async createDataPermission(dataPermission: DataPermissionDto): Promise<void> {
    const baseUrl = await this.getApiBaseUrl();
    if (!baseUrl) {
      return;
    }
    await this.runAdminMethod('createDataPermission', async () => {
      await this.mutate<IdentityDataPermissionCreateMutationDto, IdentityDataPermissionCreateMutationVariablesDto>(
        IdentityDataPermissionCreateDocumentDto,
        {input: {permissionId: dataPermission.permissionId, description: dataPermission.description}});
    }, async () => {
      await firstValueFrom(
        this.httpClient.post<void>(baseUrl + 'dataPermissions', dataPermission, {observe: 'response'}));
    }, {
      DATA_PERMISSION_ALREADY_EXISTS: `Data permission '${dataPermission.permissionId}' already exists.`,
      METHOD_VALIDATION_FAILED: 'PermissionId is required.'
    });
  }

  /**
   * Deletes a data permission with its policies. Runs the CK method `System.Identity/DataPermission.DeleteDataPermission-1`
   * on the permission (rtId read by permission id through GraphQL) and falls back to `DELETE dataPermissions/{permissionId}`
   * where the method is not available (AB#10949).
   *
   * @throws IdentityMethodError on the method path (`METHOD_TARGET_NOT_FOUND` `Data permission 'x' not found.`,
   *   `METHOD_FORBIDDEN`, ...); the `HttpErrorResponse` on the REST path.
   */
  async deleteDataPermission(permissionId: string): Promise<void> {
    const baseUrl = await this.getApiBaseUrl();
    if (!baseUrl) {
      return;
    }
    await this.runAdminMethod('deleteDataPermission', async () => {
      const rtId = await this.findDataPermissionRtId(permissionId);
      await this.mutate<IdentityDataPermissionDeleteMutationDto, IdentityDataPermissionDeleteMutationVariablesDto>(
        IdentityDataPermissionDeleteDocumentDto, {rtId});
    }, async () => {
      await firstValueFrom(
        this.httpClient.delete<void>(baseUrl + `dataPermissions/${permissionId}`, {observe: 'response'}));
    }, {[METHOD_TARGET_NOT_FOUND_CODE]: dataPermissionNotFoundMessage(permissionId)});
  }

  /**
   * Creates a policy of a data permission and returns its rtId. Runs the CK method
   * `System.Identity/DataPermission.CreatePolicy-1` on the permission and falls back to
   * `POST dataPermissions/{permissionId}/policies` where the method is not available (AB#10949). A scope other than
   * `All`/`OwnedOnly` or a mode other than `Enforce`/`AuditOnly` (not case sensitive) is refused before anything is sent,
   * with the REST text.
   *
   * @throws IdentityMethodError on the method path (`METHOD_VALIDATION_FAILED`, `METHOD_TARGET_NOT_FOUND`,
   *   `METHOD_FORBIDDEN`, ...); the `HttpErrorResponse` on the REST path.
   */
  async createDataPolicy(permissionId: string, dataPolicy: DataPolicyDto): Promise<string | null> {
    const baseUrl = await this.getApiBaseUrl();
    if (!baseUrl) {
      return null;
    }
    return this.runAdminMethod('createDataPolicy', async () => {
      const scope = policyScopeOf(dataPolicy.scope);
      const enforcementMode = enforcementModeOf(dataPolicy.enforcementMode);
      if (!scope || !enforcementMode) {
        throw new IdentityMethodError({
          code: 'METHOD_VALIDATION_FAILED', parameters: {}, details: [],
          // i18n-raw-ok: mirrors the REST endpoint's server message (shown as sent)
          message: 'Scope must be All|OwnedOnly, EnforcementMode must be Enforce|AuditOnly.'
        });
      }
      const rtId = await this.findDataPermissionRtId(permissionId);
      const data = await this.mutate<IdentityDataPermissionCreatePolicyMutationDto,
        IdentityDataPermissionCreatePolicyMutationVariablesDto>(IdentityDataPermissionCreatePolicyDocumentDto, {
        rtId,
        input: {targetCkTypeIds: dataPolicy.targetCkTypeIds, actions: dataPolicy.actions, scope, enforcementMode}
      });
      return data?.runtime?.systemIdentityDataPermissions?.createPolicy?.result ?? null;
    }, async () => {
      const response = await firstValueFrom(
        this.httpClient.post(baseUrl + `dataPermissions/${permissionId}/policies`, dataPolicy,
          {observe: 'response', responseType: 'text'}));
      return response.body;
    }, {
      [METHOD_TARGET_NOT_FOUND_CODE]: dataPermissionNotFoundMessage(permissionId),
      METHOD_VALIDATION_FAILED: 'TargetCkTypeIds must not be empty.'
    });
  }

  /**
   * Deletes a data policy. Runs the CK method `System.Identity/DataPolicy.DeleteDataPolicy-1` on the policy and falls back
   * to `DELETE dataPermissions/policies/{policyRtId}` where the method is not available (AB#10949).
   *
   * @throws IdentityMethodError on the method path (`METHOD_TARGET_NOT_FOUND` `Data policy 'x' not found.`,
   *   `METHOD_FORBIDDEN`, ...); the `HttpErrorResponse` on the REST path.
   */
  async deleteDataPolicy(policyRtId: string): Promise<void> {
    const baseUrl = await this.getApiBaseUrl();
    if (!baseUrl) {
      return;
    }
    await this.runAdminMethod('deleteDataPolicy', async () => {
      await this.mutate<IdentityDataPolicyDeleteMutationDto, IdentityDataPolicyDeleteMutationVariablesDto>(
        IdentityDataPolicyDeleteDocumentDto, {rtId: policyRtId});
    }, async () => {
      await firstValueFrom(
        this.httpClient.delete<void>(baseUrl + `dataPermissions/policies/${policyRtId}`, {observe: 'response'}));
    }, {[METHOD_TARGET_NOT_FOUND_CODE]: dataPolicyNotFoundMessage(policyRtId)});
  }

  /**
   * Switches a data policy between `Enforce` and `AuditOnly`. Runs the CK method
   * `System.Identity/DataPolicy.SetEnforcementMode-1` on the policy and falls back to
   * `PUT dataPermissions/policies/{policyRtId}/enforcementMode` where the method is not available (AB#10949). Another mode
   * is refused before anything is sent, with the REST text.
   *
   * @throws IdentityMethodError on the method path (`METHOD_VALIDATION_FAILED`, `METHOD_TARGET_NOT_FOUND`,
   *   `METHOD_FORBIDDEN`); the `HttpErrorResponse` on the REST path.
   */
  async setDataPolicyEnforcementMode(policyRtId: string, enforcementMode: string): Promise<void> {
    const baseUrl = await this.getApiBaseUrl();
    if (!baseUrl) {
      return;
    }
    await this.runAdminMethod('setDataPolicyEnforcementMode', async () => {
      const mode = enforcementModeOf(enforcementMode);
      if (!mode) {
        throw new IdentityMethodError({
          // i18n-raw-ok: mirrors the REST endpoint's server message (shown as sent)
          code: 'METHOD_VALIDATION_FAILED', message: 'EnforcementMode must be Enforce|AuditOnly.', parameters: {},
          details: []
        });
      }
      await this.mutate<IdentityDataPolicySetEnforcementModeMutationDto,
        IdentityDataPolicySetEnforcementModeMutationVariablesDto>(
        IdentityDataPolicySetEnforcementModeDocumentDto, {rtId: policyRtId, input: {enforcementMode: mode}});
    }, async () => {
      // The endpoint takes a raw JSON string body - Angular would default a plain string to text/plain.
      const headers = new HttpHeaders().set('Content-Type', 'application/json');
      await firstValueFrom(
        this.httpClient.put<void>(baseUrl + `dataPermissions/policies/${policyRtId}/enforcementMode`,
          JSON.stringify(enforcementMode), {headers, observe: 'response'}));
    }, {[METHOD_TARGET_NOT_FOUND_CODE]: dataPolicyNotFoundMessage(policyRtId)});
  }

  /**
   * Grants a data permission to a role (by name). Runs the CK method `System.Identity/DataPermission.GrantToRole-1` on the
   * permission and falls back to `POST dataPermissions/{permissionId}/roles/{roleName}` where the method is not available
   * (AB#10949). A role that already holds the permission is a success, as on REST.
   *
   * @throws IdentityMethodError on the method path (`ROLE_NOT_FOUND` `Role 'x' not found.`, `METHOD_TARGET_NOT_FOUND`,
   *   `METHOD_FORBIDDEN`); the `HttpErrorResponse` on the REST path.
   */
  async grantDataPermissionToRole(permissionId: string, roleName: string): Promise<void> {
    const baseUrl = await this.getApiBaseUrl();
    if (!baseUrl) {
      return;
    }
    await this.runAdminMethod('grantDataPermissionToRole', async () => {
      const rtId = await this.findDataPermissionRtId(permissionId);
      await this.mutateTolerating(['PERMISSION_ALREADY_GRANTED'], () =>
        this.mutate<IdentityDataPermissionGrantToRoleMutationDto, IdentityDataPermissionGrantToRoleMutationVariablesDto>(
          IdentityDataPermissionGrantToRoleDocumentDto, {rtId, input: {roleName}}));
    }, async () => {
      await firstValueFrom(
        this.httpClient.post<void>(baseUrl + `dataPermissions/${permissionId}/roles/${roleName}`, null,
          {observe: 'response'}));
    }, this.dataPermissionRoleMessages(permissionId, roleName));
  }

  /**
   * Revokes a data permission from a role (by name). Runs the CK method `System.Identity/DataPermission.RevokeFromRole-1`
   * on the permission and falls back to `DELETE dataPermissions/{permissionId}/roles/{roleName}` where the method is not
   * available (AB#10949). A role that does not hold the permission is a success, as on REST.
   *
   * @throws IdentityMethodError on the method path (`ROLE_NOT_FOUND`, `METHOD_TARGET_NOT_FOUND`, `METHOD_FORBIDDEN`); the
   *   `HttpErrorResponse` on the REST path.
   */
  async revokeDataPermissionFromRole(permissionId: string, roleName: string): Promise<void> {
    const baseUrl = await this.getApiBaseUrl();
    if (!baseUrl) {
      return;
    }
    await this.runAdminMethod('revokeDataPermissionFromRole', async () => {
      const rtId = await this.findDataPermissionRtId(permissionId);
      await this.mutateTolerating(['PERMISSION_NOT_GRANTED'], () =>
        this.mutate<IdentityDataPermissionRevokeFromRoleMutationDto,
          IdentityDataPermissionRevokeFromRoleMutationVariablesDto>(
          IdentityDataPermissionRevokeFromRoleDocumentDto, {rtId, input: {roleName}}));
    }, async () => {
      await firstValueFrom(
        this.httpClient.delete<void>(baseUrl + `dataPermissions/${permissionId}/roles/${roleName}`,
          {observe: 'response'}));
    }, this.dataPermissionRoleMessages(permissionId, roleName));
  }

  private dataPermissionRoleMessages(permissionId: string, roleName: string): IdentityMethodMessages {
    return {
      [ROLE_NOT_FOUND_CODE]: `Role '${roleName}' not found.`,
      [METHOD_TARGET_NOT_FOUND_CODE]: dataPermissionNotFoundMessage(permissionId)
    };
  }

  /**
   * The rtId of a data permission by permission id (GraphQL read of `System.Identity/DataPermission`); an unknown
   * permission, or one the caller may not read, is an {@link IdentityMethodError} `METHOD_TARGET_NOT_FOUND` with the REST
   * text `Data permission 'x' not found.`, and nothing is written.
   */
  private async findDataPermissionRtId(permissionId: string): Promise<string> {
    const result = await firstValueFrom(this.apollo!.query<IdentityDataPermissionByPermissionIdQueryDto,
      IdentityDataPermissionByPermissionIdQueryVariablesDto>({
      query: IdentityDataPermissionByPermissionIdDocumentDto,
      variables: {
        fieldFilter: [{attributePath: 'permissionId', operator: FieldFilterOperatorsDto.EqualsDto, comparisonValue: permissionId}]
      },
      fetchPolicy: 'no-cache',
      errorPolicy: 'none',
      context: {[OCTO_SILENT_ERRORS]: true}
    }));
    const match = (result.data?.runtime?.systemIdentityDataPermission?.items ?? [])
      .find(item => item?.permissionId === permissionId);
    if (!match?.rtId) {
      throw new IdentityMethodError({
        code: METHOD_TARGET_NOT_FOUND_CODE, message: dataPermissionNotFoundMessage(permissionId), parameters: {},
        details: []
      });
    }
    return String(match.rtId);
  }
}
