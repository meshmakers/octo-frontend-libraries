import type * as Types from './globalTypes';

import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type IdentityClientSetRolesMutationVariablesDto = Exact<{
  rtId: any;
  input: Types.SystemIdentityClientSetRolesMethodInputDto;
}>;


export type IdentityClientSetRolesMutationDto = { runtime: { systemIdentityClients: { setRoles: { invocationId: string } | null } | null } | null };

export const IdentityClientSetRolesDocumentDto = gql`
    mutation identityClientSetRoles($rtId: OctoObjectId!, $input: SystemIdentityClientSetRolesMethodInput!) {
  runtime {
    systemIdentityClients {
      setRoles(rtId: $rtId, input: $input) {
        invocationId
      }
    }
  }
}
    `;

  @Injectable({
    providedIn: 'root'
  })
  export class IdentityClientSetRolesDtoGQL extends Apollo.Mutation<IdentityClientSetRolesMutationDto, IdentityClientSetRolesMutationVariablesDto> {
    document = IdentityClientSetRolesDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }