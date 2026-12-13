import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type IdentityRoleDeleteRoleMutationVariablesDto = Exact<{
  rtId: any;
}>;


export type IdentityRoleDeleteRoleMutationDto = { runtime: { systemIdentityRoles: { deleteRole: { invocationId: string } | null } | null } | null };

export const IdentityRoleDeleteRoleDocumentDto = gql`
    mutation identityRoleDeleteRole($rtId: OctoObjectId!) {
  runtime {
    systemIdentityRoles {
      deleteRole(rtId: $rtId) {
        invocationId
      }
    }
  }
}
    `;

  @Injectable({
    providedIn: 'root'
  })
  export class IdentityRoleDeleteRoleDtoGQL extends Apollo.Mutation<IdentityRoleDeleteRoleMutationDto, IdentityRoleDeleteRoleMutationVariablesDto> {
    document = IdentityRoleDeleteRoleDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }