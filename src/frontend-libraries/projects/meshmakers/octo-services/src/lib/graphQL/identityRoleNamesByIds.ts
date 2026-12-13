import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type IdentityRoleNamesByIdsQueryVariablesDto = Exact<{
  rtIds: Array<any> | any;
  first?: number | null | undefined;
}>;


export type IdentityRoleNamesByIdsQueryDto = { runtime: { systemIdentityRole: { items: Array<{ rtId: any, name: string } | null> | null } | null } | null };

export const IdentityRoleNamesByIdsDocumentDto = gql`
    query identityRoleNamesByIds($rtIds: [OctoObjectId]!, $first: Int) {
  runtime {
    systemIdentityRole(rtIds: $rtIds, first: $first) {
      items {
        rtId
        name
      }
    }
  }
}
    `;

  @Injectable({
    providedIn: 'root'
  })
  export class IdentityRoleNamesByIdsDtoGQL extends Apollo.Query<IdentityRoleNamesByIdsQueryDto, IdentityRoleNamesByIdsQueryVariablesDto> {
    document = IdentityRoleNamesByIdsDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }