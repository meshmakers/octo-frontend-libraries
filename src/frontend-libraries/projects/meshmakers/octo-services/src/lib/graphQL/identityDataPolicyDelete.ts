import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type IdentityDataPolicyDeleteMutationVariablesDto = Exact<{
  rtId: any;
}>;


export type IdentityDataPolicyDeleteMutationDto = { runtime: { systemIdentityDataPolicys: { deleteDataPolicy: { invocationId: string } | null } | null } | null };

export const IdentityDataPolicyDeleteDocumentDto = gql`
    mutation identityDataPolicyDelete($rtId: OctoObjectId!) {
  runtime {
    systemIdentityDataPolicys {
      deleteDataPolicy(rtId: $rtId) {
        invocationId
      }
    }
  }
}
    `;

  @Injectable({
    providedIn: 'root'
  })
  export class IdentityDataPolicyDeleteDtoGQL extends Apollo.Mutation<IdentityDataPolicyDeleteMutationDto, IdentityDataPolicyDeleteMutationVariablesDto> {
    document = IdentityDataPolicyDeleteDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }