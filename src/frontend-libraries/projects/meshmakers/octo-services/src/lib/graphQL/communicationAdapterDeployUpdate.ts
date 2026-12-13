import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type CommunicationAdapterDeployUpdateMutationVariablesDto = Exact<{
  rtId: any;
}>;


export type CommunicationAdapterDeployUpdateMutationDto = { runtime: { systemCommunicationAdapters: { deployUpdate: { invocationId: string } | null } | null } | null };

export const CommunicationAdapterDeployUpdateDocumentDto = gql`
    mutation communicationAdapterDeployUpdate($rtId: OctoObjectId!) {
  runtime {
    systemCommunicationAdapters {
      deployUpdate(rtId: $rtId) {
        invocationId
      }
    }
  }
}
    `;

  @Injectable({
    providedIn: 'root'
  })
  export class CommunicationAdapterDeployUpdateDtoGQL extends Apollo.Mutation<CommunicationAdapterDeployUpdateMutationDto, CommunicationAdapterDeployUpdateMutationVariablesDto> {
    document = CommunicationAdapterDeployUpdateDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }