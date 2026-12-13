import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type IdentityClientDeleteClientMutationVariablesDto = Exact<{
  rtId: any;
}>;


export type IdentityClientDeleteClientMutationDto = { runtime: { systemIdentityClients: { deleteClient: { invocationId: string } | null } | null } | null };

export const IdentityClientDeleteClientDocumentDto = gql`
    mutation identityClientDeleteClient($rtId: OctoObjectId!) {
  runtime {
    systemIdentityClients {
      deleteClient(rtId: $rtId) {
        invocationId
      }
    }
  }
}
    `;

  @Injectable({
    providedIn: 'root'
  })
  export class IdentityClientDeleteClientDtoGQL extends Apollo.Mutation<IdentityClientDeleteClientMutationDto, IdentityClientDeleteClientMutationVariablesDto> {
    document = IdentityClientDeleteClientDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }