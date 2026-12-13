import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type CommunicationAdapterPoolDeployMutationVariablesDto = Exact<{
  rtId: any;
}>;


export type CommunicationAdapterPoolDeployMutationDto = { runtime: { systemCommunicationAdapterPools: { deploy: { invocationId: string, result: { warning: string | null } | null } | null } | null } | null };

export const CommunicationAdapterPoolDeployDocumentDto = gql`
    mutation communicationAdapterPoolDeploy($rtId: OctoObjectId!) {
  runtime {
    systemCommunicationAdapterPools {
      deploy(rtId: $rtId) {
        invocationId
        result {
          warning
        }
      }
    }
  }
}
    `;

  @Injectable({
    providedIn: 'root'
  })
  export class CommunicationAdapterPoolDeployDtoGQL extends Apollo.Mutation<CommunicationAdapterPoolDeployMutationDto, CommunicationAdapterPoolDeployMutationVariablesDto> {
    document = CommunicationAdapterPoolDeployDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }