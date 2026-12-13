import type * as Types from './globalTypes';

import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type IdentityClientCleanOverlayEntriesMutationVariablesDto = Exact<{
  input: Types.SystemIdentityClientCleanOverlayEntriesMethodInputDto;
}>;


export type IdentityClientCleanOverlayEntriesMutationDto = { runtime: { systemIdentityClients: { cleanOverlayEntries: { invocationId: string, result: { overlayName: string | null, clientsAffected: number, totalEntriesRemoved: number, clientResults: Array<{ clientId: string, redirectUrisRemoved: number, postLogoutRedirectUrisRemoved: number, allowedCorsOriginsRemoved: number }> } | null } | null } | null } | null };

export const IdentityClientCleanOverlayEntriesDocumentDto = gql`
    mutation identityClientCleanOverlayEntries($input: SystemIdentityClientCleanOverlayEntriesMethodInput!) {
  runtime {
    systemIdentityClients {
      cleanOverlayEntries(input: $input) {
        invocationId
        result {
          overlayName
          clientsAffected
          totalEntriesRemoved
          clientResults {
            clientId
            redirectUrisRemoved
            postLogoutRedirectUrisRemoved
            allowedCorsOriginsRemoved
          }
        }
      }
    }
  }
}
    `;

  @Injectable({
    providedIn: 'root'
  })
  export class IdentityClientCleanOverlayEntriesDtoGQL extends Apollo.Mutation<IdentityClientCleanOverlayEntriesMutationDto, IdentityClientCleanOverlayEntriesMutationVariablesDto> {
    document = IdentityClientCleanOverlayEntriesDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }