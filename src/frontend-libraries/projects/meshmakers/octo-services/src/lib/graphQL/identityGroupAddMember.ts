import type * as Types from './globalTypes';

import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type IdentityGroupAddMemberMutationVariablesDto = Exact<{
  rtId: any;
  input: Types.SystemIdentityGroupAddMemberMethodInputDto;
}>;


export type IdentityGroupAddMemberMutationDto = { runtime: { systemIdentityGroups: { addMember: { invocationId: string } | null } | null } | null };

export const IdentityGroupAddMemberDocumentDto = gql`
    mutation identityGroupAddMember($rtId: OctoObjectId!, $input: SystemIdentityGroupAddMemberMethodInput!) {
  runtime {
    systemIdentityGroups {
      addMember(rtId: $rtId, input: $input) {
        invocationId
      }
    }
  }
}
    `;

  @Injectable({
    providedIn: 'root'
  })
  export class IdentityGroupAddMemberDtoGQL extends Apollo.Mutation<IdentityGroupAddMemberMutationDto, IdentityGroupAddMemberMutationVariablesDto> {
    document = IdentityGroupAddMemberDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }