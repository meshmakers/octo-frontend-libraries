import type * as Types from './globalTypes';

import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type IdentityClientRemoveMirrorMutationVariablesDto = Exact<{
  rtId: any;
  input: Types.SystemIdentityClientRemoveMirrorMethodInputDto;
}>;


export type IdentityClientRemoveMirrorMutationDto = { runtime: { systemIdentityClients: { removeMirror: { invocationId: string } | null } | null } | null };

export const IdentityClientRemoveMirrorDocumentDto = gql`
    mutation identityClientRemoveMirror($rtId: OctoObjectId!, $input: SystemIdentityClientRemoveMirrorMethodInput!) {
  runtime {
    systemIdentityClients {
      removeMirror(rtId: $rtId, input: $input) {
        invocationId
      }
    }
  }
}
    `;

  @Injectable({
    providedIn: 'root'
  })
  export class IdentityClientRemoveMirrorDtoGQL extends Apollo.Mutation<IdentityClientRemoveMirrorMutationDto, IdentityClientRemoveMirrorMutationVariablesDto> {
    document = IdentityClientRemoveMirrorDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }