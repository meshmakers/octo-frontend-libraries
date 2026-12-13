import type * as Types from './globalTypes';

import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type IdentityRoleCreateRoleMutationVariablesDto = Exact<{
  input: Types.SystemIdentityRoleCreateRoleMethodInputDto;
}>;


export type IdentityRoleCreateRoleMutationDto = { runtime: { systemIdentityRoles: { createRole: { invocationId: string, result: string | null } | null } | null } | null };

export const IdentityRoleCreateRoleDocumentDto = gql`
    mutation identityRoleCreateRole($input: SystemIdentityRoleCreateRoleMethodInput!) {
  runtime {
    systemIdentityRoles {
      createRole(input: $input) {
        invocationId
        result
      }
    }
  }
}
    `;

  @Injectable({
    providedIn: 'root'
  })
  export class IdentityRoleCreateRoleDtoGQL extends Apollo.Mutation<IdentityRoleCreateRoleMutationDto, IdentityRoleCreateRoleMutationVariablesDto> {
    document = IdentityRoleCreateRoleDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }