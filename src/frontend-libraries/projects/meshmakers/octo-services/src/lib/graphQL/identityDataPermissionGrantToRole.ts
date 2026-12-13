import type * as Types from './globalTypes';

import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type IdentityDataPermissionGrantToRoleMutationVariablesDto = Exact<{
  rtId: any;
  input: Types.SystemIdentityDataPermissionGrantToRoleMethodInputDto;
}>;


export type IdentityDataPermissionGrantToRoleMutationDto = { runtime: { systemIdentityDataPermissions: { grantToRole: { invocationId: string } | null } | null } | null };

export const IdentityDataPermissionGrantToRoleDocumentDto = gql`
    mutation identityDataPermissionGrantToRole($rtId: OctoObjectId!, $input: SystemIdentityDataPermissionGrantToRoleMethodInput!) {
  runtime {
    systemIdentityDataPermissions {
      grantToRole(rtId: $rtId, input: $input) {
        invocationId
      }
    }
  }
}
    `;

  @Injectable({
    providedIn: 'root'
  })
  export class IdentityDataPermissionGrantToRoleDtoGQL extends Apollo.Mutation<IdentityDataPermissionGrantToRoleMutationDto, IdentityDataPermissionGrantToRoleMutationVariablesDto> {
    document = IdentityDataPermissionGrantToRoleDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }