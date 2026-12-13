import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type CommunicationAdapterPoolWakeMutationVariablesDto = Exact<{
  rtId: any;
}>;


export type CommunicationAdapterPoolWakeMutationDto = { runtime: { systemCommunicationAdapterPools: { wake: { invocationId: string } | null } | null } | null };

export const CommunicationAdapterPoolWakeDocumentDto = gql`
    mutation communicationAdapterPoolWake($rtId: OctoObjectId!) {
  runtime {
    systemCommunicationAdapterPools {
      wake(rtId: $rtId) {
        invocationId
      }
    }
  }
}
    `;

  @Injectable({
    providedIn: 'root'
  })
  export class CommunicationAdapterPoolWakeDtoGQL extends Apollo.Mutation<CommunicationAdapterPoolWakeMutationDto, CommunicationAdapterPoolWakeMutationVariablesDto> {
    document = CommunicationAdapterPoolWakeDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }