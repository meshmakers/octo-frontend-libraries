import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type GetAssociationTargetCandidatesQueryVariablesDto = Exact<{
  ckTypeId: string;
  first?: number | null | undefined;
}>;


export type GetAssociationTargetCandidatesQueryDto = { runtime: { runtimeEntities: { totalCount: number | null, items: Array<{ rtId: any, ckTypeId: any, rtDisplayName: string, rtWellKnownName: string | null, attributes: { items: Array<{ attributeName: string | null, value: any } | null> | null } | null } | null> | null } | null } | null };

export const GetAssociationTargetCandidatesDocumentDto = gql`
    query getAssociationTargetCandidates($ckTypeId: String!, $first: Int) {
  runtime {
    runtimeEntities(ckId: $ckTypeId, first: $first) {
      totalCount
      items {
        rtId
        ckTypeId
        rtDisplayName
        rtWellKnownName
        attributes(attributeNames: ["name"]) {
          items {
            attributeName
            value
          }
        }
      }
    }
  }
}
    `;

  @Injectable({
    providedIn: 'root'
  })
  export class GetAssociationTargetCandidatesDtoGQL extends Apollo.Query<GetAssociationTargetCandidatesQueryDto, GetAssociationTargetCandidatesQueryVariablesDto> {
    document = GetAssociationTargetCandidatesDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }