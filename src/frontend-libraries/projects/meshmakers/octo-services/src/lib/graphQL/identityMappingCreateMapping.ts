import type * as Types from './globalTypes';

import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type IdentityMappingCreateMappingMutationVariablesDto = Exact<{
  input: Types.SystemIdentityExternalTenantUserMappingCreateMappingMethodInputDto;
}>;


export type IdentityMappingCreateMappingMutationDto = { runtime: { systemIdentityExternalTenantUserMappings: { createMapping: { invocationId: string, result: { mappingRtId: string, sourceTenantId: string, sourceUserId: string, sourceUserName: string, roleIds: Array<string>, groupNames: Array<string>, outcome: string | null } | null } | null } | null } | null };

export const IdentityMappingCreateMappingDocumentDto = gql`
    mutation identityMappingCreateMapping($input: SystemIdentityExternalTenantUserMappingCreateMappingMethodInput!) {
  runtime {
    systemIdentityExternalTenantUserMappings {
      createMapping(input: $input) {
        invocationId
        result {
          mappingRtId
          sourceTenantId
          sourceUserId
          sourceUserName
          roleIds
          groupNames
          outcome
        }
      }
    }
  }
}
    `;

  @Injectable({
    providedIn: 'root'
  })
  export class IdentityMappingCreateMappingDtoGQL extends Apollo.Mutation<IdentityMappingCreateMappingMutationDto, IdentityMappingCreateMappingMutationVariablesDto> {
    document = IdentityMappingCreateMappingDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }