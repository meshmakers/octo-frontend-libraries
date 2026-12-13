import type * as Types from './globalTypes';

import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type IdentityDataPermissionByPermissionIdQueryVariablesDto = Exact<{
  fieldFilter?: Array<Types.FieldFilterDto | null | undefined> | Types.FieldFilterDto | null | undefined;
}>;


export type IdentityDataPermissionByPermissionIdQueryDto = { runtime: { systemIdentityDataPermission: { items: Array<{ rtId: any, permissionId: string } | null> | null } | null } | null };

export const IdentityDataPermissionByPermissionIdDocumentDto = gql`
    query identityDataPermissionByPermissionId($fieldFilter: [FieldFilter]) {
  runtime {
    systemIdentityDataPermission(fieldFilter: $fieldFilter, first: 2) {
      items {
        rtId
        permissionId
      }
    }
  }
}
    `;

  @Injectable({
    providedIn: 'root'
  })
  export class IdentityDataPermissionByPermissionIdDtoGQL extends Apollo.Query<IdentityDataPermissionByPermissionIdQueryDto, IdentityDataPermissionByPermissionIdQueryVariablesDto> {
    document = IdentityDataPermissionByPermissionIdDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }