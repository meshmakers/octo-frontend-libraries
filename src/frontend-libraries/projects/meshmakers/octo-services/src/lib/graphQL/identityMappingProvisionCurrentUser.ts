import type * as Types from './globalTypes';

import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type IdentityMappingProvisionCurrentUserMutationVariablesDto = Exact<{
  input: Types.SystemIdentityExternalTenantUserMappingProvisionCurrentUserMethodInputDto;
}>;


export type IdentityMappingProvisionCurrentUserMutationDto = { runtime: { systemIdentityExternalTenantUserMappings: { provisionCurrentUser: { invocationId: string, result: { mappingRtId: string, sourceTenantId: string, sourceUserId: string, sourceUserName: string, roleIds: Array<string>, groupNames: Array<string>, outcome: string | null } | null } | null } | null } | null };

export const IdentityMappingProvisionCurrentUserDocumentDto = gql`
    mutation identityMappingProvisionCurrentUser($input: SystemIdentityExternalTenantUserMappingProvisionCurrentUserMethodInput!) {
  runtime {
    systemIdentityExternalTenantUserMappings {
      provisionCurrentUser(input: $input) {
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
  export class IdentityMappingProvisionCurrentUserDtoGQL extends Apollo.Mutation<IdentityMappingProvisionCurrentUserMutationDto, IdentityMappingProvisionCurrentUserMutationVariablesDto> {
    document = IdentityMappingProvisionCurrentUserDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }