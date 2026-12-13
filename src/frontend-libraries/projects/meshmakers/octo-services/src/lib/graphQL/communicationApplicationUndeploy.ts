import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type CommunicationApplicationUndeployMutationVariablesDto = Exact<{
  rtId: any;
}>;


export type CommunicationApplicationUndeployMutationDto = { runtime: { systemCommunicationApplications: { undeploy: { invocationId: string } | null } | null } | null };

export const CommunicationApplicationUndeployDocumentDto = gql`
    mutation communicationApplicationUndeploy($rtId: OctoObjectId!) {
  runtime {
    systemCommunicationApplications {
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
  export class CommunicationApplicationUndeployDtoGQL extends Apollo.Mutation<CommunicationApplicationUndeployMutationDto, CommunicationApplicationUndeployMutationVariablesDto> {
    document = CommunicationApplicationUndeployDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }