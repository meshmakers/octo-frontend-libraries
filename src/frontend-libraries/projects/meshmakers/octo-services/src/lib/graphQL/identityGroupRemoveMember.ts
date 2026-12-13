import type * as Types from './globalTypes';

import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type IdentityGroupRemoveMemberMutationVariablesDto = Exact<{
  rtId: any;
  input: Types.SystemIdentityGroupRemoveMemberMethodInputDto;
}>;


export type IdentityGroupRemoveMemberMutationDto = { runtime: { systemIdentityGroups: { removeMember: { invocationId: string } | null } | null } | null };

export const IdentityGroupRemoveMemberDocumentDto = gql`
    mutation identityGroupRemoveMember($rtId: OctoObjectId!, $input: SystemIdentityGroupRemoveMemberMethodInput!) {
  runtime {
    systemIdentityGroups {
      removeMember(rtId: $rtId, input: $input) {
        invocationId
      }
    }
  }
}
    `;

  @Injectable({
    providedIn: 'root'
  })
  export class IdentityGroupRemoveMemberDtoGQL extends Apollo.Mutation<IdentityGroupRemoveMemberMutationDto, IdentityGroupRemoveMemberMutationVariablesDto> {
    document = IdentityGroupRemoveMemberDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }