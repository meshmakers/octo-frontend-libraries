import type * as Types from './globalTypes';

import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type IdentityGroupCreateGroupMutationVariablesDto = Exact<{
  input: Types.SystemIdentityGroupCreateGroupMethodInputDto;
}>;


export type IdentityGroupCreateGroupMutationDto = { runtime: { systemIdentityGroups: { createGroup: { invocationId: string, result: string | null } | null } | null } | null };

export const IdentityGroupCreateGroupDocumentDto = gql`
    mutation identityGroupCreateGroup($input: SystemIdentityGroupCreateGroupMethodInput!) {
  runtime {
    systemIdentityGroups {
      createGroup(input: $input) {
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
  export class IdentityGroupCreateGroupDtoGQL extends Apollo.Mutation<IdentityGroupCreateGroupMutationDto, IdentityGroupCreateGroupMutationVariablesDto> {
    document = IdentityGroupCreateGroupDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }