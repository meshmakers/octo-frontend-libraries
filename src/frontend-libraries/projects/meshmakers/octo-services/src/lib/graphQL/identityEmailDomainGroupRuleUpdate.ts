import type * as Types from './globalTypes';

import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type IdentityEmailDomainGroupRuleUpdateMutationVariablesDto = Exact<{
  rtId: any;
  input: Types.SystemIdentityEmailDomainGroupRuleUpdateEmailDomainGroupRuleMethodInputDto;
}>;


export type IdentityEmailDomainGroupRuleUpdateMutationDto = { runtime: { systemIdentityEmailDomainGroupRules: { updateEmailDomainGroupRule: { invocationId: string } | null } | null } | null };

export const IdentityEmailDomainGroupRuleUpdateDocumentDto = gql`
    mutation identityEmailDomainGroupRuleUpdate($rtId: OctoObjectId!, $input: SystemIdentityEmailDomainGroupRuleUpdateEmailDomainGroupRuleMethodInput!) {
  runtime {
    systemIdentityEmailDomainGroupRules {
      updateEmailDomainGroupRule(rtId: $rtId, input: $input) {
        invocationId
      }
    }
  }
}
    `;

  @Injectable({
    providedIn: 'root'
  })
  export class IdentityEmailDomainGroupRuleUpdateDtoGQL extends Apollo.Mutation<IdentityEmailDomainGroupRuleUpdateMutationDto, IdentityEmailDomainGroupRuleUpdateMutationVariablesDto> {
    document = IdentityEmailDomainGroupRuleUpdateDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }