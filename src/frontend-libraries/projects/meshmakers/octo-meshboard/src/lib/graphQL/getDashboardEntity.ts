import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type GetDashboardEntityQueryVariablesDto = Exact<{
  rtId: any;
  ckTypeId: string;
  attributeNames: Array<string> | string;
  withAssociations?: boolean;
  associationsFirst?: number | null | undefined;
  associationsAfter?: string | null | undefined;
}>;


export type GetDashboardEntityQueryDto = { runtime: { runtimeEntities: { items: Array<{ rtId: any, ckTypeId: any, rtWellKnownName: string | null, rtDisplayName: string, rtCreationDateTime: any, rtChangedDateTime: any, attributes: { items: Array<{ attributeName: string | null, value: any } | null> | null } | null, associations?: { definitions: { totalCount: number | null, pageInfo: { hasNextPage: boolean, endCursor: string | null }, items: Array<{ targetRtId: any, targetCkTypeId: any, originRtId: any, originCkTypeId: any, ckAssociationRoleId: any } | null> | null } | null } | null } | null> | null } | null } | null };

export const GetDashboardEntityDocumentDto = gql`
    query getDashboardEntity($rtId: OctoObjectId!, $ckTypeId: String!, $attributeNames: [String!]!, $withAssociations: Boolean! = false, $associationsFirst: Int = 1000, $associationsAfter: String) {
  runtime {
    runtimeEntities(rtId: $rtId, ckId: $ckTypeId, first: 1) {
      items {
        rtId
        ckTypeId
        rtWellKnownName
        rtDisplayName
        rtCreationDateTime
        rtChangedDateTime
        attributes(attributeNames: $attributeNames, resolveEnumValuesToNames: true) {
          items {
            attributeName
            value
          }
        }
        associations @include(if: $withAssociations) {
          definitions(
            direction: ANY
            first: $associationsFirst
            after: $associationsAfter
          ) {
            totalCount
            pageInfo {
              hasNextPage
              endCursor
            }
            items {
              targetRtId
              targetCkTypeId
              originRtId
              originCkTypeId
              ckAssociationRoleId
            }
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
  export class GetDashboardEntityDtoGQL extends Apollo.Query<GetDashboardEntityQueryDto, GetDashboardEntityQueryVariablesDto> {
    document = GetDashboardEntityDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }