import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type IdentityClientProvisionMirrorsMutationVariablesDto = Exact<{
  rtId: any;
}>;


export type IdentityClientProvisionMirrorsMutationDto = { runtime: { systemIdentityClients: { provisionMirrors: { invocationId: string, result: { childTenantsConsidered: number, newlyProvisioned: number, alreadyPresent: number } | null } | null } | null } | null };

export const IdentityClientProvisionMirrorsDocumentDto = gql`
    mutation identityClientProvisionMirrors($rtId: OctoObjectId!) {
  runtime {
    systemIdentityClients {
      provisionMirrors(rtId: $rtId) {
        invocationId
        result {
          childTenantsConsidered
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
  export class IdentityClientProvisionMirrorsDtoGQL extends Apollo.Mutation<IdentityClientProvisionMirrorsMutationDto, IdentityClientProvisionMirrorsMutationVariablesDto> {
    document = IdentityClientProvisionMirrorsDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }