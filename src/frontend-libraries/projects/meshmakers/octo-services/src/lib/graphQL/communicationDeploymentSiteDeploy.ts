import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type CommunicationDeploymentSiteDeployMutationVariablesDto = Exact<{
  rtId: any;
}>;


export type CommunicationDeploymentSiteDeployMutationDto = { runtime: { systemCommunicationDeploymentSites: { deploy: { invocationId: string } | null } | null } | null };

export const CommunicationDeploymentSiteDeployDocumentDto = gql`
    mutation communicationDeploymentSiteDeploy($rtId: OctoObjectId!) {
  runtime {
    systemCommunicationDeploymentSites {
      deploy(rtId: $rtId) {
        invocationId
      }
    }
  }
}
    `;

  @Injectable({
    providedIn: 'root'
  })
  export class CommunicationDeploymentSiteDeployDtoGQL extends Apollo.Mutation<CommunicationDeploymentSiteDeployMutationDto, CommunicationDeploymentSiteDeployMutationVariablesDto> {
    document = CommunicationDeploymentSiteDeployDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }