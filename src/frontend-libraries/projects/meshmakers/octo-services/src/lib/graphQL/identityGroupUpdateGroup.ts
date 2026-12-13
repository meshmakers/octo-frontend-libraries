import type * as Types from './globalTypes';

import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type IdentityGroupUpdateGroupMutationVariablesDto = Exact<{
  rtId: any;
  input: Types.SystemIdentityGroupUpdateGroupMethodInputDto;
}>;


export type IdentityGroupUpdateGroupMutationDto = { runtime: { systemIdentityGroups: { updateGroup: { invocationId: string } | null } | null } | null };

export const IdentityGroupUpdateGroupDocumentDto = gql`
    mutation identityGroupUpdateGroup($rtId: OctoObjectId!, $input: SystemIdentityGroupUpdateGroupMethodInput!) {
  runtime {
    systemIdentityGroups {
      updateGroup(rtId: $rtId, input: $input) {
        invocationId
      }
    }
  }
}
    `;

  @Injectable({
    providedIn: 'root'
  })
  export class IdentityGroupUpdateGroupDtoGQL extends Apollo.Mutation<IdentityGroupUpdateGroupMutationDto, IdentityGroupUpdateGroupMutationVariablesDto> {
    document = IdentityGroupUpdateGroupDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }