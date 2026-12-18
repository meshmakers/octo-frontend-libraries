import { HttpClient, HttpContext, HttpErrorResponse } from '@angular/common/http';
import { Injectable, InjectionToken, inject } from '@angular/core';
import { Observable, catchError, of, throwError } from 'rxjs';
import { AI_SESSION_STREAM_CONNECTION_FACTORY, AiHubConnectionLike } from '../services/ai-adapter-options';
import { AGENT_ERROR_CODES, AGENT_HUB_EVENT_CALLBACK, AGENT_HUB_SUBSCRIBE_METHOD, AgentConversationSummaryDto, AgentErrorCode, AgentProposalDecisionResponseDto, AgentProposalViewDto, AgentSessionViewDto, AgentStreamEnvelopeDto, CancelAgentTurnResponseDto, ChatAgentDto, CreateAgentSessionRequestDto, CreateAgentSessionResponseDto, PostAgentMessageRequestDto, PostAgentMessageResponseDto } from './agent-contract';
import { AgentApiError, AgentConversationApi } from './agent-conversation-api';
import { SequenceTracker } from './sequence-tracker';

/**
 * Where the agent conversation API lives. Functions, so a host with tenant routing reads the
 * current tenant at call time (the transport is app wide, the tenant is not).
 */
export interface AgentConversationOptions {
  /** Absolute base URL of the AI service, without trailing slash. */
  baseUrl(): string;
  /** Tenant of the conversation; empty = no tenant (the transport reports `unavailable`). */
  tenantId(): string;
  /** Hub path after the tenant segment; default `/aiHub`. */
  hubPath?: string;
  /**
   * HTTP context of every REST call, e.g. to tell the host's error interceptor that the transport
   * shows contract errors itself (Studio: `MM_CALLER_HANDLED_STATUSES`), so no second, raw toast
   * appears next to the panel's own words.
   */
  httpContext?(): HttpContext;
}

export const AGENT_CONVERSATION_OPTIONS = new InjectionToken<AgentConversationOptions>('mm-octo-ai-console.agent-conversation-options');

/** Turns an HTTP failure into an {@link AgentApiError} with the contract code of its body. */
export function toAgentApiError(error: unknown): AgentApiError {
  if (error instanceof AgentApiError) {
    return error;
  }
  if (error instanceof HttpErrorResponse) {
    const body = error.error as { code?: unknown; message?: unknown } | null;
    const code = typeof body?.code === 'string' && (AGENT_ERROR_CODES as readonly string[]).includes(body.code)
      ? body.code as AgentErrorCode
      : error.status === 401 || error.status === 403 ? 'NotAuthorized' : 'Unknown';
    const message = typeof body?.message === 'string' ? body.message : error.message;
    return new AgentApiError(code, message, error.status);
  }
  return new AgentApiError('Unknown', error instanceof Error ? error.message : String(error));
}

/**
 * {@link AgentConversationApi} against the AI service: REST with the host's `HttpClient` (its
 * interceptor adds the person's bearer token) and the stream over the hub connection the host
 * builds with {@link AI_SESSION_STREAM_CONNECTION_FACTORY}.
 */
@Injectable()
export class HttpAgentConversationApi implements AgentConversationApi {
  private readonly http = inject(HttpClient);
  private readonly options = inject(AGENT_CONVERSATION_OPTIONS);
  private readonly connectionFactory = inject(AI_SESSION_STREAM_CONNECTION_FACTORY, { optional: true });

  listChatAgents(): Observable<ChatAgentDto[]> {
    return this.http.get<ChatAgentDto[]>(`${this.base()}/agents/chat`, this.requestOptions()).pipe(catchError(e => throwError(() => toAgentApiError(e))));
  }

  createSession(request: CreateAgentSessionRequestDto): Observable<CreateAgentSessionResponseDto> {
    return this.http.post<CreateAgentSessionResponseDto>(`${this.base()}/agent-sessions`, request, this.requestOptions())
      .pipe(catchError(e => throwError(() => toAgentApiError(e))));
  }

  listSessions(): Observable<AgentConversationSummaryDto[]> {
    return this.http.get<AgentConversationSummaryDto[]>(`${this.base()}/agent-sessions`, this.requestOptions())
      .pipe(catchError(e => throwError(() => toAgentApiError(e))));
  }

  getSession(sessionId: string): Observable<AgentSessionViewDto> {
    return this.http.get<AgentSessionViewDto>(this.session(sessionId), this.requestOptions())
      .pipe(catchError(e => throwError(() => toAgentApiError(e))));
  }

  postMessage(sessionId: string, request: PostAgentMessageRequestDto): Observable<PostAgentMessageResponseDto> {
    return this.http.post<PostAgentMessageResponseDto>(`${this.session(sessionId)}/messages`, request, this.requestOptions())
      .pipe(catchError(e => throwError(() => toAgentApiError(e))));
  }

  cancel(sessionId: string): Observable<CancelAgentTurnResponseDto> {
    return this.http.post<CancelAgentTurnResponseDto>(`${this.session(sessionId)}/cancel`, {}, this.requestOptions())
      .pipe(catchError(e => throwError(() => toAgentApiError(e))));
  }

  listProposals(sessionId: string): Observable<AgentProposalViewDto[]> {
    return this.http.get<AgentProposalViewDto[]>(`${this.session(sessionId)}/proposals`, this.requestOptions())
      .pipe(catchError(e => throwError(() => toAgentApiError(e))));
  }

  confirmProposal(sessionId: string, proposalId: string): Observable<AgentProposalDecisionResponseDto> {
    return this.http.post<AgentProposalDecisionResponseDto>(`${this.session(sessionId)}/proposals/${encodeURIComponent(proposalId)}/confirm`, {}, this.requestOptions())
      .pipe(catchError(e => this.refusalOrError(e)));
  }

  rejectProposal(sessionId: string, proposalId: string): Observable<AgentProposalDecisionResponseDto> {
    return this.http.post<AgentProposalDecisionResponseDto>(`${this.session(sessionId)}/proposals/${encodeURIComponent(proposalId)}/reject`, {}, this.requestOptions())
      .pipe(catchError(e => this.refusalOrError(e)));
  }

  subscribe(sessionId: string, lastSeenSequence: number, onReconnected?: () => void): Observable<AgentStreamEnvelopeDto> {
    return new Observable<AgentStreamEnvelopeDto>(subscriber => {
      const connection: AiHubConnectionLike | null = this.connectionFactory ? this.connectionFactory(this.hubUrl()) : null;
      if (!connection) {
        subscriber.error(new AgentApiError('Disconnected', 'No hub connection configured'));
        return undefined;
      }
      // The hub joins the live group first and replays afterwards, so a live event can overtake the
      // replay. While a join runs, events are held and emitted in sequence order once it completes;
      // the tracker takes every sequence exactly once.
      const sequences = new SequenceTracker(lastSeenSequence);
      let held: AgentStreamEnvelopeDto[] | null = null;
      let closedByUs = false;
      const emit = (envelope: AgentStreamEnvelopeDto): void => {
        if (sequences.accept(envelope.sequence)) {
          subscriber.next(envelope);
        }
      };
      const release = (): void => {
        const events = held ?? [];
        held = null;
        events.sort((a, b) => a.sequence - b.sequence).forEach(emit);
      };
      connection.on(AGENT_HUB_EVENT_CALLBACK, payload => {
        const envelope = payload as AgentStreamEnvelopeDto;
        if (envelope?.sessionId !== sessionId || typeof envelope.sequence !== 'number') {
          return; // another conversation
        }
        if (held) {
          held.push(envelope);
        } else {
          emit(envelope);
        }
      });
      const join = (): Promise<unknown> => {
        held ??= [];
        return connection.invoke(AGENT_HUB_SUBSCRIBE_METHOD, sessionId, sequences.watermark)
          .then(result => {
            release();
            return result;
          }, (error: unknown) => {
            release();
            throw error;
          });
      };
      // An automatic reconnect may reach a new process of the service (a restart, AB#10472) that no longer runs the
      // turn and has none of its events: after the re-join the caller reads the turn's state itself.
      connection.onreconnected(() => {
        join().then(() => {
          if (!closedByUs) {
            onReconnected?.();
          }
        }, (error: unknown) => subscriber.error(this.hubError(error)));
      });
      connection.onclose?.(() => {
        if (!closedByUs) {
          subscriber.error(new AgentApiError('Disconnected', 'The stream connection was closed'));
        }
      });
      connection.start()
        .then(join)
        .catch((error: unknown) => subscriber.error(this.hubError(error)));
      return () => {
        closedByUs = true;
        connection.off?.(AGENT_HUB_EVENT_CALLBACK);
        connection.stop().catch(() => undefined);
      };
    });
  }

  private refusalOrError(error: unknown): Observable<AgentProposalDecisionResponseDto> {
    if (error instanceof HttpErrorResponse && error.status === 409) {
      const body = error.error as AgentProposalDecisionResponseDto | null;
      if (body && (body.status === 'Refused' || body.status === 'Expired')) {
        return of(body);
      }
    }
    return throwError(() => toAgentApiError(error));
  }

  /** A `HubException` carries the contract code in its message (e.g. `SessionNotFound`). */
  private hubError(error: unknown): AgentApiError {
    const text = error instanceof Error ? error.message : String(error);
    const code = AGENT_ERROR_CODES.find(candidate => text.includes(candidate));
    return new AgentApiError(code ?? 'Disconnected', text);
  }

  private requestOptions(): { context?: HttpContext } {
    const context = this.options.httpContext?.();
    return context ? { context } : {};
  }

  private base(): string {
    return `${this.options.baseUrl().replace(/\/$/, '')}/${encodeURIComponent(this.options.tenantId())}/v1`;
  }

  private session(sessionId: string): string {
    return `${this.base()}/agent-sessions/${encodeURIComponent(sessionId)}`;
  }

  private hubUrl(): string {
    const path = this.options.hubPath ?? '/aiHub';
    return `${this.options.baseUrl().replace(/\/$/, '')}/${encodeURIComponent(this.options.tenantId())}${path.startsWith('/') ? path : `/${path}`}`;
  }
}
