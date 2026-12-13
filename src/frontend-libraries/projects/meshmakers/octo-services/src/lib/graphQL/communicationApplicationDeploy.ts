import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type CommunicationApplicationDeployMutationVariablesDto = Exact<{
  rtId: any;
}>;


export type CommunicationApplicationDeployMutationDto = { runtime: { systemCommunicationApplications: { deploy: { invocationId: string, result: { warning: string | null } | null } | null } | null } | null };

export const CommunicationApplicationDeployDocumentDto = gql`
    mutation communicationApplicationDeploy($rtId: OctoObjectId!) {
  runtime {
    systemCommunicationApplications {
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
  export class CommunicationApplicationDeployDtoGQL extends Apollo.Mutation<CommunicationApplicationDeployMutationDto, CommunicationApplicationDeployMutationVariablesDto> {
    document = CommunicationApplicationDeployDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }