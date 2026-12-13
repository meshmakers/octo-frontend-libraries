import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type CommunicationAdapterPoolUndeployMutationVariablesDto = Exact<{
  rtId: any;
}>;


export type CommunicationAdapterPoolUndeployMutationDto = { runtime: { systemCommunicationAdapterPools: { undeploy: { invocationId: string } | null } | null } | null };

export const CommunicationAdapterPoolUndeployDocumentDto = gql`
    mutation communicationAdapterPoolUndeploy($rtId: OctoObjectId!) {
  runtime {
    systemCommunicationAdapterPools {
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
  export class CommunicationAdapterPoolUndeployDtoGQL extends Apollo.Mutation<CommunicationAdapterPoolUndeployMutationDto, CommunicationAdapterPoolUndeployMutationVariablesDto> {
    document = CommunicationAdapterPoolUndeployDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }