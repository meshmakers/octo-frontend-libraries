import { Injectable, InjectionToken, computed, inject, signal } from '@angular/core';
import {
  AssistantNewSessionOptions,
  AssistantProposal,
  AssistantProposalOutcome,
  AssistantSendRequest,
  AssistantStreamEvent,
  AssistantTransport,
  AssistantTransportStatus
} from '@meshmakers/shared-ui/assistant-core';
import { Observable, Subscription, map, of, switchMap, tap, throwError } from 'rxjs';
import {
  AgentContextChipDto,
  AgentProposalDecisionResponseDto,
  AgentStreamEventDto,
  BUILDER_AGENT_WELL_KNOWN_NAME,
  ChatAgentDto
} from './agent-contract';
import { AGENT_CONVERSATION_API, AgentApiError } from './agent-conversation-api';
import { SequenceTracker } from './sequence-tracker';
import {
  AGENT_ASSISTANT_MESSAGES,
  AgentAssistantErrorCode,
  AgentAssistantMessages,
  BLOCKING_AGENT_ERROR_CODES,
  RETRYABLE_AGENT_ERROR_CODES,
  resolveAgentAssistantMessages
} from './agent-assistant.messages';

/** Host settings of {@link AgentAssistantTransport}; every member is optional. */
export interface AgentAssistantConfig {
  /** Well-known name of the agent a chat without `agentId` talks to (default: the builder agent). */
  defaultAgentWellKnownName?: string;
  /** Link to the audit record of an executed proposal (e.g. the runtime object detail page). */
  auditLink?(actionRecordRtId: string): string | null;
  /** False while the transport cannot be used (e.g. outside a tenant): status `unavailable`. */
  available?(): boolean;
}

export const AGENT_ASSISTANT_CONFIG = new InjectionToken<AgentAssistantConfig>('mm-octo-ai-console.agent-assistant-config');

/** Maps one contract stream event to the panel's event; `run-start` / `run-end` give `null`. */
export function mapAgentStreamEvent(event: AgentStreamEventDto, messages: AgentAssistantMessages): AssistantStreamEvent | null {
  switch (event.type) {
    case 'message-delta':
      return { type: 'message-delta', messageId: event.messageId, text: event.text };
    case 'message-end':
      return { type: 'message-end', messageId: event.messageId };
    case 'tool-call':
      return {
        type: 'tool-call',
        call: {
          callId: event.call.callId, toolName: event.call.toolName, status: event.call.status,
          arguments: event.call.arguments, result: event.call.result ?? (event.call.refusalCode ? messages.toolRefusals[event.call.refusalCode] ?? messages.errors.Unknown : undefined),
          startedAt: event.call.startedAt, completedAt: event.call.completedAt ?? null, durationMs: event.call.durationMs ?? null
        }
      };
    case 'proposal':
      return {
        type: 'proposal',
        proposal: {
          id: event.proposal.id, title: event.proposal.title, description: event.proposal.description,
          toolName: event.proposal.toolName,
          parameters: event.proposal.parameters.map(parameter => {
            const fullValue = proposalParameterFullText(parameter.value);
            const value = proposalParameterText(parameter.value);
            return value === fullValue ? { name: parameter.name, value } : { name: parameter.name, value, fullValue };
          }),
          writes: event.proposal.writes,
          risk: event.proposal.risk
        }
      };
    case 'error':
      return agentErrorEvent(event.code, messages);
    default:
      return null;
  }
}

/** Longest parameter text a proposal card shows; the rest is cut with an ellipsis. */
export const PROPOSAL_PARAMETER_MAX_LENGTH = 300;

/**
 * Text of a proposal parameter for the card. The contract allows any JSON value (an object or an
 * array, e.g. the files of `import_ck_model`); it is shown as compact JSON, never as
 * `[object Object]`, and cut at {@link PROPOSAL_PARAMETER_MAX_LENGTH} characters.
 */
export function proposalParameterText(value: unknown): string {
  const text = proposalParameterFullText(value);
  return text.length > PROPOSAL_PARAMETER_MAX_LENGTH ? `${text.slice(0, PROPOSAL_PARAMETER_MAX_LENGTH - 1)}…` : text;
}

/** Full text of a proposal parameter (compact JSON for objects and arrays), never shortened. */
export function proposalParameterFullText(value: unknown): string {
  if (typeof value === 'string') {
    return value;
  }
  if (value === undefined) {
    return '';
  }
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
}

/** The panel's `error` event for a code: user words, the code, and whether Retry makes sense. */
export function agentErrorEvent(code: AgentAssistantErrorCode, messages: AgentAssistantMessages): AssistantStreamEvent {
  return {
    type: 'error',
    code,
    message: messages.errors[code] ?? messages.errors.Unknown,
    retryable: RETRYABLE_AGENT_ERROR_CODES.includes(code)
  };
}

/**
 * A version 4 UUID (the backend binds `clientRequestId` as a Guid). `crypto.randomUUID` exists only
 * in secure contexts; elsewhere the id is built from `crypto.getRandomValues`.
 */
function newRequestId(): string {
  const crypto = globalThis.crypto;
  if (typeof crypto?.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto?.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    bytes.forEach((_, index) => (bytes[index] = Math.floor(Math.random() * 256)));
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * The assistant panel's transport for agent conversations (contract v1): the first send starts a
 * conversation with the chosen agent (`newSession({ agentId })`, else the agent named by
 * {@link AgentAssistantConfig.defaultAgentWellKnownName}), later sends post turns; the stream is
 * mapped 1:1 onto the panel's events and a turn completes on its `run-end`. Proposals are
 * confirmed or rejected through the API ({@link decideProposal}). Works against
 * {@link HttpAgentConversationApi} or {@link FakeAgentConversationApi} alike.
 */
@Injectable()
export class AgentAssistantTransport implements AssistantTransport {
  private readonly api = inject(AGENT_CONVERSATION_API);
  private readonly config: AgentAssistantConfig = inject(AGENT_ASSISTANT_CONFIG, { optional: true }) ?? {};
  private readonly messageOverrides = inject(AGENT_ASSISTANT_MESSAGES, { optional: true });
  /** Resolved on every use, so a host can provide translations that follow the current language. */
  private get messages(): AgentAssistantMessages {
    return resolveAgentAssistantMessages(this.messageOverrides);
  }
  private readonly _lastError = signal<AgentAssistantErrorCode | null>(null);

  /**
   * Code of the last failed turn of the current conversation (`null` after a new chat, a new send
   * or a turn that ended well). A host that started the conversation (e.g. an onboarding) can tell
   * from it, or from {@link activeSessionId}, whether the backend accepted the first turn.
   */
  readonly lastError = this._lastError.asReadonly();

  private readonly _status = signal<AssistantTransportStatus>('ready');
  private readonly _statusMessage = signal<string | null>(null);
  private sessionId: string | null = null;
  private agentId: string | null = null;
  /** Stream events of the conversation already applied (each is taken exactly once). */
  private sequences = new SequenceTracker();
  private readonly _activeSessionId = signal<string | null>(null);
  private readonly _agentName = signal<string | null>(null);
  /** Display names of the agents seen in `listChatAgents`, by agent id. */
  private readonly agentNames = new Map<string, string>();

  /**
   * Display name of the conversation's agent: known once a new conversation names a listed agent
   * (`newSession({ agentId })`) or the backend answered the first send; `null` before that.
   */
  readonly agentName = this._agentName.asReadonly();

  /** `unavailable` while {@link AgentAssistantConfig.available} says so (signal-backed configs update it live). */
  readonly status = computed<AssistantTransportStatus>(() => this.isAvailable() ? this._status() : 'unavailable');
  readonly statusMessage = computed<string | null>(() => this.isAvailable() ? this._statusMessage() : this.messages.unavailable);
  /** The conversation the next send writes to (`null` = a new one). */
  readonly activeSessionId = this._activeSessionId.asReadonly();

  /** Agents of the tenant the person may chat with. Fails with an {@link AgentApiError}. */
  listChatAgents(): Observable<ChatAgentDto[]> {
    return this.api.listChatAgents().pipe(tap(agents => agents.forEach(agent => this.agentNames.set(agent.agentRtId, agent.name))));
  }

  /** The agent with this well-known name, or `null` when the tenant has none. */
  findAgent(wellKnownName: string = BUILDER_AGENT_WELL_KNOWN_NAME): Observable<ChatAgentDto | null> {
    return this.listChatAgents().pipe(map(agents => agents.find(agent => agent.wellKnownName === wellKnownName) ?? null));
  }

  newSession(options?: AssistantNewSessionOptions): void {
    this.sessionId = null;
    this._activeSessionId.set(null);
    this.sequences = new SequenceTracker();
    this.agentId = options?.agentId ?? null;
    this._agentName.set(this.agentId ? this.agentNames.get(this.agentId) ?? null : null);
    this._statusMessage.set(null);
    this._status.set('ready');
    this._lastError.set(null);
  }

  send(request: AssistantSendRequest): Observable<AssistantStreamEvent> {
    return new Observable<AssistantStreamEvent>(subscriber => {
      if (!this.isAvailable()) {
        subscriber.next({ type: 'error', message: this.messages.unavailable });
        subscriber.complete();
        return undefined;
      }
      this._status.set('busy');
      this._lastError.set(null);
      const context: AgentContextChipDto[] = request.context.slice(0, 10).map(chip => {
        const dto: AgentContextChipDto = { kind: chip.kind, value: chip.value };
        if (chip.ckTypeId) {
          dto.ckTypeId = chip.ckTypeId;
        }
        return dto;
      });
      const clientRequestId = newRequestId();
      let runId: string | null = null;
      // A container, so a turn that ends during the synchronous replay still drops its stream.
      const stream = new Subscription();
      let finished = false;

      const finish = (error?: AgentAssistantErrorCode): void => {
        if (finished) {
          return;
        }
        finished = true;
        stream.unsubscribe();
        if (error) {
          subscriber.next(agentErrorEvent(error, this.messages));
        }
        this.settleStatus(error);
        subscriber.complete();
      };

      const start$: Observable<{ sessionId: string; runId: string }> = this.sessionId
        ? this.api.postMessage(this.sessionId, { prompt: request.text, context, clientRequestId })
          .pipe(map(response => ({ sessionId: this.sessionId!, runId: response.runId })))
        : this.resolveAgentId().pipe(
          switchMap(agentRtId => this.api.createSession({ agentRtId, prompt: request.text, context, clientRequestId })),
          map(response => {
            this.sessionId = response.sessionId;
            this._activeSessionId.set(response.sessionId);
            this._agentName.set(response.agent?.name || this._agentName());
            this.sequences = new SequenceTracker(response.lastSequence ?? 0);
            return { sessionId: response.sessionId, runId: response.runId };
          }));

      const starting = start$.subscribe({
        next: started => {
          runId = started.runId;
          stream.add(this.api.subscribe(started.sessionId, this.sequences.watermark).subscribe({
            next: envelope => {
              if (finished || !this.sequences.accept(envelope.sequence)) {
                return; // a duplicate at the replay seam; a replayed event below a live one still counts
              }
              if (envelope.runId !== runId) {
                return;
              }
              const event = envelope.event;
              if (event.type === 'run-end') {
                finish();
                return;
              }
              if (event.type === 'error') {
                subscriber.next(agentErrorEvent(event.code, this.messages));
                this.settleStatus(event.code);
                return;
              }
              const mapped = mapAgentStreamEvent(event, this.messages);
              if (mapped) {
                subscriber.next(mapped);
              }
            },
            error: (error: unknown) => finish(this.codeOf(error, 'Disconnected')),
            complete: () => finish('Disconnected')
          }));
        },
        error: (error: unknown) => finish(this.codeOf(error, 'Unknown'))
      });

      return () => {
        starting.unsubscribe();
        if (!finished) {
          // Stopped by the person: cancel the running turn on the server, then drop the stream.
          finished = true;
          stream.unsubscribe();
          if (this.sessionId && runId) {
            this.api.cancel(this.sessionId).subscribe({ error: () => undefined });
          }
          this.settleStatus();
        }
      };
    });
  }

  decideProposal(decision: { kind: 'run' | 'discard'; proposal: AssistantProposal }): Observable<AssistantProposalOutcome> {
    if (!this.sessionId) {
      return of({ status: 'refused', message: this.messages.errors.SessionNotFound, code: 'SessionNotFound' });
    }
    const call$ = decision.kind === 'run'
      ? this.api.confirmProposal(this.sessionId, decision.proposal.id)
      : this.api.rejectProposal(this.sessionId, decision.proposal.id);
    return new Observable<AssistantProposalOutcome>(subscriber => call$.subscribe({
      next: response => subscriber.next(this.outcomeOf(decision.kind, response)),
      error: (error: unknown) => {
        const code = this.codeOf(error, 'Unknown');
        // A confirm without an answer in time may still have run on the server: say so instead of "try again".
        const mayHaveRun = decision.kind === 'run' && code === 'RunnerUnavailable';
        const message = mayHaveRun
          ? this.messages.confirmUnavailable
          : this.messages.errors[code] ?? this.messages.errors.Unknown;
        // A transient failure decided nothing: offer "Ask again" so the card does not end for good.
        const askAgain = !mayHaveRun && RETRYABLE_AGENT_ERROR_CODES.includes(code);
        subscriber.next(askAgain ? { status: 'refused', code, message, askAgain } : { status: 'refused', code, message });
        subscriber.complete();
      },
      complete: () => subscriber.complete()
    }));
  }

  private outcomeOf(kind: 'run' | 'discard', response: AgentProposalDecisionResponseDto): AssistantProposalOutcome {
    if (response.status === 'Executed') {
      const rtId = response.actionRecordRtId ?? null;
      return { status: 'executed', auditLink: rtId ? this.config.auditLink?.(rtId) ?? null : null };
    }
    // A proposal rejected before (e.g. in another tab) comes back as ProposalExpired: it is discarded either way.
    if (kind === 'discard' && (!response.code || response.code === 'ProposalExpired')) {
      return { status: 'refused', message: this.messages.discarded };
    }
    const code = response.code ?? (response.status === 'Expired' ? 'ProposalExpired' : 'MissingRights');
    return {
      status: 'refused', code, message: this.messages.refusals[code] ?? this.messages.errors.Unknown,
      // Stale, expired and failed proposals have one way on: the agent proposes again with the current data.
      askAgain: code === 'ProposalStale' || code === 'ProposalExpired' || code === 'ExecutionFailed'
    };
  }

  private resolveAgentId(): Observable<string> {
    if (this.agentId) {
      return of(this.agentId);
    }
    const name = this.config.defaultAgentWellKnownName ?? BUILDER_AGENT_WELL_KNOWN_NAME;
    return this.findAgent(name).pipe(switchMap(agent => agent
      ? of(agent.agentRtId)
      : throwError(() => new AgentApiError('AgentUnavailable', `No agent ${name}`))));
  }

  private settleStatus(code?: AgentAssistantErrorCode): void {
    if (code) {
      this._lastError.set(code);
    }
    if (code && BLOCKING_AGENT_ERROR_CODES.includes(code)) {
      this._status.set('error');
      this._statusMessage.set(this.messages.errors[code]);
      return;
    }
    if (this._status() !== 'error') {
      this._status.set('ready');
    }
  }

  private codeOf(error: unknown, fallback: AgentAssistantErrorCode): AgentAssistantErrorCode {
    return error instanceof AgentApiError && error.code !== 'Unknown' ? error.code : fallback;
  }

  private isAvailable(): boolean {
    return this.config.available ? this.config.available() : true;
  }

}
