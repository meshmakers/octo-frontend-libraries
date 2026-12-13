import type * as Types from './globalTypes';

import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type IdentityDataPermissionCreateMutationVariablesDto = Exact<{
  input: Types.SystemIdentityDataPermissionCreateDataPermissionMethodInputDto;
}>;


export type IdentityDataPermissionCreateMutationDto = { runtime: { systemIdentityDataPermissions: { createDataPermission: { invocationId: string, result: string | null } | null } | null } | null };

export const IdentityDataPermissionCreateDocumentDto = gql`
    mutation identityDataPermissionCreate($input: SystemIdentityDataPermissionCreateDataPermissionMethodInput!) {
  runtime {
    systemIdentityDataPermissions {
      createDataPermission(input: $input) {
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
  export class IdentityDataPermissionCreateDtoGQL extends Apollo.Mutation<IdentityDataPermissionCreateMutationDto, IdentityDataPermissionCreateMutationVariablesDto> {
    document = IdentityDataPermissionCreateDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }