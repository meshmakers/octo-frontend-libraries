import type * as Types from './globalTypes';

import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type IdentityClientRemoveRoleMutationVariablesDto = Exact<{
  rtId: any;
  input: Types.SystemIdentityClientRemoveRoleMethodInputDto;
}>;


export type IdentityClientRemoveRoleMutationDto = { runtime: { systemIdentityClients: { removeRole: { invocationId: string } | null } | null } | null };

export const IdentityClientRemoveRoleDocumentDto = gql`
    mutation identityClientRemoveRole($rtId: OctoObjectId!, $input: SystemIdentityClientRemoveRoleMethodInput!) {
  runtime {
    systemIdentityClients {
      removeRole(rtId: $rtId, input: $input) {
        invocationId
      }
    }
  }
}
    `;

  @Injectable({
    providedIn: 'root'
  })
  export class IdentityClientRemoveRoleDtoGQL extends Apollo.Mutation<IdentityClientRemoveRoleMutationDto, IdentityClientRemoveRoleMutationVariablesDto> {
    document = IdentityClientRemoveRoleDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }