import type * as Types from './globalTypes';

import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type IdentityGroupAddChildGroupMutationVariablesDto = Exact<{
  rtId: any;
  input: Types.SystemIdentityGroupAddChildGroupMethodInputDto;
}>;


export type IdentityGroupAddChildGroupMutationDto = { runtime: { systemIdentityGroups: { addChildGroup: { invocationId: string } | null } | null } | null };

export const IdentityGroupAddChildGroupDocumentDto = gql`
    mutation identityGroupAddChildGroup($rtId: OctoObjectId!, $input: SystemIdentityGroupAddChildGroupMethodInput!) {
  runtime {
    systemIdentityGroups {
      addChildGroup(rtId: $rtId, input: $input) {
        invocationId
      }
    }
  }
}
    `;

  @Injectable({
    providedIn: 'root'
  })
  export class IdentityGroupAddChildGroupDtoGQL extends Apollo.Mutation<IdentityGroupAddChildGroupMutationDto, IdentityGroupAddChildGroupMutationVariablesDto> {
    document = IdentityGroupAddChildGroupDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }