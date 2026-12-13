import type * as Types from './globalTypes';

import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type IdentityMappingProvisionAdminWithGroupsMutationVariablesDto = Exact<{
  input: Types.SystemIdentityExternalTenantUserMappingProvisionAdminWithGroupsMethodInputDto;
}>;


export type IdentityMappingProvisionAdminWithGroupsMutationDto = { runtime: { systemIdentityExternalTenantUserMappings: { provisionAdminWithGroups: { invocationId: string, result: { mappingRtId: string, sourceTenantId: string, sourceUserId: string, sourceUserName: string, roleIds: Array<string>, groupNames: Array<string>, outcome: string | null } | null } | null } | null } | null };

export const IdentityMappingProvisionAdminWithGroupsDocumentDto = gql`
    mutation identityMappingProvisionAdminWithGroups($input: SystemIdentityExternalTenantUserMappingProvisionAdminWithGroupsMethodInput!) {
  runtime {
    systemIdentityExternalTenantUserMappings {
      provisionAdminWithGroups(input: $input) {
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
  export class IdentityMappingProvisionAdminWithGroupsDtoGQL extends Apollo.Mutation<IdentityMappingProvisionAdminWithGroupsMutationDto, IdentityMappingProvisionAdminWithGroupsMutationVariablesDto> {
    document = IdentityMappingProvisionAdminWithGroupsDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }