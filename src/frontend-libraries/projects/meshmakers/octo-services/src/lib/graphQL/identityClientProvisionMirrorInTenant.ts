import type * as Types from './globalTypes';

import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type IdentityClientProvisionMirrorInTenantMutationVariablesDto = Exact<{
  rtId: any;
  input: Types.SystemIdentityClientProvisionMirrorInTenantMethodInputDto;
}>;


export type IdentityClientProvisionMirrorInTenantMutationDto = { runtime: { systemIdentityClients: { provisionMirrorInTenant: { invocationId: string, result: { flaggedClientsConsidered: number, newlyProvisioned: number, alreadyPresent: number } | null } | null } | null } | null };

export const IdentityClientProvisionMirrorInTenantDocumentDto = gql`
    mutation identityClientProvisionMirrorInTenant($rtId: OctoObjectId!, $input: SystemIdentityClientProvisionMirrorInTenantMethodInput!) {
  runtime {
    systemIdentityClients {
      provisionMirrorInTenant(rtId: $rtId, input: $input) {
        invocationId
        result {
          flaggedClientsConsidered
          newlyProvisioned
          alreadyPresent
        }
      }
    }
  }
}
    `;

  @Injectable({
    providedIn: 'root'
  })
  export class IdentityClientProvisionMirrorInTenantDtoGQL extends Apollo.Mutation<IdentityClientProvisionMirrorInTenantMutationDto, IdentityClientProvisionMirrorInTenantMutationVariablesDto> {
    document = IdentityClientProvisionMirrorInTenantDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }