import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type CommunicationAdapterWakeMutationVariablesDto = Exact<{
  rtId: any;
}>;


export type CommunicationAdapterWakeMutationDto = { runtime: { systemCommunicationAdapters: { wake: { invocationId: string } | null } | null } | null };

export const CommunicationAdapterWakeDocumentDto = gql`
    mutation communicationAdapterWake($rtId: OctoObjectId!) {
  runtime {
    systemCommunicationAdapters {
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
  export class CommunicationAdapterWakeDtoGQL extends Apollo.Mutation<CommunicationAdapterWakeMutationDto, CommunicationAdapterWakeMutationVariablesDto> {
    document = CommunicationAdapterWakeDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }