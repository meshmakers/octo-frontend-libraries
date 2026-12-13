import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type IdentityGroupDeleteGroupMutationVariablesDto = Exact<{
  rtId: any;
}>;


export type IdentityGroupDeleteGroupMutationDto = { runtime: { systemIdentityGroups: { deleteGroup: { invocationId: string } | null } | null } | null };

export const IdentityGroupDeleteGroupDocumentDto = gql`
    mutation identityGroupDeleteGroup($rtId: OctoObjectId!) {
  runtime {
    systemIdentityGroups {
      deleteGroup(rtId: $rtId) {
        invocationId
      }
    }
  }
}
    `;

  @Injectable({
    providedIn: 'root'
  })
  export class IdentityGroupDeleteGroupDtoGQL extends Apollo.Mutation<IdentityGroupDeleteGroupMutationDto, IdentityGroupDeleteGroupMutationVariablesDto> {
    document = IdentityGroupDeleteGroupDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }