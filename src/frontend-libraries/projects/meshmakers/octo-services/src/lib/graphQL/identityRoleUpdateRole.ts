import type * as Types from './globalTypes';

import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type IdentityRoleUpdateRoleMutationVariablesDto = Exact<{
  rtId: any;
  input: Types.SystemIdentityRoleUpdateRoleMethodInputDto;
}>;


export type IdentityRoleUpdateRoleMutationDto = { runtime: { systemIdentityRoles: { updateRole: { invocationId: string } | null } | null } | null };

export const IdentityRoleUpdateRoleDocumentDto = gql`
    mutation identityRoleUpdateRole($rtId: OctoObjectId!, $input: SystemIdentityRoleUpdateRoleMethodInput!) {
  runtime {
    systemIdentityRoles {
      updateRole(rtId: $rtId, input: $input) {
        invocationId
      }
    }
  }
}
    `;

  @Injectable({
    providedIn: 'root'
  })
  export class IdentityRoleUpdateRoleDtoGQL extends Apollo.Mutation<IdentityRoleUpdateRoleMutationDto, IdentityRoleUpdateRoleMutationVariablesDto> {
    document = IdentityRoleUpdateRoleDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }