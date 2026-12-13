import type * as Types from './globalTypes';

import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type CommunicationPipelineDeployMutationVariablesDto = Exact<{
  rtId: any;
  input?: Types.SystemCommunicationPipelineDeployMethodInputDto | null | undefined;
}>;


export type CommunicationPipelineDeployMutationDto = { runtime: { systemCommunicationPipelines: { deploy: { invocationId: string } | null } | null } | null };

export const CommunicationPipelineDeployDocumentDto = gql`
    mutation communicationPipelineDeploy($rtId: OctoObjectId!, $input: SystemCommunicationPipelineDeployMethodInput) {
  runtime {
    systemCommunicationPipelines {
      deploy(rtId: $rtId, input: $input) {
        invocationId
      }
    }
  }
}
    `;

  @Injectable({
    providedIn: 'root'
  })
  export class CommunicationPipelineDeployDtoGQL extends Apollo.Mutation<CommunicationPipelineDeployMutationDto, CommunicationPipelineDeployMutationVariablesDto> {
    document = CommunicationPipelineDeployDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }