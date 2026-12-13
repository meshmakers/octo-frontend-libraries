import type * as Types from './globalTypes';

import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type IdentityMappingProvisionAdminMutationVariablesDto = Exact<{
  input: Types.SystemIdentityExternalTenantUserMappingProvisionAdminMethodInputDto;
}>;


export type IdentityMappingProvisionAdminMutationDto = { runtime: { systemIdentityExternalTenantUserMappings: { provisionAdmin: { invocationId: string, result: { mappingRtId: string, sourceTenantId: string, sourceUserId: string, sourceUserName: string, roleIds: Array<string>, groupNames: Array<string>, outcome: string | null } | null } | null } | null } | null };

export const IdentityMappingProvisionAdminDocumentDto = gql`
    mutation identityMappingProvisionAdmin($input: SystemIdentityExternalTenantUserMappingProvisionAdminMethodInput!) {
  runtime {
    systemIdentityExternalTenantUserMappings {
      provisionAdmin(input: $input) {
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
  export class IdentityMappingProvisionAdminDtoGQL extends Apollo.Mutation<IdentityMappingProvisionAdminMutationDto, IdentityMappingProvisionAdminMutationVariablesDto> {
    document = IdentityMappingProvisionAdminDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }