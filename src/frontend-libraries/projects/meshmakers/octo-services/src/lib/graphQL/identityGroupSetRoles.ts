import type * as Types from './globalTypes';

import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type IdentityGroupSetRolesMutationVariablesDto = Exact<{
  rtId: any;
  input: Types.SystemIdentityGroupSetRolesMethodInputDto;
}>;


export type IdentityGroupSetRolesMutationDto = { runtime: { systemIdentityGroups: { setRoles: { invocationId: string } | null } | null } | null };

export const IdentityGroupSetRolesDocumentDto = gql`
    mutation identityGroupSetRoles($rtId: OctoObjectId!, $input: SystemIdentityGroupSetRolesMethodInput!) {
  runtime {
    systemIdentityGroups {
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
  export class IdentityGroupSetRolesDtoGQL extends Apollo.Mutation<IdentityGroupSetRolesMutationDto, IdentityGroupSetRolesMutationVariablesDto> {
    document = IdentityGroupSetRolesDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }