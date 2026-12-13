import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type CommunicationDataFlowDeployMutationVariablesDto = Exact<{
  rtId: any;
}>;


export type CommunicationDataFlowDeployMutationDto = { runtime: { systemCommunicationDataFlows: { deploy: { invocationId: string } | null } | null } | null };

export const CommunicationDataFlowDeployDocumentDto = gql`
    mutation communicationDataFlowDeploy($rtId: OctoObjectId!) {
  runtime {
    systemCommunicationDataFlows {
      deploy(rtId: $rtId) {
        invocationId
      }
    }
  }
}
    `;

  @Injectable({
    providedIn: 'root'
  })
  export class CommunicationDataFlowDeployDtoGQL extends Apollo.Mutation<CommunicationDataFlowDeployMutationDto, CommunicationDataFlowDeployMutationVariablesDto> {
    document = CommunicationDataFlowDeployDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }