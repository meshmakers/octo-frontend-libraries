import type * as Types from './globalTypes';

import { gql } from 'apollo-angular';
import { Injectable } from '@angular/core';
import * as Apollo from 'apollo-angular';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type CommunicationPipelineExecuteMutationVariablesDto = Exact<{
  rtId: any;
  input?: Types.SystemCommunicationPipelineExecuteMethodInputDto | null | undefined;
}>;


export type CommunicationPipelineExecuteMutationDto = { runtime: { systemCommunicationPipelines: { execute: { invocationId: string, result: { executionId: string, startedAt: any } | null } | null } | null } | null };

export const CommunicationPipelineExecuteDocumentDto = gql`
    mutation communicationPipelineExecute($rtId: OctoObjectId!, $input: SystemCommunicationPipelineExecuteMethodInput) {
  runtime {
    systemCommunicationPipelines {
      execute(rtId: $rtId, input: $input) {
        invocationId
        result {
          executionId
          startedAt
        }
      }
    }
  }
}
    `;

  @Injectable({
    providedIn: 'root'
  })
  export class CommunicationPipelineExecuteDtoGQL extends Apollo.Mutation<CommunicationPipelineExecuteMutationDto, CommunicationPipelineExecuteMutationVariablesDto> {
    document = CommunicationPipelineExecuteDocumentDto;
    
    constructor(apollo: Apollo.Apollo) {
      super(apollo);
    }
  }