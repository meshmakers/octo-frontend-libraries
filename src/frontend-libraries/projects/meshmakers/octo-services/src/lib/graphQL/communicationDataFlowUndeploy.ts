import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type CommunicationDataFlowUndeployMutationVariablesDto = Exact<{
  rtId: any;
}>;


export type CommunicationDataFlowUndeployMutationDto = { runtime: { systemCommunicationDataFlows: { undeploy: { invocationId: string } | null } | null } | null };

export const CommunicationDataFlowUndeployDocumentDto = gql`
    mutation communicationDataFlowUndeploy($rtId: OctoObjectId!) {
  runtime {
    systemCommunicationDataFlows {
      undeploy(rtId: $rtId) {
        invocationId
      }
    }
  }
}
    `;

  @Injectable({
    providedIn: 'root'
  })
  export class CommunicationDataFlowUndeployDtoGQL extends Apollo.Mutation<CommunicationDataFlowUndeployMutationDto, CommunicationDataFlowUndeployMutationVariablesDto> {
    document = CommunicationDataFlowUndeployDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }