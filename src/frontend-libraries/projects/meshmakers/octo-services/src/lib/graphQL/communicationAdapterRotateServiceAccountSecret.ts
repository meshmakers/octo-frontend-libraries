import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type CommunicationAdapterRotateServiceAccountSecretMutationVariablesDto = Exact<{
  rtId: any;
}>;


export type CommunicationAdapterRotateServiceAccountSecretMutationDto = { runtime: { systemCommunicationAdapters: { rotateServiceAccountSecret: { invocationId: string, result: { clientId: string, configurationWellKnownName: string, wasCreated: boolean, requiresPipelineRedeploy: boolean, message: string } | null } | null } | null } | null };

export const CommunicationAdapterRotateServiceAccountSecretDocumentDto = gql`
    mutation communicationAdapterRotateServiceAccountSecret($rtId: OctoObjectId!) {
  runtime {
    systemCommunicationAdapters {
      rotateServiceAccountSecret(rtId: $rtId) {
        invocationId
        result {
          clientId
          configurationWellKnownName
          wasCreated
          requiresPipelineRedeploy
          message
        }
      }
    }
  }
}
    `;

  @Injectable({
    providedIn: 'root'
  })
  export class CommunicationAdapterRotateServiceAccountSecretDtoGQL extends Apollo.Mutation<CommunicationAdapterRotateServiceAccountSecretMutationDto, CommunicationAdapterRotateServiceAccountSecretMutationVariablesDto> {
    document = CommunicationAdapterRotateServiceAccountSecretDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }