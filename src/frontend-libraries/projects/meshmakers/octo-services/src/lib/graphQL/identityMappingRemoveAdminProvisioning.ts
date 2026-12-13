import type * as Types from './globalTypes';

import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type IdentityMappingRemoveAdminProvisioningMutationVariablesDto = Exact<{
  input: Types.SystemIdentityExternalTenantUserMappingRemoveAdminProvisioningMethodInputDto;
}>;


export type IdentityMappingRemoveAdminProvisioningMutationDto = { runtime: { systemIdentityExternalTenantUserMappings: { removeAdminProvisioning: { invocationId: string } | null } | null } | null };

export const IdentityMappingRemoveAdminProvisioningDocumentDto = gql`
    mutation identityMappingRemoveAdminProvisioning($input: SystemIdentityExternalTenantUserMappingRemoveAdminProvisioningMethodInput!) {
  runtime {
    systemIdentityExternalTenantUserMappings {
      removeAdminProvisioning(input: $input) {
        invocationId
      }
    }
  }
}
    `;

  @Injectable({
    providedIn: 'root'
  })
  export class IdentityMappingRemoveAdminProvisioningDtoGQL extends Apollo.Mutation<IdentityMappingRemoveAdminProvisioningMutationDto, IdentityMappingRemoveAdminProvisioningMutationVariablesDto> {
    document = IdentityMappingRemoveAdminProvisioningDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }