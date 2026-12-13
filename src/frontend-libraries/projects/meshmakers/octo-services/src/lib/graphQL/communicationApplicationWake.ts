import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type CommunicationApplicationWakeMutationVariablesDto = Exact<{
  rtId: any;
}>;


export type CommunicationApplicationWakeMutationDto = { runtime: { systemCommunicationApplications: { wake: { invocationId: string } | null } | null } | null };

export const CommunicationApplicationWakeDocumentDto = gql`
    mutation communicationApplicationWake($rtId: OctoObjectId!) {
  runtime {
    systemCommunicationApplications {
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
  export class CommunicationApplicationWakeDtoGQL extends Apollo.Mutation<CommunicationApplicationWakeMutationDto, CommunicationApplicationWakeMutationVariablesDto> {
    document = CommunicationApplicationWakeDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }