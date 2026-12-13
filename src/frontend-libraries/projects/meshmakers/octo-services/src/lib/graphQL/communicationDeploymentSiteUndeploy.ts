import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type CommunicationDeploymentSiteUndeployMutationVariablesDto = Exact<{
  rtId: any;
}>;


export type CommunicationDeploymentSiteUndeployMutationDto = { runtime: { systemCommunicationDeploymentSites: { undeploy: { invocationId: string } | null } | null } | null };

export const CommunicationDeploymentSiteUndeployDocumentDto = gql`
    mutation communicationDeploymentSiteUndeploy($rtId: OctoObjectId!) {
  runtime {
    systemCommunicationDeploymentSites {
      undeploy(rtId: $rtId) {
        invocationId
      }
    }
  }
}
    `;

  @Injectable({
    providedIn: 'root'
  })
  export class CommunicationDeploymentSiteUndeployDtoGQL extends Apollo.Mutation<CommunicationDeploymentSiteUndeployMutationDto, CommunicationDeploymentSiteUndeployMutationVariablesDto> {
    document = CommunicationDeploymentSiteUndeployDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }