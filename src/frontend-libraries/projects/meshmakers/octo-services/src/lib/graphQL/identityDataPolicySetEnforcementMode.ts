import type * as Types from './globalTypes';

import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type IdentityDataPolicySetEnforcementModeMutationVariablesDto = Exact<{
  rtId: any;
  input: Types.SystemIdentityDataPolicySetEnforcementModeMethodInputDto;
}>;


export type IdentityDataPolicySetEnforcementModeMutationDto = { runtime: { systemIdentityDataPolicys: { setEnforcementMode: { invocationId: string } | null } | null } | null };

export const IdentityDataPolicySetEnforcementModeDocumentDto = gql`
    mutation identityDataPolicySetEnforcementMode($rtId: OctoObjectId!, $input: SystemIdentityDataPolicySetEnforcementModeMethodInput!) {
  runtime {
    systemIdentityDataPolicys {
      setEnforcementMode(rtId: $rtId, input: $input) {
        invocationId
      }
    }
  }
}
    `;

  @Injectable({
    providedIn: 'root'
  })
  export class IdentityDataPolicySetEnforcementModeDtoGQL extends Apollo.Mutation<IdentityDataPolicySetEnforcementModeMutationDto, IdentityDataPolicySetEnforcementModeMutationVariablesDto> {
    document = IdentityDataPolicySetEnforcementModeDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }