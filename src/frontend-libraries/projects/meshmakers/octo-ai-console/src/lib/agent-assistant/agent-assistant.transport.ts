import { Injectable, InjectionToken, computed, inject, signal } from '@angular/core';
import {
  AssistantNewSessionOptions,
  AssistantProposal,
  AssistantProposalOutcome,
  AssistantSendRequest,
  AssistantSessionSummary,
  AssistantStreamEvent,
  AssistantThreadItem,
  AssistantTransport,
  AssistantTransportStatus
} from '@meshmakers/shared-ui/assistant-core';
import { MonoTypeOperatorFunction, Observable, Subscription, catchError, concat, defer, ignoreElements, map, of, retry, switchMap, tap, throwError, timer } from 'rxjs';
import {
  AGENT_ERROR_CODES,
  AgentContextChipDto,
  AgentConversationSummaryDto,
  AgentProposalDecisionResponseDto,
  AgentProposalRefusalCode,
  AgentProposalViewDto,
  AgentSessionViewDto,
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
  /**
   * Local storage key under which the active conversation is remembered (e.g. per tenant), so the
   * host can reopen it after a reload ({@link AgentAssistantTransport.rememberedSessionId}).
   * `null` or absent: nothing is remembered.
   */
  storageKey?(): string | null;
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
 *
 * **Turns the agent starts itself.** After a confirm the AI service may continue the task in a new
 * turn (`continuationRunId`, chained up to its cap): the outcome carries that turn as `followUp`, so
 * the panel streams its text and cards like a reply. A message sent while a turn still runs on the
 * server (`TurnInProgress`) waits for that turn, shows it, and is posted when it ended.
 *
 * **Saved conversations.** {@link sessions} lists the person's own conversations of the tenant
 * (`GET /agent-sessions`); {@link loadSession} rebuilds a conversation from `GET /agent-sessions/{id}`
 * (messages, answers, cards with their outcome; open cards stay decidable) and {@link runningTurn}
 * follows a turn that still runs. With {@link AgentAssistantConfig.storageKey} the active
 * conversation is remembered, so a host reopens it after a reload ({@link rememberedSessionId}).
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
  /**
   * Stream events of the conversation seen by any turn; its watermark is where the next turn
   * subscribes from. Each turn keeps its own tracker, so an event of another run is never lost to
   * the turn that follows that run.
   */
  private sequences = new SequenceTracker();
  /** A turn of a reopened conversation that still runs on the server, until {@link runningTurn} takes it. */
  private runningRunId: string | null = null;
  /** Runs whose events a turn of this page streams now or will stream (a confirm's follow-up). */
  private readonly followedRuns = new Set<string>();
  /** Set by {@link detach}: the next teardown of a streaming turn does not cancel it on the server. */
  private detaching = false;
  private readonly _activeSessionId = signal<string | null>(null);
  private readonly _agentName = signal<string | null>(null);
  private readonly _conversations = signal<readonly AgentConversationSummaryDto[]>([]);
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

  /** The person's own conversations of the tenant as `GET /agent-sessions` listed them ({@link refreshSessions}). */
  readonly conversations = this._conversations.asReadonly();

  /** {@link conversations} as the panel's chat list, with their state. */
  readonly sessions = computed<readonly AssistantSessionSummary[]>(() => this._conversations().map(conversation => ({
    id: conversation.sessionId,
    title: conversation.title || conversation.agent?.name || conversation.sessionId,
    createdAt: conversation.lastActivityAt || conversation.createdAt,
    state: conversationState(conversation)
  })));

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
    this.runningRunId = null;
    this.agentId = options?.agentId ?? null;
    this._agentName.set(this.agentId ? this.agentNames.get(this.agentId) ?? null : null);
    this._statusMessage.set(null);
    this._status.set('ready');
    this._lastError.set(null);
    this.remember(null);
  }

  /** Reloads {@link conversations} (`GET /agent-sessions`). Fails with an {@link AgentApiError}. */
  refreshSessions(): Observable<void> {
    return this.api.listSessions().pipe(
      tap(conversations => this._conversations.set(conversations)),
      map(() => undefined));
  }

  /**
   * Makes a saved conversation the active one and returns its thread: the person's messages, the
   * agent's answers and the cards with their outcome (open cards can still be run or discarded).
   * A turn that still runs is left to {@link runningTurn}.
   */
  loadSession(id: string): Observable<AssistantThreadItem[]> {
    return this.api.getSession(id).pipe(map(view => {
      this.sessionId = view.sessionId;
      this._activeSessionId.set(view.sessionId);
      this.agentId = view.agent?.agentRtId ?? null;
      this._agentName.set(view.agent?.name || this._agentName());
      this.sequences = new SequenceTracker(view.lastSequence ?? 0);
      const running = view.status === 'Running'
        ? [...view.turns].reverse().find(turn => turn.status === 'Running' || turn.status === 'Queued')
        : undefined;
      this.runningRunId = running?.runId ?? null;
      this._lastError.set(null);
      if (this._status() !== 'error') {
        this._status.set('ready');
      }
      this.remember(view.sessionId);
      return this.threadOf(view);
    }));
  }

  /** The events of the turn of the reopened conversation that still runs, once; `null` when none. */
  runningTurn(): Observable<AssistantStreamEvent> | null {
    const runId = this.runningRunId;
    this.runningRunId = null;
    // The turn started before this page knew the conversation: replay it from the beginning.
    return this.sessionId && runId ? this.runEvents(this.sessionId, runId, 0) : null;
  }

  /** The next unsubscription of a streaming turn only drops its stream; the server goes on with the turn. */
  detach(): void {
    this.detaching = true;
  }

  /** The conversation remembered for {@link AgentAssistantConfig.storageKey} (e.g. before a reload), or `null`. */
  rememberedSessionId(): string | null {
    const key = this.config.storageKey?.();
    if (!key) {
      return null;
    }
    try {
      return globalThis.localStorage?.getItem(key) || null;
    } catch {
      return null;
    }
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
      const turn = this.turnEvents(request.text, context, clientRequestId, TURN_IN_PROGRESS_RETRIES).subscribe({
        next: event => subscriber.next(event),
        error: (error: unknown) => {
          const code = this.codeOf(error, 'Unknown');
          subscriber.next(agentErrorEvent(code, this.messages));
          this.settleStatus(code);
          subscriber.complete();
        },
        complete: () => subscriber.complete()
      });
      return () => {
        if (!turn.closed) {
          turn.unsubscribe();
          this.detaching = false; // a turn left before its stream started has nothing to keep
          this.settleStatus();
        }
      };
    });
  }

  decideProposal(decision: { kind: 'run' | 'discard'; proposal: AssistantProposal }): Observable<AssistantProposalOutcome> {
    const sessionId = this.sessionId;
    if (!sessionId) {
      return of({ status: 'refused', message: this.messages.errors.SessionNotFound, code: 'SessionNotFound' });
    }
    // A continuation starts within the confirm: its events come after everything seen so far.
    const from = this.sequences.watermark;
    const call$ = decision.kind === 'run'
      ? this.api.confirmProposal(sessionId, decision.proposal.id)
      : this.api.rejectProposal(sessionId, decision.proposal.id);
    return new Observable<AssistantProposalOutcome>(subscriber => call$.subscribe({
      next: response => {
        const outcome = this.outcomeOf(decision.kind, response);
        // Also after a failed execution (ExecutionFailed): the agent continues to fix it and propose again.
        if (response.continuationStatus === 'Started' && response.continuationRunId) {
          // Known from now on: a message that meets TurnInProgress meanwhile only waits for this run, the follow-up shows it.
          this.followedRuns.add(response.continuationRunId);
          outcome.followUp = this.runEvents(sessionId, response.continuationRunId, from);
        }
        subscriber.next(outcome);
      },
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

  /**
   * Starts the turn (a new conversation or a further turn) and streams it. A further turn refused
   * with `TurnInProgress` waits for the turn that runs (and shows it), then is posted again.
   */
  private turnEvents(prompt: string, context: AgentContextChipDto[], clientRequestId: string, retries: number): Observable<AssistantStreamEvent> {
    return defer(() => {
      const from = this.sequences.watermark;
      if (!this.sessionId) {
        return this.resolveAgentId().pipe(
          switchMap(agentRtId => this.api.createSession({ agentRtId, prompt, context, clientRequestId }).pipe(retryTransient())),
          switchMap(response => {
            this.sessionId = response.sessionId;
            this._activeSessionId.set(response.sessionId);
            this._agentName.set(response.agent?.name || this._agentName());
            this.sequences = new SequenceTracker(response.lastSequence ?? 0);
            this.remember(response.sessionId);
            return this.runEvents(response.sessionId, response.runId, response.lastSequence ?? 0);
          }));
      }
      const sessionId = this.sessionId;
      return this.api.postMessage(sessionId, { prompt, context, clientRequestId }).pipe(
        retryTransient(),
        switchMap(response => this.runEvents(sessionId, response.runId, from)),
        catchError((error: unknown) => retries > 0 && this.codeOf(error, 'Unknown') === 'TurnInProgress'
          ? concat(this.runningTurnOf(sessionId, TURN_IN_PROGRESS_RETRIES - retries + 1),
            this.turnEvents(prompt, context, clientRequestId, retries - 1))
          : throwError(() => error)));
    });
  }

  /**
   * The turn that runs on the server now (from the start). When none is stored as running yet (the
   * service refuses a second turn a moment before it records the new one), a short, growing pause.
   */
  private runningTurnOf(sessionId: string, attempt: number): Observable<AssistantStreamEvent> {
    return this.api.getSession(sessionId).pipe(switchMap(view => {
      const running = [...view.turns].reverse().find(turn => turn.status === 'Running' || turn.status === 'Queued');
      if (!running) {
        return timer(TURN_IN_PROGRESS_PAUSE_MS * attempt).pipe(ignoreElements());
      }
      // A run this page streams already is only waited for, so its text does not appear twice.
      return this.runEvents(sessionId, running.runId, 0, this.followedRuns.has(running.runId));
    }));
  }

  /**
   * The panel events of one run of the conversation: subscribes to the conversation stream from
   * `fromSequence`, takes every event of that run exactly once and completes on its `run-end`. An
   * `error` event is passed on and the turn goes on; a lost connection ends the turn with a
   * retryable error. Unsubscribing before the end cancels the run on the server (the Stop button).
   */
  private runEvents(sessionId: string, runId: string, fromSequence: number, silent = false): Observable<AssistantStreamEvent> {
    return new Observable<AssistantStreamEvent>(subscriber => {
      this._status.set('busy');
      if (!silent) {
        this.followedRuns.add(runId);
      }
      const seen = new SequenceTracker(fromSequence);
      // A container, so a turn that ends during the synchronous replay still drops its stream.
      const stream = new Subscription();
      let finished = false;
      const finish = (error?: AgentAssistantErrorCode): void => {
        if (finished) {
          return;
        }
        finished = true;
        stream.unsubscribe();
        if (!silent) {
          this.followedRuns.delete(runId);
        }
        if (error && !silent) {
          subscriber.next(agentErrorEvent(error, this.messages));
        }
        this.settleStatus(error);
        subscriber.complete();
      };
      // AB#10472: a lost connection or a 503 is followed again (another replica of the service may run
      // or have finished the turn), up to STREAM_RECOVERY_DELAYS_MS; only then does the turn end with
      // the retryable error.
      let recoveries = 0;
      let pause: ReturnType<typeof setTimeout> | null = null;
      let poll: ReturnType<typeof setInterval> | null = null;
      stream.add(() => {
        if (pause) {
          clearTimeout(pause);
        }
        if (poll) {
          clearInterval(poll);
        }
      });
      const lost = (code: AgentAssistantErrorCode, error?: unknown): void => {
        if (finished) {
          return;
        }
        const transient = error === undefined ? code === 'Disconnected' || code === 'RunnerUnavailable' : isTransientAgentError(error);
        if (silent || !transient || recoveries >= STREAM_RECOVERY_DELAYS_MS.length) {
          finish(code);
          return;
        }
        const delay = STREAM_RECOVERY_DELAYS_MS[recoveries++];
        pause = setTimeout(() => {
          pause = null;
          check(true);
        }, delay);
      };
      // Reads the turn: still running -> follow its stream again (and keep reading its state, in case
      // another replica runs it); ended -> the page missed its end, the host reloads the conversation.
      const check = (resubscribe: boolean): void => {
        if (finished) {
          return;
        }
        stream.add(this.api.getSession(sessionId).subscribe({
          next: view => {
            const turn = view.turns.find(candidate => candidate.runId === runId);
            if (turn && (turn.status === 'Running' || turn.status === 'Queued')) {
              if (resubscribe) {
                // Followed again: a later loss (a second rollout) gets the whole recovery budget again.
                recoveries = 0;
                listen(seen.watermark);
                poll ??= setInterval(() => check(false), STREAM_RECOVERY_POLL_MS);
              }
              return;
            }
            if (!silent) {
              // A silent wait (TurnInProgress) only waits for the end; the turn it waits for is not this page's.
              subscriber.next({ type: 'resync' });
            }
            finish();
          },
          error: (error: unknown) => {
            if (resubscribe) {
              lost(this.codeOf(error, 'Disconnected'), error);
            }
          }
        }));
      };
      // The hub reconnected by itself: a new process of the service may have taken over and no longer runs the turn,
      // so no run-end would ever come (AB#10472). Read the turn now and keep reading it until it ended.
      const reconnected = (): void => {
        if (finished) {
          return;
        }
        check(false);
        poll ??= setInterval(() => check(false), STREAM_RECOVERY_POLL_MS);
      };
      const listen = (from: number): void => {
        stream.add(this.api.subscribe(sessionId, from, reconnected).subscribe({
          next: envelope => {
            if (finished || !seen.accept(envelope.sequence)) {
              return; // a duplicate at the replay seam; a replayed event below a live one still counts
            }
            if (this.sessionId === sessionId) {
              this.sequences.accept(envelope.sequence);
            }
            if (envelope.runId !== runId) {
              return;
            }
            const event = envelope.event;
            if (event.type === 'run-end') {
              finish();
              return;
            }
            if (silent) {
              return;
            }
            if (event.type === 'error') {
              subscriber.next(agentErrorEvent(event.code, this.messages));
              this.settleStatus(event.code);
              if (this._status() !== 'error') {
                this._status.set('busy');
              }
              return;
            }
            const mapped = mapAgentStreamEvent(event, this.messages);
            if (mapped) {
              subscriber.next(mapped);
            }
          },
          error: (error: unknown) => lost(this.codeOf(error, 'Disconnected'), error),
          complete: () => lost('Disconnected')
        }));
      };
      listen(fromSequence);
      return () => {
        if (!finished) {
          // Stopped by the person: cancel the running turn on the server, then drop the stream.
          finished = true;
          stream.unsubscribe();
          if (!silent) {
            this.followedRuns.delete(runId);
          }
          if (this.detaching) {
            this.detaching = false; // another chat was opened: the turn goes on on the server
          } else {
            this.api.cancel(sessionId).subscribe({ error: () => undefined });
          }
          this.settleStatus();
        }
      };
    });
  }

  /** The thread of a conversation as `GET /agent-sessions/{id}` describes it. */
  private threadOf(view: AgentSessionViewDto): AssistantThreadItem[] {
    const items: AssistantThreadItem[] = [];
    const placed = new Set<string>();
    const cardsOf = (runId: string | null): void => {
      for (const entry of view.proposals) {
        if (!entry.proposal || placed.has(entry.proposalId) || (runId !== null && entry.runId !== runId)) {
          continue;
        }
        placed.add(entry.proposalId);
        items.push(this.cardOf(entry));
      }
    };
    // The last turn the person typed: a retryable failure there offers Retry with its prompt (AB#10472).
    const lastTyped = [...view.turns].reverse().find(turn => !turn.continuation && turn.prompt);
    for (const turn of view.turns) {
      if (!turn.continuation && turn.prompt) {
        items.push({ kind: 'user', id: `user:${turn.runId}`, text: turn.prompt });
      }
      // A turn that failed without an answer stores its error code as its outcome (e.g. RunnerUnavailable after a
      // restart, AB#10472): show the code's message, never the bare code.
      const failedWith = turn.status === 'Failed' || turn.status === 'Cancelled'
        ? AGENT_ERROR_CODES.find(code => code === turn.answer?.trim())
        : undefined;
      if (failedWith) {
        const retry = turn === lastTyped && turn === view.turns.at(-1) && RETRYABLE_AGENT_ERROR_CODES.includes(failedWith)
          ? turn.prompt
          : undefined;
        items.push({
          kind: 'error', id: `error:${turn.runId}`, text: this.messages.errors[failedWith] ?? this.messages.errors.Unknown,
          ...(retry ? { retry } : {})
        });
      } else if (turn.answer) {
        items.push({ kind: 'assistant', id: `answer:${turn.runId}`, markdown: turn.answer, streaming: false });
      }
      cardsOf(turn.runId);
    }
    cardsOf(null);
    return items;
  }

  /** A card of a reopened conversation with its decision: open cards stay decidable. */
  private cardOf(entry: AgentProposalViewDto): AssistantThreadItem {
    const mapped = mapAgentStreamEvent({ type: 'proposal', proposal: entry.proposal! }, this.messages) as Extract<AssistantStreamEvent, { type: 'proposal' }>;
    const id = `proposal:${entry.proposalId}`;
    switch (entry.status) {
      case 'Executed':
        return {
          kind: 'proposal', id, proposal: mapped.proposal, decision: 'run',
          outcome: { status: 'executed', auditLink: entry.actionRecordRtId ? this.config.auditLink?.(entry.actionRecordRtId) ?? null : null }
        };
      case 'Refused':
        if (!entry.code || entry.code === REJECTED_BY_USER) {
          return { kind: 'proposal', id, proposal: mapped.proposal, decision: 'discard', outcome: { status: 'refused', message: this.messages.discarded } };
        }
        return { kind: 'proposal', id, proposal: mapped.proposal, decision: 'run', outcome: this.outcomeOf('run', { status: 'Refused', code: entry.code as AgentProposalRefusalCode }) };
      case 'Expired':
        return { kind: 'proposal', id, proposal: mapped.proposal, decision: 'run', outcome: this.outcomeOf('run', { status: 'Expired', code: 'ProposalExpired' }) };
      default:
        return { kind: 'proposal', id, proposal: mapped.proposal, decision: null };
    }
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

  /** Keeps the active conversation for {@link rememberedSessionId}; `null` forgets it. */
  private remember(sessionId: string | null): void {
    const key = this.config.storageKey?.();
    if (!key) {
      return;
    }
    try {
      if (sessionId) {
        globalThis.localStorage?.setItem(key, sessionId);
      } else {
        globalThis.localStorage?.removeItem(key);
      }
    } catch {
      // Storage may be unavailable (private mode, quota): the conversation is then not remembered.
    }
  }

  private codeOf(error: unknown, fallback: AgentAssistantErrorCode): AgentAssistantErrorCode {
    return error instanceof AgentApiError && error.code !== 'Unknown' ? error.code : fallback;
  }

  private isAvailable(): boolean {
    return this.config.available ? this.config.available() : true;
  }

}

/** How often a message refused with `TurnInProgress` waits for the running turn and is posted again. */
const TURN_IN_PROGRESS_RETRIES = 3;

/**
 * Pauses before the stream of a running turn is followed again after its connection was lost or
 * the service answered 503 (AB#10472): about half a minute in all, long enough for a rollout to
 * hand over to the next replica of the AI service.
 */
export const STREAM_RECOVERY_DELAYS_MS: readonly number[] = [1000, 2000, 4000, 8000, 15000];

/** While a followed turn runs where this page gets no events (another replica), its state is read this often. */
export const STREAM_RECOVERY_POLL_MS = 5000;

/** Pauses before a start or a message refused before any turn started (503, RunnerUnavailable) is sent again. */
export const TRANSIENT_SEND_DELAYS_MS: readonly number[] = [1000, 3000, 6000];

/**
 * True for a failure a moment later can heal (AB#10472): the service is restarting or not reachable
 * (`RunnerUnavailable`, `Disconnected`, HTTP 0, 502, 503, 504). Never for a refusal of the request.
 */
export function isTransientAgentError(error: unknown): boolean {
  if (!(error instanceof AgentApiError)) {
    return false;
  }
  if (error.code === 'RunnerUnavailable' || error.code === 'Disconnected') {
    return true;
  }
  return error.code === 'Unknown' && error.status !== undefined && [0, 502, 503, 504].includes(error.status);
}

/**
 * True for a refusal that guarantees no turn started: the service said `RunnerUnavailable` (it drains
 * or cannot reach its runner), or the proxy answered 503 because no replica was ready. A lost answer
 * (HTTP 0, `Disconnected`) or a proxy timeout (502, 504) is not one of them: the request may have
 * started a turn on a replica, and the idempotency of `clientRequestId` holds only within that replica
 * (Kassandra AB#8452 round 1), so such a failure is shown with Retry instead of being sent again.
 */
export function isRefusedBeforeAnyTurn(error: unknown): boolean {
  return error instanceof AgentApiError &&
    (error.code === 'RunnerUnavailable' || (error.code === 'Unknown' && error.status === 503));
}

/**
 * Sends a start or a message again after a refusal that started no turn ({@link isRefusedBeforeAnyTurn}),
 * with the same `clientRequestId`.
 */
function retryTransient<T>(): MonoTypeOperatorFunction<T> {
  return retry<T>({
    count: TRANSIENT_SEND_DELAYS_MS.length,
    delay: (error: unknown, attempt: number) => isRefusedBeforeAnyTurn(error)
      ? timer(TRANSIENT_SEND_DELAYS_MS[attempt - 1])
      : throwError(() => error)
  });
}

/** Pause before posting again when no running turn was found yet, times the attempt. */
const TURN_IN_PROGRESS_PAUSE_MS = 1000;

/** Outcome code of a proposal the person discarded. */
const REJECTED_BY_USER = 'RejectedByUser';

/** The panel state of a listed conversation. */
export function conversationState(conversation: AgentConversationSummaryDto): AssistantSessionSummary['state'] {
  switch (conversation.state) {
    case 'Running': return 'working';
    case 'AwaitingConfirmation': return 'awaiting-confirmation';
    default: return 'done';
  }
}
