import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type CommunicationAdapterUndeployMutationVariablesDto = Exact<{
  rtId: any;
}>;


export type CommunicationAdapterUndeployMutationDto = { runtime: { systemCommunicationAdapters: { undeploy: { invocationId: string } | null } | null } | null };

export const CommunicationAdapterUndeployDocumentDto = gql`
    mutation communicationAdapterUndeploy($rtId: OctoObjectId!) {
  runtime {
    systemCommunicationAdapters {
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
  export class CommunicationAdapterUndeployDtoGQL extends Apollo.Mutation<CommunicationAdapterUndeployMutationDto, CommunicationAdapterUndeployMutationVariablesDto> {
    document = CommunicationAdapterUndeployDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }