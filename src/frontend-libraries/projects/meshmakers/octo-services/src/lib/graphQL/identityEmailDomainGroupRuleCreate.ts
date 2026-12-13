import type * as Types from './globalTypes';

import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type IdentityEmailDomainGroupRuleCreateMutationVariablesDto = Exact<{
  input: Types.SystemIdentityEmailDomainGroupRuleCreateEmailDomainGroupRuleMethodInputDto;
}>;


export type IdentityEmailDomainGroupRuleCreateMutationDto = { runtime: { systemIdentityEmailDomainGroupRules: { createEmailDomainGroupRule: { invocationId: string, result: string | null } | null } | null } | null };

export const IdentityEmailDomainGroupRuleCreateDocumentDto = gql`
    mutation identityEmailDomainGroupRuleCreate($input: SystemIdentityEmailDomainGroupRuleCreateEmailDomainGroupRuleMethodInput!) {
  runtime {
    systemIdentityEmailDomainGroupRules {
      createEmailDomainGroupRule(input: $input) {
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
  export class IdentityEmailDomainGroupRuleCreateDtoGQL extends Apollo.Mutation<IdentityEmailDomainGroupRuleCreateMutationDto, IdentityEmailDomainGroupRuleCreateMutationVariablesDto> {
    document = IdentityEmailDomainGroupRuleCreateDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }