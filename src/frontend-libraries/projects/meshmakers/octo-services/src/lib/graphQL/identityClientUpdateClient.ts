import type * as Types from './globalTypes';

import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type IdentityClientUpdateClientMutationVariablesDto = Exact<{
  rtId: any;
  input: Types.SystemIdentityClientUpdateClientMethodInputDto;
}>;


export type IdentityClientUpdateClientMutationDto = { runtime: { systemIdentityClients: { updateClient: { invocationId: string } | null } | null } | null };

export const IdentityClientUpdateClientDocumentDto = gql`
    mutation identityClientUpdateClient($rtId: OctoObjectId!, $input: SystemIdentityClientUpdateClientMethodInput!) {
  runtime {
    systemIdentityClients {
      updateClient(rtId: $rtId, input: $input) {
        invocationId
      }
    }
  }
}
    `;

  @Injectable({
    providedIn: 'root'
  })
  export class IdentityClientUpdateClientDtoGQL extends Apollo.Mutation<IdentityClientUpdateClientMutationDto, IdentityClientUpdateClientMutationVariablesDto> {
    document = IdentityClientUpdateClientDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }