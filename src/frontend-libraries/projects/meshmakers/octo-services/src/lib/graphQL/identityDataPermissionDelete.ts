import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type IdentityDataPermissionDeleteMutationVariablesDto = Exact<{
  rtId: any;
}>;


export type IdentityDataPermissionDeleteMutationDto = { runtime: { systemIdentityDataPermissions: { deleteDataPermission: { invocationId: string } | null } | null } | null };

export const IdentityDataPermissionDeleteDocumentDto = gql`
    mutation identityDataPermissionDelete($rtId: OctoObjectId!) {
  runtime {
    systemIdentityDataPermissions {
      deleteDataPermission(rtId: $rtId) {
        invocationId
      }
    }
  }
}
    `;

  @Injectable({
    providedIn: 'root'
  })
  export class IdentityDataPermissionDeleteDtoGQL extends Apollo.Mutation<IdentityDataPermissionDeleteMutationDto, IdentityDataPermissionDeleteMutationVariablesDto> {
    document = IdentityDataPermissionDeleteDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }