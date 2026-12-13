import type * as Types from './globalTypes';

import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type IdentityGroupRemoveChildGroupMutationVariablesDto = Exact<{
  rtId: any;
  input: Types.SystemIdentityGroupRemoveChildGroupMethodInputDto;
}>;


export type IdentityGroupRemoveChildGroupMutationDto = { runtime: { systemIdentityGroups: { removeChildGroup: { invocationId: string } | null } | null } | null };

export const IdentityGroupRemoveChildGroupDocumentDto = gql`
    mutation identityGroupRemoveChildGroup($rtId: OctoObjectId!, $input: SystemIdentityGroupRemoveChildGroupMethodInput!) {
  runtime {
    systemIdentityGroups {
      removeChildGroup(rtId: $rtId, input: $input) {
        invocationId
      }
    }
  }
}
    `;

  @Injectable({
    providedIn: 'root'
  })
  export class IdentityGroupRemoveChildGroupDtoGQL extends Apollo.Mutation<IdentityGroupRemoveChildGroupMutationDto, IdentityGroupRemoveChildGroupMutationVariablesDto> {
    document = IdentityGroupRemoveChildGroupDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }