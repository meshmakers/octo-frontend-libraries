import type * as Types from './globalTypes';

import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type IdentityClientSetMirrorAutoProvisionMutationVariablesDto = Exact<{
  rtId: any;
  input: Types.SystemIdentityClientSetMirrorAutoProvisionMethodInputDto;
}>;


export type IdentityClientSetMirrorAutoProvisionMutationDto = { runtime: { systemIdentityClients: { setMirrorAutoProvision: { invocationId: string } | null } | null } | null };

export const IdentityClientSetMirrorAutoProvisionDocumentDto = gql`
    mutation identityClientSetMirrorAutoProvision($rtId: OctoObjectId!, $input: SystemIdentityClientSetMirrorAutoProvisionMethodInput!) {
  runtime {
    systemIdentityClients {
      setMirrorAutoProvision(rtId: $rtId, input: $input) {
        invocationId
      }
    }
  }
}
    `;

  @Injectable({
    providedIn: 'root'
  })
  export class IdentityClientSetMirrorAutoProvisionDtoGQL extends Apollo.Mutation<IdentityClientSetMirrorAutoProvisionMutationDto, IdentityClientSetMirrorAutoProvisionMutationVariablesDto> {
    document = IdentityClientSetMirrorAutoProvisionDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }