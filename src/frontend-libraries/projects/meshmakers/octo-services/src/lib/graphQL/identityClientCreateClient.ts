import type * as Types from './globalTypes';

import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type IdentityClientCreateClientMutationVariablesDto = Exact<{
  input: Types.SystemIdentityClientCreateClientMethodInputDto;
}>;


export type IdentityClientCreateClientMutationDto = { runtime: { systemIdentityClients: { createClient: { invocationId: string, result: string | null } | null } | null } | null };

export const IdentityClientCreateClientDocumentDto = gql`
    mutation identityClientCreateClient($input: SystemIdentityClientCreateClientMethodInput!) {
  runtime {
    systemIdentityClients {
      createClient(input: $input) {
        invocationId
        result
      }
    }
  }
}
    `;

  @Injectable({
    providedIn: 'root'
  })
  export class IdentityClientCreateClientDtoGQL extends Apollo.Mutation<IdentityClientCreateClientMutationDto, IdentityClientCreateClientMutationVariablesDto> {
    document = IdentityClientCreateClientDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }