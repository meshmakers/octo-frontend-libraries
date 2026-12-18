import { InjectionToken } from '@angular/core';
import { Observable } from 'rxjs';
import {
  AgentErrorCode,
  AgentProposalDecisionResponseDto,
  AgentProposalViewDto,
  AgentStreamEnvelopeDto,
  AgentConversationSummaryDto,
  AgentSessionViewDto,
  CancelAgentTurnResponseDto,
  ChatAgentDto,
  CreateAgentSessionRequestDto,
  CreateAgentSessionResponseDto,
  PostAgentMessageRequestDto,
  PostAgentMessageResponseDto
} from './agent-contract';

/**
 * A failed call of the agent conversation API. `code` is a contract error code when the backend
 * sent one, `Disconnected` when the stream connection was lost, `Unknown` otherwise; `message`
 * is never shown to the person (the transport maps `code` to user words).
 */
export class AgentApiError extends Error {
  constructor(
    readonly code: AgentErrorCode | 'Disconnected' | 'Unknown',
    message: string,
    readonly status?: number
  ) {
    super(message);
    this.name = 'AgentApiError';
  }
}

/**
 * The client side of agent conversation contract v1, one method per REST endpoint plus the hub
 * subscription. {@link HttpAgentConversationApi} talks to the AI service;
 * {@link FakeAgentConversationApi} answers in memory with the same shapes, so a host switches
 * between them by configuration ({@link AGENT_CONVERSATION_API}).
 *
 * Every call fails with an {@link AgentApiError}.
 */
export interface AgentConversationApi {
  /** `GET /agents/chat`. */
  listChatAgents(): Observable<ChatAgentDto[]>;
  /** `POST /agent-sessions`. */
  createSession(request: CreateAgentSessionRequestDto): Observable<CreateAgentSessionResponseDto>;
  /** `GET /agent-sessions`: the caller's own conversations, newest activity first. */
  listSessions(): Observable<AgentConversationSummaryDto[]>;
  /** `GET /agent-sessions/{sessionId}`: turns with their answers and proposals with their cards. */
  getSession(sessionId: string): Observable<AgentSessionViewDto>;
  /** `POST /agent-sessions/{sessionId}/messages`. */
  postMessage(sessionId: string, request: PostAgentMessageRequestDto): Observable<PostAgentMessageResponseDto>;
  /** `POST /agent-sessions/{sessionId}/cancel`. */
  cancel(sessionId: string): Observable<CancelAgentTurnResponseDto>;
  /**
   * `GET /agent-sessions/{sessionId}/proposals`: the proposals of the caller's own conversation or AI Console
   * session with their status (AB#11298); open ones have the status `Proposed`. A foreign or unknown session is
   * `SessionNotFound` (`404`), a token that may not talk to an agent `NotAuthorized` (`403`).
   */
  listProposals(sessionId: string): Observable<AgentProposalViewDto[]>;
  /** `POST /agent-sessions/{sessionId}/proposals/{proposalId}/confirm` (a `409` refusal is a value, not an error). */
  confirmProposal(sessionId: string, proposalId: string): Observable<AgentProposalDecisionResponseDto>;
  /** `POST /agent-sessions/{sessionId}/proposals/{proposalId}/reject`. */
  rejectProposal(sessionId: string, proposalId: string): Observable<AgentProposalDecisionResponseDto>;
  /**
   * Hub `SubscribeToAgentSessionAsync(sessionId, lastSeenSequence)` and the callback
   * `OnAgentStreamEventAsync`: emits every envelope of the conversation with a higher sequence,
   * replayed first, then live, each sequence once and in order (a live event that overtakes the
   * replay is held until the replay is in); re-subscribes after a reconnect and then calls `onReconnected`, because
   * the service on the other side may be a new process that no longer runs the turn (AB#10472). Errors with
   * `Disconnected` when the connection is lost for good. Unsubscribing closes the connection.
   */
  subscribe(sessionId: string, lastSeenSequence: number, onReconnected?: () => void): Observable<AgentStreamEnvelopeDto>;
}

export const AGENT_CONVERSATION_API = new InjectionToken<AgentConversationApi>('mm-octo-ai-console.agent-conversation-api');
