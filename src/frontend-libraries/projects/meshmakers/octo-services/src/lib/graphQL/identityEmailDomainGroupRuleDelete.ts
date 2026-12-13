import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type IdentityEmailDomainGroupRuleDeleteMutationVariablesDto = Exact<{
  rtId: any;
}>;


export type IdentityEmailDomainGroupRuleDeleteMutationDto = { runtime: { systemIdentityEmailDomainGroupRules: { deleteEmailDomainGroupRule: { invocationId: string } | null } | null } | null };

export const IdentityEmailDomainGroupRuleDeleteDocumentDto = gql`
    mutation identityEmailDomainGroupRuleDelete($rtId: OctoObjectId!) {
  runtime {
    systemIdentityEmailDomainGroupRules {
      deleteEmailDomainGroupRule(rtId: $rtId) {
        invocationId
      }
    }
  }
}
    `;

  @Injectable({
    providedIn: 'root'
  })
  export class IdentityEmailDomainGroupRuleDeleteDtoGQL extends Apollo.Mutation<IdentityEmailDomainGroupRuleDeleteMutationDto, IdentityEmailDomainGroupRuleDeleteMutationVariablesDto> {
    document = IdentityEmailDomainGroupRuleDeleteDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }