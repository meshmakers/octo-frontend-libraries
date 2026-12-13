import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type IdentityMappingDeleteMappingMutationVariablesDto = Exact<{
  rtId: any;
}>;


export type IdentityMappingDeleteMappingMutationDto = { runtime: { systemIdentityExternalTenantUserMappings: { deleteMapping: { invocationId: string } | null } | null } | null };

export const IdentityMappingDeleteMappingDocumentDto = gql`
    mutation identityMappingDeleteMapping($rtId: OctoObjectId!) {
  runtime {
    systemIdentityExternalTenantUserMappings {
      deleteMapping(rtId: $rtId) {
        invocationId
      }
    }
  }
}
    `;

  @Injectable({
    providedIn: 'root'
  })
  export class IdentityMappingDeleteMappingDtoGQL extends Apollo.Mutation<IdentityMappingDeleteMappingMutationDto, IdentityMappingDeleteMappingMutationVariablesDto> {
    document = IdentityMappingDeleteMappingDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }