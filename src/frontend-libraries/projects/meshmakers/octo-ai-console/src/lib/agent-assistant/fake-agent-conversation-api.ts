import { Observable, Subject, defer, of, throwError } from 'rxjs';
import {
  AgentContextChipDto,
  AgentErrorCode,
  AgentProposalDecisionResponseDto,
  AgentProposalDto,
  AgentProposalRefusalCode,
  AgentStreamEnvelopeDto,
  AgentStreamEventDto,
  BUILDER_AGENT_WELL_KNOWN_NAME,
  CancelAgentTurnResponseDto,
  ChatAgentDto,
  CreateAgentSessionRequestDto,
  CreateAgentSessionResponseDto,
  PostAgentMessageRequestDto,
  PostAgentMessageResponseDto
} from './agent-contract';
import { AgentApiError, AgentConversationApi } from './agent-conversation-api';

/** Behaviour of {@link FakeAgentConversationApi}; every member is optional. */
export interface FakeAgentConversationOptions {
  /** Agents of `GET /agents/chat`; default: one enabled Propose-mode builder agent. */
  agents?: ChatAgentDto[];
  /** Every call fails with this contract code (e.g. `AiNotEnabled`, `NotAuthorized`). */
  failWith?: AgentErrorCode;
  /**
   * Starting a conversation (`POST /agent-sessions`) fails with this code; the agent list works.
   * This is how the AI service answers a tenant over its spend cap: only the start checks the budget.
   */
  failStartWith?: AgentErrorCode;
  /** Only the turns fail with this code, as an `error` event followed by `run-end` Failed. */
  failTurnWith?: AgentErrorCode;
  /** Confirming a proposal is refused with this code instead of executed. */
  refuseConfirmWith?: AgentProposalRefusalCode;
  /** Confirming a proposal fails with this REST error (e.g. `RunnerUnavailable`, the 503 after the confirm timeout). */
  failConfirmWith?: AgentErrorCode;
  /** Milliseconds between two stream events of a turn; 0 (default) = all at once. */
  eventDelayMs?: number;
  /** The turn's events; default: a short answer, one tool call and one proposal. */
  script?: (prompt: string, context: AgentContextChipDto[]) => AgentStreamEventDto[];
}

export const FAKE_BUILDER_AGENT: ChatAgentDto = {
  agentRtId: 'fake-builder-agent', wellKnownName: BUILDER_AGENT_WELL_KNOWN_NAME, name: 'System Builder',
  description: 'Builds data models, pipelines and dashboards from a description', version: '1.0.0',
  enabled: true, writeMode: 'Propose'
};

/** Default turn: answer text, a read tool call and one proposal (never a write). */
export function defaultFakeAgentScript(prompt: string): AgentStreamEventDto[] {
  const proposal: AgentProposalDto = {
    id: `fake-proposal-${Math.random().toString(36).slice(2, 10)}`,
    title: 'Create the data model for your need',
    description: 'Adds a construction kit type for what you described. Nothing changes before you run it.',
    toolName: 'create_ck_type',
    parameters: [{ name: 'need', value: prompt.slice(0, 80) }],
    writes: true,
    risk: 'Low',
    status: 'Proposed'
  };
  return [
    { type: 'message-delta', messageId: 'm1', text: 'Let me look at your tenant first. ' },
    { type: 'tool-call', call: { callId: 'c1', toolName: 'list_ck_models', status: 'Pending', startedAt: new Date().toISOString() } },
    { type: 'tool-call', call: { callId: 'c1', toolName: 'list_ck_models', status: 'Succeeded', startedAt: new Date().toISOString(), durationMs: 120, result: 'System models only' } },
    { type: 'message-delta', messageId: 'm1', text: 'Here is a first proposal.' },
    { type: 'proposal', proposal },
    { type: 'message-end', messageId: 'm1' }
  ];
}

/**
 * Message and tool-call ids of a scripted turn, made unique per turn (`<runId>:<id>`): a script may
 * reuse `m1` / `c1` in every turn, but the panel merges deltas by message id, so a second answer
 * with the same id would be appended to the first bubble.
 */
function perTurnIds(event: AgentStreamEventDto, runId: string): AgentStreamEventDto {
  switch (event.type) {
    case 'message-delta':
    case 'message-end':
      return { ...event, messageId: `${runId}:${event.messageId}` };
    case 'tool-call':
      return { ...event, call: { ...event.call, callId: `${runId}:${event.call.callId}` } };
    default:
      return event;
  }
}

/**
 * Named states of the fake for manual testing (a host maps a dev-only switch onto them, never in
 * production): every refusal and error the onboarding and the panel must show.
 */
export const FAKE_AGENT_SCENARIOS = [
  'default', 'ai-not-enabled', 'spend-cap', 'not-authorized', 'agent-missing', 'agent-disabled',
  'turn-error', 'runner-unavailable', 'spend-cap-turn', 'high-risk', 'stale', 'expired', 'missing-rights',
  'execution-failed', 'confirm-timeout'
] as const;

export type FakeAgentScenario = typeof FAKE_AGENT_SCENARIOS[number];

/** The scenario name of a switch value, or `null` for an unknown or empty value. */
export function parseFakeAgentScenario(value: string | null | undefined): FakeAgentScenario | null {
  const text = (value ?? '').trim().toLowerCase();
  return (FAKE_AGENT_SCENARIOS as readonly string[]).includes(text) ? text as FakeAgentScenario : null;
}

/** Default turn, but its proposal is `High` risk (the host's typed confirmation asks first). */
export function highRiskFakeAgentScript(prompt: string): AgentStreamEventDto[] {
  return defaultFakeAgentScript(prompt).map(event => event.type === 'proposal'
    ? { ...event, proposal: { ...event.proposal, title: 'Delete the existing data model', risk: 'High' } }
    : event);
}

/** Options of {@link FakeAgentConversationApi} for a scenario (`default` = none). */
export function fakeAgentScenarioOptions(scenario: FakeAgentScenario): FakeAgentConversationOptions {
  switch (scenario) {
    case 'ai-not-enabled': return { failWith: 'AiNotEnabled' };
    // As the AI service does it: the agent list works, starting a conversation answers 429.
    case 'spend-cap': return { failStartWith: 'AiSpendCapReached' };
    case 'not-authorized': return { failWith: 'NotAuthorized' };
    case 'agent-missing': return { agents: [] };
    case 'agent-disabled': return { agents: [{ ...FAKE_BUILDER_AGENT, enabled: false }] };
    case 'turn-error': return { failTurnWith: 'AgentUnavailable' };
    case 'runner-unavailable': return { failTurnWith: 'RunnerUnavailable' };
    case 'spend-cap-turn': return { failTurnWith: 'AiSpendCapReached' };
    case 'execution-failed': return { refuseConfirmWith: 'ExecutionFailed' };
    case 'confirm-timeout': return { failConfirmWith: 'RunnerUnavailable' };
    case 'high-risk': return { script: highRiskFakeAgentScript };
    case 'stale': return { refuseConfirmWith: 'ProposalStale' };
    case 'expired': return { refuseConfirmWith: 'ProposalExpired' };
    case 'missing-rights': return { refuseConfirmWith: 'MissingRights' };
    default: return {};
  }
}

interface FakeSession {
  agentRtId: string;
  history: AgentStreamEnvelopeDto[];
  live: Subject<AgentStreamEnvelopeDto>;
  runId: string | null;
  turns: number;
  timers: ReturnType<typeof setTimeout>[];
  proposals: Set<string>;
}

/**
 * In-memory {@link AgentConversationApi} that answers with exactly the shapes of contract v1:
 * envelopes with strictly increasing sequences, replay on subscribe, `run-start` / `run-end`
 * around each turn, contract error codes, idempotent `clientRequestId`. For local development
 * against no backend and for specs; a host selects it by configuration. Never writes anything.
 */
export class FakeAgentConversationApi implements AgentConversationApi {
  private readonly sessions = new Map<string, FakeSession>();
  private readonly requests = new Map<string, CreateAgentSessionResponseDto>();
  private counter = 0;

  constructor(private readonly options: FakeAgentConversationOptions = {}) {}

  listChatAgents(): Observable<ChatAgentDto[]> {
    return this.call(() => of(this.agents()));
  }

  createSession(request: CreateAgentSessionRequestDto): Observable<CreateAgentSessionResponseDto> {
    return this.call(() => {
      if (this.options.failStartWith) {
        throw new AgentApiError(this.options.failStartWith, this.options.failStartWith);
      }
      if (request.clientRequestId && this.requests.has(request.clientRequestId)) {
        return of(this.requests.get(request.clientRequestId)!);
      }
      this.validate(request.prompt, request.context);
      const agent = this.agents().find(candidate => candidate.agentRtId === request.agentRtId);
      if (!agent) {
        throw new AgentApiError('AgentUnavailable', 'Agent not found', 404);
      }
      if (!agent.enabled) {
        throw new AgentApiError('AgentDisabled', 'Agent is disabled', 409);
      }
      if (agent.writeMode !== 'Propose') {
        throw new AgentApiError('NotAuthorized', 'Only Propose-mode agents in v1', 403);
      }
      const sessionId = `fake-session-${++this.counter}`;
      const session: FakeSession = { agentRtId: agent.agentRtId, history: [], live: new Subject(), runId: null, turns: 0, timers: [], proposals: new Set() };
      this.sessions.set(sessionId, session);
      const runId = this.startTurn(sessionId, session, request.prompt, request.context ?? []);
      const response: CreateAgentSessionResponseDto = {
        sessionId, runId,
        agent: { agentRtId: agent.agentRtId, wellKnownName: agent.wellKnownName, name: agent.name, version: agent.version, writeMode: agent.writeMode },
        status: 'Running', createdAt: new Date().toISOString(), lastSequence: 0
      };
      if (request.clientRequestId) {
        this.requests.set(request.clientRequestId, response);
      }
      return of(response);
    });
  }

  postMessage(sessionId: string, request: PostAgentMessageRequestDto): Observable<PostAgentMessageResponseDto> {
    return this.call(() => {
      const session = this.session(sessionId);
      this.validate(request.prompt, request.context);
      if (session.runId) {
        throw new AgentApiError('TurnInProgress', 'A turn is still running', 409);
      }
      return of({ runId: this.startTurn(sessionId, session, request.prompt, request.context ?? []) });
    });
  }

  cancel(sessionId: string): Observable<CancelAgentTurnResponseDto> {
    return this.call(() => {
      const session = this.session(sessionId);
      const runId = session.runId;
      if (runId) {
        session.timers.forEach(timer => clearTimeout(timer));
        session.timers = [];
        this.emit(sessionId, session, runId, { type: 'run-end', runId, status: 'Cancelled' });
        session.runId = null;
      }
      return of({ runId });
    });
  }

  confirmProposal(sessionId: string, proposalId: string): Observable<AgentProposalDecisionResponseDto> {
    return this.call(() => {
      this.proposal(sessionId, proposalId);
      if (this.options.failConfirmWith) {
        return throwError(() => new AgentApiError(this.options.failConfirmWith!, this.options.failConfirmWith!, 503));
      }
      const code = this.options.refuseConfirmWith;
      if (code) {
        return of({ status: code === 'ProposalExpired' ? 'Expired' : 'Refused', code } as AgentProposalDecisionResponseDto);
      }
      return of({ status: 'Executed', actionRecordRtId: `fake-action-record-${proposalId}` } as AgentProposalDecisionResponseDto);
    });
  }

  rejectProposal(sessionId: string, proposalId: string): Observable<AgentProposalDecisionResponseDto> {
    return this.call(() => {
      this.proposal(sessionId, proposalId);
      return of({ status: 'Refused' } as AgentProposalDecisionResponseDto);
    });
  }

  subscribe(sessionId: string, lastSeenSequence: number): Observable<AgentStreamEnvelopeDto> {
    return this.call(() => {
      const session = this.session(sessionId);
      return new Observable<AgentStreamEnvelopeDto>(subscriber => {
        session.history.filter(envelope => envelope.sequence > lastSeenSequence).forEach(envelope => subscriber.next(envelope));
        const live = session.live.subscribe(envelope => subscriber.next(envelope));
        return () => live.unsubscribe();
      });
    });
  }

  /** Simulates a lost stream connection: every subscriber of the conversation gets `Disconnected`. */
  disconnect(sessionId: string): void {
    const session = this.session(sessionId);
    session.live.error(new AgentApiError('Disconnected', 'The stream connection was closed'));
    session.live = new Subject();
  }

  private startTurn(sessionId: string, session: FakeSession, prompt: string, context: AgentContextChipDto[]): string {
    session.turns += 1;
    const runId = `${sessionId}-run-${session.turns}`;
    session.runId = runId;
    const failure = this.options.failTurnWith;
    const events: AgentStreamEventDto[] = [
      { type: 'run-start', runId, agentRtId: session.agentRtId },
      ...(failure
        ? [{ type: 'error', code: failure, message: failure } as AgentStreamEventDto, { type: 'run-end', runId, status: 'Failed' } as AgentStreamEventDto]
        : [...(this.options.script ?? defaultFakeAgentScript)(prompt.trim(), context).map(event => perTurnIds(event, runId)),
          { type: 'run-end', runId, status: 'Completed', usage: { inputTokens: 100, outputTokens: 50, model: 'fake' } } as AgentStreamEventDto])
    ];
    const delay = this.options.eventDelayMs ?? 0;
    if (delay <= 0) {
      events.forEach(event => this.emit(sessionId, session, runId, event));
    } else {
      events.forEach((event, index) => session.timers.push(setTimeout(() => this.emit(sessionId, session, runId, event), delay * (index + 1))));
    }
    return runId;
  }

  private emit(sessionId: string, session: FakeSession, runId: string, event: AgentStreamEventDto): void {
    if (event.type === 'proposal') {
      session.proposals.add(event.proposal.id);
    }
    if (event.type === 'run-end') {
      session.runId = null;
    }
    const envelope: AgentStreamEnvelopeDto = { sessionId, runId, sequence: session.history.length + 1, at: new Date().toISOString(), event };
    session.history.push(envelope);
    session.live.next(envelope);
  }

  private validate(prompt: string, context: AgentContextChipDto[] | undefined): void {
    const length = (prompt ?? '').trim().length;
    if (length < 1 || length > 8000 || (context?.length ?? 0) > 10) {
      throw new AgentApiError('InvalidRequest', 'Invalid request', 400);
    }
  }

  private session(sessionId: string): FakeSession {
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new AgentApiError('SessionNotFound', 'Session not found', 404);
    }
    return session;
  }

  private proposal(sessionId: string, proposalId: string): void {
    if (!this.session(sessionId).proposals.has(proposalId)) {
      throw new AgentApiError('SessionNotFound', 'Proposal not found', 404);
    }
  }

  private agents(): ChatAgentDto[] {
    return this.options.agents ?? [FAKE_BUILDER_AGENT];
  }

  private call<T>(body: () => Observable<T>): Observable<T> {
    return defer(() => {
      if (this.options.failWith) {
        return throwError(() => new AgentApiError(this.options.failWith!, this.options.failWith!));
      }
      try {
        return body();
      } catch (error: unknown) {
        return throwError(() => error);
      }
    });
  }
}
