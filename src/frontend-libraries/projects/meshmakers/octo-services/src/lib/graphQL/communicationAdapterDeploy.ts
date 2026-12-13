import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type CommunicationAdapterDeployMutationVariablesDto = Exact<{
  rtId: any;
}>;


export type CommunicationAdapterDeployMutationDto = { runtime: { systemCommunicationAdapters: { deploy: { invocationId: string, result: { warning: string | null } | null } | null } | null } | null };

export const CommunicationAdapterDeployDocumentDto = gql`
    mutation communicationAdapterDeploy($rtId: OctoObjectId!) {
  runtime {
    systemCommunicationAdapters {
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
  export class CommunicationAdapterDeployDtoGQL extends Apollo.Mutation<CommunicationAdapterDeployMutationDto, CommunicationAdapterDeployMutationVariablesDto> {
    document = CommunicationAdapterDeployDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }