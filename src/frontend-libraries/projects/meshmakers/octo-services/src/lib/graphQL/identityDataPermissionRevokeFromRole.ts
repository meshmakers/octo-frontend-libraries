import type * as Types from './globalTypes';

import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type IdentityDataPermissionRevokeFromRoleMutationVariablesDto = Exact<{
  rtId: any;
  input: Types.SystemIdentityDataPermissionRevokeFromRoleMethodInputDto;
}>;


export type IdentityDataPermissionRevokeFromRoleMutationDto = { runtime: { systemIdentityDataPermissions: { revokeFromRole: { invocationId: string } | null } | null } | null };

export const IdentityDataPermissionRevokeFromRoleDocumentDto = gql`
    mutation identityDataPermissionRevokeFromRole($rtId: OctoObjectId!, $input: SystemIdentityDataPermissionRevokeFromRoleMethodInput!) {
  runtime {
    systemIdentityDataPermissions {
      revokeFromRole(rtId: $rtId, input: $input) {
        invocationId
      }
    }
  }
}
    `;

  @Injectable({
    providedIn: 'root'
  })
  export class IdentityDataPermissionRevokeFromRoleDtoGQL extends Apollo.Mutation<IdentityDataPermissionRevokeFromRoleMutationDto, IdentityDataPermissionRevokeFromRoleMutationVariablesDto> {
    document = IdentityDataPermissionRevokeFromRoleDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }