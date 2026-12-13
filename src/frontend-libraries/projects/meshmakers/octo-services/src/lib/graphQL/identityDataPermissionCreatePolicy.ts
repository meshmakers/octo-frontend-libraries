import type * as Types from './globalTypes';

import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type IdentityDataPermissionCreatePolicyMutationVariablesDto = Exact<{
  rtId: any;
  input: Types.SystemIdentityDataPermissionCreatePolicyMethodInputDto;
}>;


export type IdentityDataPermissionCreatePolicyMutationDto = { runtime: { systemIdentityDataPermissions: { createPolicy: { invocationId: string, result: string | null } | null } | null } | null };

export const IdentityDataPermissionCreatePolicyDocumentDto = gql`
    mutation identityDataPermissionCreatePolicy($rtId: OctoObjectId!, $input: SystemIdentityDataPermissionCreatePolicyMethodInput!) {
  runtime {
    systemIdentityDataPermissions {
      createPolicy(rtId: $rtId, input: $input) {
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
  export class IdentityDataPermissionCreatePolicyDtoGQL extends Apollo.Mutation<IdentityDataPermissionCreatePolicyMutationDto, IdentityDataPermissionCreatePolicyMutationVariablesDto> {
    document = IdentityDataPermissionCreatePolicyDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }