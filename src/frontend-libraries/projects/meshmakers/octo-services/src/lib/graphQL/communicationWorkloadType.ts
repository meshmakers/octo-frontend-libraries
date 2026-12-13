import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type CommunicationWorkloadTypeQueryVariablesDto = Exact<{
  rtId: any;
}>;


export type CommunicationWorkloadTypeQueryDto = { runtime: { systemCommunicationDeployableWorkload: { items: Array<{ rtId: any, ckTypeId: any } | null> | null } | null } | null };

export const CommunicationWorkloadTypeDocumentDto = gql`
    query communicationWorkloadType($rtId: OctoObjectId!) {
  runtime {
    systemCommunicationDeployableWorkload(rtId: $rtId) {
      items {
        rtId
        ckTypeId
      }
    }
  }
}
    `;

  @Injectable({
    providedIn: 'root'
  })
  export class CommunicationWorkloadTypeDtoGQL extends Apollo.Query<CommunicationWorkloadTypeQueryDto, CommunicationWorkloadTypeQueryVariablesDto> {
    document = CommunicationWorkloadTypeDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }