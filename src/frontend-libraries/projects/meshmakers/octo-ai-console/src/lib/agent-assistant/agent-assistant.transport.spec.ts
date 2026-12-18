import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { AssistantContextChip, AssistantProposalOutcome, AssistantStreamEvent, AssistantThreadItem } from '@meshmakers/shared-ui/assistant-core';
import { Observable, Subject, defer, of, throwError } from 'rxjs';
import { AGENT_ERROR_CODES, AGENT_PROPOSAL_REFUSAL_CODES, AgentConversationSummaryDto, AgentProposalDecisionResponseDto, AgentProposalViewDto, AgentSessionViewDto, AgentStreamEnvelopeDto, CreateAgentSessionRequestDto, PostAgentMessageRequestDto } from './agent-contract';
import { AGENT_ERROR_EVENT_FIXTURE, AGENT_STREAM_FIXTURE } from './agent-contract.fixture';
import { AGENT_ASSISTANT_CONFIG, AgentAssistantConfig, AgentAssistantTransport, mapAgentStreamEvent } from './agent-assistant.transport';
import { PROPOSAL_PARAMETER_MAX_LENGTH, proposalParameterText } from './agent-proposal.mapping';
import { AGENT_ASSISTANT_MESSAGES, BLOCKING_AGENT_ERROR_CODES, DEFAULT_AGENT_ASSISTANT_MESSAGES } from './agent-assistant.messages';
import { AGENT_CONVERSATION_API, AgentApiError, AgentConversationApi } from './agent-conversation-api';
import { FAKE_AGENT_SCENARIOS, FAKE_BUILDER_AGENT, FakeAgentConversationApi, FakeAgentConversationOptions, FakeAgentScenario, fakeAgentScenarioOptions, parseFakeAgentScenario } from './fake-agent-conversation-api';

const CHIPS: AssistantContextChip[] = [
  { id: 'tenant:t1', kind: 'tenant', label: 'Tenant: t1', value: 't1' },
  { id: 'entity:e1', kind: 'entity', label: 'Machine 1', value: 'e1', ckTypeId: 'System/Entity' }
];

/** A hand-driven API: the spec pushes envelopes into `stream`. */
class StubApi implements AgentConversationApi {
  stream = new Subject<AgentStreamEnvelopeDto>();
  created: CreateAgentSessionRequestDto[] = [];
  posted: PostAgentMessageRequestDto[] = [];
  subscriptions: { sessionId: string; lastSeenSequence: number }[] = [];
  cancelled: string[] = [];
  listChatAgents = vi.fn(() => of([FAKE_BUILDER_AGENT]));
  createSession = vi.fn((request: CreateAgentSessionRequestDto) => {
    this.created.push(request);
    return of({ sessionId: 's-1', runId: 'r-1', agent: FAKE_BUILDER_AGENT, status: 'Running' as const, createdAt: '', lastSequence: 0 });
  });
  postMessage = vi.fn((_sessionId: string, request: PostAgentMessageRequestDto) => {
    this.posted.push(request);
    return of({ runId: 'r-2' });
  });
  cancel = vi.fn((sessionId: string) => {
    this.cancelled.push(sessionId);
    return of({ runId: 'r-1' });
  });
  confirmProposal = vi.fn(() => of({ status: 'Executed' as const, actionRecordRtId: 'ar-1' }));
  rejectProposal = vi.fn(() => of({ status: 'Refused' as const }));
  listProposals = vi.fn(() => of([] as AgentProposalViewDto[]));
  listSessions = vi.fn(() => of([] as AgentConversationSummaryDto[]));
  getSession = vi.fn((sessionId: string): Observable<AgentSessionViewDto> => of({
    sessionId, agent: FAKE_BUILDER_AGENT, status: 'Idle' as const, createdAt: '', lastSequence: 0, turns: [], proposals: []
  }));
  /** The hub's callback after an automatic reconnect of the last subscription. */
  reconnected: (() => void) | undefined;
  subscribe = vi.fn((sessionId: string, lastSeenSequence: number, onReconnected?: () => void): Observable<AgentStreamEnvelopeDto> => {
    this.subscriptions.push({ sessionId, lastSeenSequence });
    this.reconnected = onReconnected;
    return this.stream.asObservable();
  });
}

function setup(api: AgentConversationApi, config?: AgentAssistantConfig): AgentAssistantTransport {
  TestBed.configureTestingModule({
    providers: [
      AgentAssistantTransport,
      { provide: AGENT_CONVERSATION_API, useValue: api },
      ...(config ? [{ provide: AGENT_ASSISTANT_CONFIG, useValue: config }] : [])
    ]
  });
  return TestBed.inject(AgentAssistantTransport);
}

function collect(observable: Observable<AssistantStreamEvent>): { events: AssistantStreamEvent[]; done: () => boolean } {
  const events: AssistantStreamEvent[] = [];
  let completed = false;
  observable.subscribe({ next: event => events.push(event), complete: () => (completed = true) });
  return { events, done: () => completed };
}

describe('AgentAssistantTransport', () => {
  it('maps the contract fixture 1:1 onto the panel events, in order, and completes on run-end', () => {
    const api = new StubApi();
    const transport = setup(api);
    const turn = collect(transport.send({ text: 'Hello', context: CHIPS }));
    expect(transport.status()).toBe('busy');

    AGENT_STREAM_FIXTURE.forEach(envelope => api.stream.next(envelope));

    expect(turn.events.map(event => event.type)).toEqual(['message-delta', 'tool-call', 'tool-call', 'tool-call', 'message-delta', 'proposal', 'message-end']);
    expect(turn.events[0]).toEqual({ type: 'message-delta', messageId: 'm-1', text: 'Looking at ' });
    expect(turn.events[3]).toMatchObject({ type: 'tool-call', call: { callId: 'c-2', status: 'Refused', result: DEFAULT_AGENT_ASSISTANT_MESSAGES.toolRefusals.ToolNotGranted } });
    expect(turn.events[5]).toEqual({
      type: 'proposal',
      proposal: { id: 'ar-1', title: 'Create type Machine', description: 'Adds a type', toolName: 'create_ck_type', parameters: [{ name: 'name', value: 'Machine' }], writes: true, risk: 'Medium' }
    });
    expect(turn.done()).toBe(true);
    expect(transport.status()).toBe('ready');
  });

  it('starts the conversation with the builder agent, the text and the remaining chips without id/label', () => {
    const api = new StubApi();
    const transport = setup(api);

    collect(transport.send({ text: 'Track my machines', context: CHIPS }));

    expect(api.created).toEqual([expect.objectContaining({
      agentRtId: FAKE_BUILDER_AGENT.agentRtId, prompt: 'Track my machines',
      context: [{ kind: 'tenant', value: 't1' }, { kind: 'entity', value: 'e1', ckTypeId: 'System/Entity' }]
    })]);
    expect(api.created[0].clientRequestId).toBeTruthy();
    expect(api.subscriptions).toEqual([{ sessionId: 's-1', lastSeenSequence: 0 }]);
    expect(transport.activeSessionId()).toBe('s-1');
  });

  it('newSession({ agentId }) talks to that agent; the next send posts a turn to the same session', () => {
    const api = new StubApi();
    const transport = setup(api);
    transport.newSession({ agentId: 'agent-7' });

    collect(transport.send({ text: 'first', context: [] }));
    AGENT_STREAM_FIXTURE.forEach(envelope => api.stream.next(envelope));
    collect(transport.send({ text: 'second', context: [] }));

    expect(api.listChatAgents).not.toHaveBeenCalled();
    expect(api.created[0].agentRtId).toBe('agent-7');
    expect(api.posted.map(request => request.prompt)).toEqual(['second']);
    expect(api.subscriptions[1]).toEqual({ sessionId: 's-1', lastSeenSequence: 9 });
  });

  it('drops envelopes of other runs and duplicates at the replay seam', () => {
    const api = new StubApi();
    const transport = setup(api);
    const turn = collect(transport.send({ text: 'x', context: [] }));

    api.stream.next(AGENT_STREAM_FIXTURE[1]);
    api.stream.next(AGENT_STREAM_FIXTURE[1]);
    api.stream.next({ ...AGENT_STREAM_FIXTURE[5], runId: 'other', sequence: 6 });

    expect(turn.events).toHaveLength(1);
  });

  it('takes replayed events that a live event overtook, each exactly once (reconnect replay)', () => {
    const api = new StubApi();
    const transport = setup(api);
    const turn = collect(transport.send({ text: 'x', context: [] }));

    api.stream.next(AGENT_STREAM_FIXTURE[1]); // 2: "Looking at "
    api.stream.next(AGENT_STREAM_FIXTURE[6]); // live 7 (proposal) overtakes the replay
    [2, 3, 4, 5].forEach(index => api.stream.next(AGENT_STREAM_FIXTURE[index])); // replayed 3..6
    [1, 2, 3, 4, 5, 6].forEach(index => api.stream.next(AGENT_STREAM_FIXTURE[index])); // a second replay: all duplicates

    const proposals = turn.events.filter(event => event.type === 'proposal');
    const text = turn.events
      .filter((event): event is Extract<AssistantStreamEvent, { type: 'message-delta' }> => event.type === 'message-delta')
      .map(event => event.text).join('');
    expect(proposals).toHaveLength(1);
    expect(text).toBe('Looking at your tenant.');
    expect(turn.events).toHaveLength(6);
  });

  it('re-subscribes the next turn from the highest sequence below which every event was applied', () => {
    const api = new StubApi();
    const transport = setup(api);
    collect(transport.send({ text: 'x', context: [] }));
    api.stream.next(AGENT_STREAM_FIXTURE[0]); // 1
    api.stream.next(AGENT_STREAM_FIXTURE[1]); // 2
    api.stream.next(AGENT_STREAM_FIXTURE[6]); // 7, while 3..6 are still missing

    collect(transport.send({ text: 'next', context: [] }));

    expect(api.subscriptions[1]).toEqual({ sessionId: 's-1', lastSeenSequence: 2 });
  });

  describe('proposal parameters (any JSON value in contract v1)', () => {
    it('shows an object or array value as compact JSON, never [object Object] (seen live with import_ck_model)', () => {
      const event = mapAgentStreamEvent({
        type: 'proposal',
        proposal: {
          id: 'ar-1', title: 'Run import_ck_model', description: '', toolName: 'import_ck_model', writes: true, risk: 'Medium', status: 'Proposed',
          parameters: [
            { name: 'files', value: [{ name: 'ck-press-1.yaml', content: 'modelId: Press-1.0.0' }] },
            { name: 'name', value: 'Machine' },
            { name: 'count', value: 3 },
            { name: 'empty', value: null }
          ]
        }
      }, DEFAULT_AGENT_ASSISTANT_MESSAGES) as Extract<AssistantStreamEvent, { type: 'proposal' }>;
      expect(event.proposal.parameters).toEqual([
        { name: 'files', value: '[{"name":"ck-press-1.yaml","content":"modelId: Press-1.0.0"}]' },
        { name: 'name', value: 'Machine' },
        { name: 'count', value: '3' },
        { name: 'empty', value: 'null' }
      ]);
    });

    it('cuts a long value with an ellipsis', () => {
      const text = proposalParameterText('x'.repeat(PROPOSAL_PARAMETER_MAX_LENGTH + 50));
      expect(text).toHaveLength(PROPOSAL_PARAMETER_MAX_LENGTH);
      expect(text.endsWith('…')).toBe(true);
      expect(proposalParameterText(undefined)).toBe('');
    });

    it('keeps the full value of a cut parameter for Edit', () => {
      const long = 'y'.repeat(PROPOSAL_PARAMETER_MAX_LENGTH + 10);
      const event = mapAgentStreamEvent({
        type: 'proposal',
        proposal: {
          id: 'ar-1', title: 't', description: '', toolName: 'x', writes: true, risk: 'Low', status: 'Proposed',
          parameters: [{ name: 'long', value: long }, { name: 'short', value: 'z' }]
        }
      }, DEFAULT_AGENT_ASSISTANT_MESSAGES) as Extract<AssistantStreamEvent, { type: 'proposal' }>;
      expect(event.proposal.parameters[0].fullValue).toBe(long);
      expect(event.proposal.parameters[0].value).toHaveLength(PROPOSAL_PARAMETER_MAX_LENGTH);
      expect(event.proposal.parameters[1]).toEqual({ name: 'short', value: 'z' });
    });
  });

  describe('error codes', () => {
    for (const envelope of AGENT_ERROR_EVENT_FIXTURE) {
      const code = (envelope.event as { code: string }).code;
      it(`maps ${code} to user words, never the raw exception text`, () => {
        const api = new StubApi();
        const transport = setup(api);
        const turn = collect(transport.send({ text: 'x', context: [] }));

        api.stream.next(envelope);
        api.stream.next({ ...AGENT_STREAM_FIXTURE[8], sequence: 200 });

        const error = turn.events.find(event => event.type === 'error') as Extract<AssistantStreamEvent, { type: 'error' }>;
        expect(error.code).toBe(code);
        expect(error.message).toBe(DEFAULT_AGENT_ASSISTANT_MESSAGES.errors[code as keyof typeof DEFAULT_AGENT_ASSISTANT_MESSAGES.errors]);
        expect(error.message).not.toContain('raw');
        const blocking = (BLOCKING_AGENT_ERROR_CODES as readonly string[]).includes(code);
        expect(transport.status()).toBe(blocking ? 'error' : 'ready');
        if (blocking) {
          expect(transport.statusMessage()).toBe(error.message);
        }
      });
    }

    it('covers every contract error code', () => {
      expect(AGENT_ERROR_EVENT_FIXTURE).toHaveLength(AGENT_ERROR_CODES.length);
    });

    it('a REST refusal at the start ends the turn with the mapped error', () => {
      const api = new StubApi();
      api.createSession.mockReturnValue(throwError(() => new AgentApiError('AiSpendCapReached', 'HTTP 429 raw', 429)));
      const transport = setup(api);

      const turn = collect(transport.send({ text: 'x', context: [] }));

      expect(turn.events).toEqual([expect.objectContaining({ type: 'error', code: 'AiSpendCapReached', retryable: false })]);
      expect(turn.done()).toBe(true);
      expect(transport.status()).toBe('error');
    });

    it('a missing builder agent ends the turn with AgentUnavailable', () => {
      const api = new StubApi();
      api.listChatAgents.mockReturnValue(of([]));
      const transport = setup(api);

      const turn = collect(transport.send({ text: 'x', context: [] }));

      expect(turn.events[0]).toMatchObject({ type: 'error', code: 'AgentUnavailable' });
      expect(api.created).toHaveLength(0);
    });

    it('newSession clears a blocking error', () => {
      const api = new StubApi();
      api.createSession.mockReturnValueOnce(throwError(() => new AgentApiError('NotAuthorized', 'raw', 403)));
      const transport = setup(api);
      collect(transport.send({ text: 'x', context: [] }));
      expect(transport.status()).toBe('error');

      transport.newSession();

      expect(transport.status()).toBe('ready');
      expect(transport.statusMessage()).toBeNull();
    });
  });

  describe('a lost connection during a turn (AB#10472: the AI service restarts)', () => {
    const view = (status: 'Running' | 'Completed'): AgentSessionViewDto => ({
      sessionId: 's-1', agent: FAKE_BUILDER_AGENT, status: status === 'Running' ? 'Running' : 'Idle', createdAt: '', lastSequence: 2,
      turns: [{ runId: 'r-1', prompt: 'x', status, startedAt: '' }], proposals: []
    });

    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it('follows the turn again from the last seen event when it still runs, and it ends normally', () => {
      const api = new StubApi();
      api.getSession.mockReturnValue(of(view('Running')));
      const transport = setup(api);
      const turn = collect(transport.send({ text: 'x', context: [] }));
      api.stream.next(AGENT_STREAM_FIXTURE[0]);
      api.stream.next(AGENT_STREAM_FIXTURE[1]);
      const seen = AGENT_STREAM_FIXTURE[1].sequence;

      api.stream.error(new AgentApiError('Disconnected', 'socket closed'));
      expect(turn.done()).toBe(false);
      api.stream = new Subject<AgentStreamEnvelopeDto>();
      vi.advanceTimersByTime(1000);

      expect(api.subscriptions.at(-1)).toEqual({ sessionId: 's-1', lastSeenSequence: seen });
      api.stream.next(AGENT_STREAM_FIXTURE.at(-1)!);
      expect(turn.done()).toBe(true);
      expect(turn.events.some(event => event.type === 'error')).toBe(false);
    });

    it('asks the host to reload the conversation when the turn ended where this page could not follow it', () => {
      const api = new StubApi();
      api.getSession.mockReturnValue(of(view('Completed')));
      const transport = setup(api);
      const turn = collect(transport.send({ text: 'x', context: [] }));

      api.stream.complete();
      vi.advanceTimersByTime(1000);

      expect(turn.events.at(-1)).toEqual({ type: 'resync' });
      expect(turn.done()).toBe(true);
      expect(turn.events.some(event => event.type === 'error')).toBe(false);
    });

    it('reads the state of a turn another replica runs until it ended, then reloads', () => {
      const api = new StubApi();
      api.getSession.mockReturnValue(of(view('Running')));
      const transport = setup(api);
      const turn = collect(transport.send({ text: 'x', context: [] }));
      api.stream.error(new AgentApiError('Disconnected', 'socket closed'));
      api.stream = new Subject<AgentStreamEnvelopeDto>();
      vi.advanceTimersByTime(1000);
      expect(turn.done()).toBe(false);

      api.getSession.mockReturnValue(of(view('Completed')));
      vi.advanceTimersByTime(5000);

      expect(turn.events.at(-1)).toEqual({ type: 'resync' });
      expect(turn.done()).toBe(true);
    });

    it('reads the turn after the hub reconnected by itself (a new process), keeps reading while it runs, then reloads', () => {
      const api = new StubApi();
      api.getSession.mockReturnValue(of(view('Running')));
      const transport = setup(api);
      const turn = collect(transport.send({ text: 'x', context: [] }));
      api.stream.next(AGENT_STREAM_FIXTURE[0]);
      expect(api.getSession).not.toHaveBeenCalled();

      // The stream itself never errors: SignalR re-joined the new process, which has no events of the turn.
      api.reconnected!();
      expect(api.getSession).toHaveBeenCalledTimes(1);
      expect(turn.done()).toBe(false);
      vi.advanceTimersByTime(5000);
      expect(api.getSession).toHaveBeenCalledTimes(2);
      expect(turn.done()).toBe(false);

      // The new process recorded the orphaned turn as failed.
      api.getSession.mockReturnValue(of({ ...view('Completed'), turns: [{ runId: 'r-1', prompt: 'x', status: 'Failed', startedAt: '', answer: 'RunnerUnavailable' }] }));
      vi.advanceTimersByTime(5000);

      expect(turn.events.at(-1)).toEqual({ type: 'resync' });
      expect(turn.done()).toBe(true);
      expect(transport.status()).toBe('ready');
      vi.advanceTimersByTime(20000);
      expect(api.getSession).toHaveBeenCalledTimes(3);
    });

    it('a reconnect after the turn ended reads nothing', () => {
      const api = new StubApi();
      const transport = setup(api);
      const turn = collect(transport.send({ text: 'x', context: [] }));
      AGENT_STREAM_FIXTURE.forEach(envelope => api.stream.next(envelope));
      expect(turn.done()).toBe(true);

      api.reconnected!();
      vi.advanceTimersByTime(10000);

      expect(api.getSession).not.toHaveBeenCalled();
    });

    it('ends with the retryable error only after the service stayed unreachable for about half a minute', () => {
      const api = new StubApi();
      api.getSession.mockReturnValue(throwError(() => new AgentApiError('Unknown', 'no endpoints', 503)));
      const transport = setup(api);
      const turn = collect(transport.send({ text: 'x', context: [] }));
      api.stream.next(AGENT_STREAM_FIXTURE[1]);

      api.stream.error(new AgentApiError('Disconnected', 'socket closed'));
      vi.advanceTimersByTime(29000);
      expect(turn.done()).toBe(false);
      vi.advanceTimersByTime(1000);

      expect(api.getSession).toHaveBeenCalledTimes(5);
      expect(turn.events.at(-1)).toEqual({ type: 'error', code: 'Disconnected', message: DEFAULT_AGENT_ASSISTANT_MESSAGES.errors.Disconnected, retryable: true });
      expect(turn.done()).toBe(true);
      expect(transport.status()).toBe('ready');
    });

    it('a refusal of the stream (not a lost connection) ends the turn at once', () => {
      const api = new StubApi();
      const transport = setup(api);
      const turn = collect(transport.send({ text: 'x', context: [] }));

      api.stream.error(new AgentApiError('SessionNotFound', 'gone'));

      expect(turn.done()).toBe(true);
      expect(api.getSession).not.toHaveBeenCalled();
    });

    it('sends a message refused with 503 again with the same request id, once the service answers', () => {
      const api = new StubApi();
      let calls = 0;
      // Cold like HttpClient: every subscription sends the request again.
      api.createSession.mockImplementation((request: CreateAgentSessionRequestDto) => defer(() => {
        api.created.push(request);
        calls += 1;
        return calls === 1
          ? throwError(() => new AgentApiError('Unknown', 'no endpoints', 503))
          : of({ sessionId: 's-1', runId: 'r-1', agent: FAKE_BUILDER_AGENT, status: 'Running' as const, createdAt: '', lastSequence: 0 });
      }));
      const transport = setup(api);
      const turn = collect(transport.send({ text: 'x', context: [] }));

      vi.advanceTimersByTime(1000);

      expect(api.created).toHaveLength(2);
      expect(api.created[1].clientRequestId).toBe(api.created[0].clientRequestId);
      expect(turn.events.some(event => event.type === 'error')).toBe(false);
    });

    it('does not send again on a refusal (e.g. 403)', () => {
      const api = new StubApi();
      let sent = 0;
      api.createSession.mockImplementation(() => defer(() => {
        sent += 1;
        return throwError(() => new AgentApiError('NotAuthorized', 'no', 403));
      }));
      const transport = setup(api);
      collect(transport.send({ text: 'x', context: [] }));

      vi.advanceTimersByTime(20000);

      expect(sent).toBe(1);
    });

    it.each([
      ['no answer (status 0)', new AgentApiError('Unknown', 'socket hang up', 0)],
      ['a proxy timeout (504)', new AgentApiError('Unknown', 'gateway timeout', 504)],
      ['a bad gateway (502)', new AgentApiError('Unknown', 'bad gateway', 502)],
      ['a lost connection', new AgentApiError('Disconnected', 'reset')]
    ])('never sends a start again after %s: the turn may run on another replica', (_case, error) => {
      const api = new StubApi();
      let sent = 0;
      api.createSession.mockImplementation(() => defer(() => {
        sent += 1;
        return throwError(() => error);
      }));
      const transport = setup(api);
      const turn = collect(transport.send({ text: 'x', context: [] }));

      vi.advanceTimersByTime(20000);

      expect(sent).toBe(1);
      expect(turn.events.at(-1)).toMatchObject({ type: 'error', retryable: true });
    });

    it('a turn followed again after one loss gets the whole recovery budget for the next loss', () => {
      const api = new StubApi();
      api.getSession.mockReturnValue(of(view('Running')));
      const transport = setup(api);
      const turn = collect(transport.send({ text: 'x', context: [] }));
      api.stream.error(new AgentApiError('Disconnected', 'first rollout'));
      api.stream = new Subject<AgentStreamEnvelopeDto>();
      vi.advanceTimersByTime(1000);
      expect(api.subscriptions).toHaveLength(2);

      // The second loss: the service stays away for 29 s; with the budget used up it would end at once.
      api.getSession.mockReturnValue(throwError(() => new AgentApiError('Unknown', 'no endpoints', 503)));
      api.stream.error(new AgentApiError('Disconnected', 'second rollout'));
      vi.advanceTimersByTime(29000);

      expect(turn.done()).toBe(false);
    });
  });

  it('stopping a running turn cancels it on the server', () => {
    const api = new StubApi();
    const transport = setup(api);
    const subscription = transport.send({ text: 'x', context: [] }).subscribe();

    subscription.unsubscribe();

    expect(api.cancelled).toEqual(['s-1']);
    expect(transport.status()).toBe('ready');
  });

  it('leaving a running turn for another chat (detach) keeps it running on the server; a later Stop cancels again', () => {
    const api = new StubApi();
    const transport = setup(api);
    const left = transport.send({ text: 'x', context: [] }).subscribe();

    transport.detach();
    left.unsubscribe();
    expect(api.cancelled).toEqual([]);
    expect(transport.status()).toBe('ready');

    transport.send({ text: 'y', context: [] }).subscribe().unsubscribe();
    expect(api.cancelled).toEqual(['s-1']);
  });

  it('is unavailable while the host says so (live)', () => {
    const inTenant = signal(false);
    const transport = setup(new StubApi(), { available: () => inTenant() });
    expect(transport.status()).toBe('unavailable');
    expect(transport.statusMessage()).toBe(DEFAULT_AGENT_ASSISTANT_MESSAGES.unavailable);

    inTenant.set(true);

    expect(transport.status()).toBe('ready');
  });

  describe('proposal decisions', () => {
    async function decide(options: FakeAgentConversationOptions, kind: 'run' | 'discard', config?: AgentAssistantConfig) {
      const api = new FakeAgentConversationApi(options);
      const transport = setup(api, config);
      const turn = collect(transport.send({ text: 'Track my machines', context: [] }));
      const proposal = turn.events.find(event => event.type === 'proposal') as Extract<AssistantStreamEvent, { type: 'proposal' }>;
      return new Promise(resolve => transport.decideProposal({ kind, proposal: proposal.proposal }).subscribe(resolve));
    }

    it('Run confirms and returns executed with the audit link', async () => {
      const outcome = await decide({}, 'run', { auditLink: rtId => `/t1/repository/${rtId}` });
      expect(outcome).toEqual({ status: 'executed', auditLink: expect.stringMatching(/^\/t1\/repository\/fake-action-record-/) });
    });

    it('Discard rejects and says nothing changed', async () => {
      expect(await decide({}, 'discard')).toEqual({ status: 'refused', message: DEFAULT_AGENT_ASSISTANT_MESSAGES.discarded });
    });

    it('MissingRights is refused in user words without Ask again', async () => {
      expect(await decide({ refuseConfirmWith: 'MissingRights' }, 'run'))
        .toEqual({ status: 'refused', code: 'MissingRights', message: DEFAULT_AGENT_ASSISTANT_MESSAGES.refusals.MissingRights, askAgain: false });
    });

    it('ProposalStale offers Ask again', async () => {
      expect(await decide({ refuseConfirmWith: 'ProposalStale' }, 'run'))
        .toEqual({ status: 'refused', code: 'ProposalStale', message: DEFAULT_AGENT_ASSISTANT_MESSAGES.refusals.ProposalStale, askAgain: true });
    });

    it('ProposalExpired offers Ask again', async () => {
      expect(await decide({ refuseConfirmWith: 'ProposalExpired' }, 'run'))
        .toEqual({ status: 'refused', code: 'ProposalExpired', message: DEFAULT_AGENT_ASSISTANT_MESSAGES.refusals.ProposalExpired, askAgain: true });
    });

    it('ExecutionFailed (additive v1) says it could not be applied and offers Ask again', async () => {
      expect(await decide({ refuseConfirmWith: 'ExecutionFailed' }, 'run'))
        .toEqual({ status: 'refused', code: 'ExecutionFailed', message: DEFAULT_AGENT_ASSISTANT_MESSAGES.refusals.ExecutionFailed, askAgain: true });
    });

    it('every refusal code of the contract has its own user words', () => {
      for (const code of AGENT_PROPOSAL_REFUSAL_CODES) {
        expect(DEFAULT_AGENT_ASSISTANT_MESSAGES.refusals[code]).toEqual(expect.any(String));
      }
    });

    it('an unknown refusal code from a newer server falls back to the generic words', async () => {
      const api = new StubApi();
      api.confirmProposal.mockReturnValue(of({ status: 'Refused', code: 'SomethingNew' } as unknown as AgentProposalDecisionResponseDto) as never);
      const transport = setup(api);
      collect(transport.send({ text: 'x', context: [] }));
      const outcome = await new Promise(resolve => transport.decideProposal({ kind: 'run', proposal: { id: 'p', title: 't', toolName: 'x', parameters: [], writes: true } }).subscribe(resolve));
      expect(outcome).toMatchObject({ status: 'refused', message: DEFAULT_AGENT_ASSISTANT_MESSAGES.errors.Unknown });
    });

    it('Run without an answer in time (503 RunnerUnavailable) warns that the change may have run', async () => {
      expect(await decide({ failConfirmWith: 'RunnerUnavailable' }, 'run'))
        .toEqual({ status: 'refused', code: 'RunnerUnavailable', message: DEFAULT_AGENT_ASSISTANT_MESSAGES.confirmUnavailable });
    });

    it('a failed call is a refusal in user words', async () => {
      const api = new StubApi();
      api.confirmProposal.mockReturnValue(throwError(() => new AgentApiError('SessionNotFound', 'raw 404', 404)));
      const transport = setup(api);
      collect(transport.send({ text: 'x', context: [] }));
      const outcome = await new Promise(resolve => transport.decideProposal({ kind: 'run', proposal: { id: 'p', title: 't', toolName: 'x', parameters: [], writes: true } }).subscribe(resolve));
      expect(outcome).toEqual({ status: 'refused', code: 'SessionNotFound', message: DEFAULT_AGENT_ASSISTANT_MESSAGES.errors.SessionNotFound });
    });

    it('a transient failure of Run (network, session limit, turn in progress) offers Ask again instead of ending the card', async () => {
      for (const code of ['Unknown', 'SessionLimitReached', 'TurnInProgress'] as const) {
        const api = new StubApi();
        api.confirmProposal.mockReturnValue(throwError(() => new AgentApiError(code, 'raw', 0)));
        const transport = setup(api);
        collect(transport.send({ text: 'x', context: [] }));
        const outcome = await new Promise(resolve => transport.decideProposal({ kind: 'run', proposal: { id: 'p', title: 't', toolName: 'x', parameters: [], writes: true } }).subscribe(resolve));
        expect(outcome).toEqual({ status: 'refused', code, message: DEFAULT_AGENT_ASSISTANT_MESSAGES.errors[code], askAgain: true });
        TestBed.resetTestingModule();
      }
    });

    it('Discard of a proposal already rejected elsewhere (ProposalExpired) says it was discarded', async () => {
      const api = new StubApi();
      api.rejectProposal.mockReturnValue(of({ status: 'Refused', code: 'ProposalExpired' } as AgentProposalDecisionResponseDto) as never);
      const transport = setup(api);
      collect(transport.send({ text: 'x', context: [] }));
      const outcome = await new Promise(resolve => transport.decideProposal({ kind: 'discard', proposal: { id: 'p', title: 't', toolName: 'x', parameters: [], writes: true } }).subscribe(resolve));
      expect(outcome).toEqual({ status: 'refused', message: DEFAULT_AGENT_ASSISTANT_MESSAGES.discarded });
    });
  });

  describe('first turn outcome (lastError)', () => {
    it('names the code when the backend refuses the first turn, and stays without a conversation', () => {
      const api = new StubApi();
      api.createSession.mockReturnValue(throwError(() => new AgentApiError('AiSpendCapReached', 'raw 429', 429)) as never);
      const transport = setup(api);

      collect(transport.send({ text: 'x', context: [] }));

      expect(transport.lastError()).toBe('AiSpendCapReached');
      expect(transport.activeSessionId()).toBeNull();
      transport.newSession();
      expect(transport.lastError()).toBeNull();
    });

    it('stays null when the backend accepted the first turn', () => {
      const api = new StubApi();
      const transport = setup(api);

      collect(transport.send({ text: 'x', context: [] }));

      expect(transport.activeSessionId()).toBe('s-1');
      expect(transport.lastError()).toBeNull();
    });
  });

  it('reads the host messages at every use, so translations follow the current language', () => {
    let language = 'en';
    const overrides = { get errors() { return { AiSpendCapReached: language === 'de' ? 'Budget aufgebraucht' : 'Budget used up' }; } };
    TestBed.configureTestingModule({
      providers: [AgentAssistantTransport, { provide: AGENT_CONVERSATION_API, useValue: new StubApi() }, { provide: AGENT_ASSISTANT_MESSAGES, useValue: overrides }]
    });
    const transport = TestBed.inject(AgentAssistantTransport);
    const api = TestBed.inject(AGENT_CONVERSATION_API) as StubApi;

    const first = collect(transport.send({ text: 'x', context: [] }));
    language = 'de';
    api.stream.next({ ...AGENT_ERROR_EVENT_FIXTURE.find(e => (e.event as { code: string }).code === 'AiSpendCapReached')!, runId: 'r-1' });

    expect(first.events.at(-1)).toMatchObject({ type: 'error', message: 'Budget aufgebraucht' });
  });

  describe('client request id', () => {
    afterEach(() => vi.unstubAllGlobals());

    it('is a version 4 UUID also where crypto.randomUUID is missing (http origin other than localhost)', () => {
      vi.stubGlobal('crypto', { getRandomValues: (bytes: Uint8Array) => bytes.fill(0xab) });
      const api = new StubApi();
      const transport = setup(api);

      collect(transport.send({ text: 'x', context: [] }));

      expect(api.created[0].clientRequestId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    });
  });

  describe('with the fake API (contract behaviour end to end)', () => {
    it('streams a full turn and a second turn in the same conversation', () => {
      const transport = setup(new FakeAgentConversationApi());

      const first = collect(transport.send({ text: 'Track my machines', context: [] }));
      const second = collect(transport.send({ text: 'And their energy', context: [] }));

      for (const turn of [first, second]) {
        expect(turn.done()).toBe(true);
        expect(turn.events.map(event => event.type)).toContain('proposal');
        expect(turn.events.at(-1)).toMatchObject({ type: 'message-end' });
      }
    });

    it('gives every turn its own message and tool-call ids, so answers never merge into one bubble (AB#9576)', () => {
      const transport = setup(new FakeAgentConversationApi());
      const ids = (turn: { events: AssistantStreamEvent[] }): string[] => turn.events.flatMap(event =>
        event.type === 'message-delta' || event.type === 'message-end' ? [event.messageId] : event.type === 'tool-call' ? [event.call.callId] : []);

      const first = ids(collect(transport.send({ text: 'Track my machines', context: [] })));
      const second = ids(collect(transport.send({ text: 'And their energy', context: [] })));

      expect(first.length).toBeGreaterThan(0);
      expect(second.filter(id => first.includes(id))).toEqual([]);
    });

    it('names the conversation agent: from the agent list on newSession, from the backend on the first send (AB#9576)', () => {
      const transport = setup(new FakeAgentConversationApi());
      expect(transport.agentName()).toBeNull();

      transport.findAgent().subscribe();
      transport.newSession({ agentId: FAKE_BUILDER_AGENT.agentRtId });
      expect(transport.agentName()).toBe('System Builder');

      transport.newSession();
      expect(transport.agentName()).toBeNull();
      collect(transport.send({ text: 'Track my machines', context: [] }));
      expect(transport.agentName()).toBe('System Builder');
    });

    it('a failing turn arrives as an error event followed by the end of the turn', () => {
      const transport = setup(new FakeAgentConversationApi({ failTurnWith: 'AgentDisabled' }));

      const turn = collect(transport.send({ text: 'x', context: [] }));

      expect(turn.events).toEqual([expect.objectContaining({ type: 'error', code: 'AgentDisabled' })]);
      expect(turn.done()).toBe(true);
      expect(transport.status()).toBe('error');
    });
  });

  describe('fake scenarios for manual testing (AB#9576)', () => {
    it('parses only known scenario names', () => {
      expect(parseFakeAgentScenario(' Spend-Cap ')).toBe('spend-cap');
      expect(parseFakeAgentScenario('nonsense')).toBeNull();
      expect(parseFakeAgentScenario(null)).toBeNull();
      expect(FAKE_AGENT_SCENARIOS).toContain('default');
    });

    it.each([
      ['ai-not-enabled', 'AiNotEnabled'],
      ['not-authorized', 'NotAuthorized']
    ] as const)('%s fails every call with %s', async (scenario, code) => {
      const api = new FakeAgentConversationApi(fakeAgentScenarioOptions(scenario));
      const error = await new Promise<unknown>(resolve => api.listChatAgents().subscribe({ error: resolve }));
      expect(error).toMatchObject({ code });
    });

    it('spend-cap lists the agents but refuses the start with AiSpendCapReached, as the AI service does', async () => {
      const api = new FakeAgentConversationApi(fakeAgentScenarioOptions('spend-cap'));
      const agents = await new Promise<unknown>(resolve => api.listChatAgents().subscribe(resolve));
      const error = await new Promise<unknown>(resolve => api.createSession({ agentRtId: FAKE_BUILDER_AGENT.agentRtId, prompt: 'x' }).subscribe({ error: resolve }));
      expect(agents).toEqual([FAKE_BUILDER_AGENT]);
      expect(error).toMatchObject({ code: 'AiSpendCapReached' });
    });

    it('agent-missing and agent-disabled change the builder agent the onboarding finds', async () => {
      const find = (scenario: FakeAgentScenario): Promise<unknown> =>
        new Promise(resolve => setup(new FakeAgentConversationApi(fakeAgentScenarioOptions(scenario))).findAgent().subscribe(resolve));
      expect(await find('agent-missing')).toBeNull();
      TestBed.resetTestingModule();
      expect(await find('agent-disabled')).toMatchObject({ enabled: false });
    });

    it('high-risk streams a High risk proposal; stale refuses Run with Ask again', async () => {
      const transport = setup(new FakeAgentConversationApi({ ...fakeAgentScenarioOptions('high-risk'), ...fakeAgentScenarioOptions('stale') }));
      const turn = collect(transport.send({ text: 'x', context: [] }));
      const proposal = turn.events.find(event => event.type === 'proposal') as Extract<AssistantStreamEvent, { type: 'proposal' }>;
      expect(proposal).toMatchObject({ proposal: { risk: 'High' } });

      const outcome = await new Promise(resolve => transport.decideProposal({ kind: 'run', proposal: proposal.proposal }).subscribe(resolve));
      expect(outcome).toMatchObject({ code: 'ProposalStale', askAgain: true });
    });

    it('runner-unavailable fails the turn retryably; default changes nothing', () => {
      expect(fakeAgentScenarioOptions('default')).toEqual({});
      const transport = setup(new FakeAgentConversationApi(fakeAgentScenarioOptions('runner-unavailable')));
      const turn = collect(transport.send({ text: 'x', context: [] }));
      expect(turn.events).toEqual([expect.objectContaining({ type: 'error', code: 'RunnerUnavailable' })]);
    });

    it('spend-cap-turn ends a running turn with AiSpendCapReached and blocks the panel', () => {
      const transport = setup(new FakeAgentConversationApi(fakeAgentScenarioOptions('spend-cap-turn')));
      const turn = collect(transport.send({ text: 'x', context: [] }));
      expect(turn.events).toEqual([expect.objectContaining({ type: 'error', code: 'AiSpendCapReached', retryable: false })]);
      expect(transport.status()).toBe('error');
      expect(transport.statusMessage()).toBe(DEFAULT_AGENT_ASSISTANT_MESSAGES.errors.AiSpendCapReached);
    });

    it.each([
      ['execution-failed', { code: 'ExecutionFailed', askAgain: true }],
      ['confirm-timeout', { code: 'RunnerUnavailable', message: DEFAULT_AGENT_ASSISTANT_MESSAGES.confirmUnavailable }]
    ] as const)('%s refuses Run as the contract says', async (scenario, expected) => {
      const transport = setup(new FakeAgentConversationApi(fakeAgentScenarioOptions(scenario)));
      const turn = collect(transport.send({ text: 'x', context: [] }));
      const proposal = turn.events.find(event => event.type === 'proposal') as Extract<AssistantStreamEvent, { type: 'proposal' }>;
      const outcome = await new Promise(resolve => transport.decideProposal({ kind: 'run', proposal: proposal.proposal }).subscribe(resolve));
      expect(outcome).toMatchObject({ status: 'refused', ...expected });
    });
  });

  describe('turns the agent continues with after a confirm', () => {
    type ProposalEvent = Extract<AssistantStreamEvent, { type: 'proposal' }>;
    const proposalOf = (events: AssistantStreamEvent[]): ProposalEvent['proposal'] =>
      (events.find(event => event.type === 'proposal') as ProposalEvent).proposal;
    const run = (transport: AgentAssistantTransport, proposal: ProposalEvent['proposal']): Promise<AssistantProposalOutcome> =>
      new Promise(resolve => transport.decideProposal({ kind: 'run', proposal }).subscribe(resolve));

    it('the confirm outcome carries the continuation run as follow-up: its text and its card arrive', async () => {
      const transport = setup(new FakeAgentConversationApi({ continueAfterConfirm: 8 }));
      const first = collect(transport.send({ text: 'Track my machines', context: [] }));

      const outcome = await run(transport, proposalOf(first.events));

      expect(outcome).toMatchObject({ status: 'executed' });
      expect(outcome.followUp).toBeDefined();
      const followUp = collect(outcome.followUp!);
      const text = followUp.events.filter(event => event.type === 'message-delta').map(event => (event as { text: string }).text).join('');
      expect(text).toContain('Next step 1');
      expect(proposalOf(followUp.events).title).toBe('Deploy the pipeline (step 1)');
      expect(followUp.done()).toBe(true);
      expect(transport.status()).toBe('ready');
    });

    it('follows chained continuations up to the cap of the server, each card confirmable', async () => {
      const transport = setup(new FakeAgentConversationApi({ continueAfterConfirm: 8 }));
      let proposal = proposalOf(collect(transport.send({ text: 'Track my machines', context: [] })).events);
      const titles: string[] = [];

      for (let step = 1; step <= 9; step++) {
        const outcome = await run(transport, proposal);
        expect(outcome.status).toBe('executed');
        if (!outcome.followUp) {
          break;
        }
        proposal = proposalOf(collect(outcome.followUp).events);
        titles.push(proposal.title);
      }

      expect(titles).toHaveLength(8);
      expect(titles.at(-1)).toBe('Deploy the pipeline (step 8)');
    });

    it('subscribes the follow-up from before the confirm, so events of the continuation seen by another stream are not lost', async () => {
      const api = new StubApi();
      api.confirmProposal = vi.fn(() => of({ status: 'Executed' as const, actionRecordRtId: 'ar-1', continuationStatus: 'Started', continuationRunId: 'r-9' }));
      const transport = setup(api);
      collect(transport.send({ text: 'x', context: [] }));
      api.stream.next({ sessionId: 's-1', runId: 'r-1', sequence: 1, at: '', event: { type: 'run-start', runId: 'r-1', agentRtId: 'a' } });

      const outcome = await new Promise<AssistantProposalOutcome>(resolve => transport.decideProposal({
        kind: 'run', proposal: { id: 'p', title: 't', toolName: 'x', parameters: [], writes: true }
      }).subscribe(resolve));
      const followUp = collect(outcome.followUp!);
      api.stream.next({ sessionId: 's-1', runId: 'r-9', sequence: 2, at: '', event: { type: 'message-delta', messageId: 'm9', text: 'next' } });
      api.stream.next({ sessionId: 's-1', runId: 'r-9', sequence: 3, at: '', event: { type: 'run-end', runId: 'r-9', status: 'Completed' } });

      expect(api.subscriptions.at(-1)).toEqual({ sessionId: 's-1', lastSeenSequence: 1 });
      expect(followUp.events).toEqual([{ type: 'message-delta', messageId: 'm9', text: 'next' }]);
      expect(followUp.done()).toBe(true);
    });

    it('follows the continuation also after a failed execution, so the agent can fix it and propose again', async () => {
      const transport = setup(new FakeAgentConversationApi({ continueAfterConfirm: 8, refuseConfirmWith: 'ExecutionFailed' }));
      const first = collect(transport.send({ text: 'Track my machines', context: [] }));

      const outcome = await run(transport, proposalOf(first.events));

      expect(outcome).toMatchObject({ status: 'refused', code: 'ExecutionFailed', askAgain: true });
      expect(outcome.followUp).toBeDefined();
      expect(proposalOf(collect(outcome.followUp!).events).title).toBe('Deploy the pipeline (step 1)');
    });

    it('has no follow-up when the server did not continue (Off, LimitReached, TurnInProgress)', async () => {
      for (const continuationStatus of ['Off', 'LimitReached', 'TurnInProgress']) {
        const api = new StubApi();
        api.confirmProposal = vi.fn(() => of({ status: 'Executed' as const, actionRecordRtId: 'ar-1', continuationStatus }));
        const transport = setup(api);
        collect(transport.send({ text: 'x', context: [] }));
        const outcome = await new Promise<AssistantProposalOutcome>(resolve => transport.decideProposal({
          kind: 'run', proposal: { id: 'p', title: 't', toolName: 'x', parameters: [], writes: true }
        }).subscribe(resolve));
        expect(outcome.followUp).toBeUndefined();
        TestBed.resetTestingModule();
      }
    });

    it('stopping the follow-up cancels the continuation on the server', async () => {
      const api = new StubApi();
      api.confirmProposal = vi.fn(() => of({ status: 'Executed' as const, actionRecordRtId: 'ar-1', continuationStatus: 'Started', continuationRunId: 'r-9' }));
      const transport = setup(api);
      collect(transport.send({ text: 'x', context: [] }));
      const outcome = await new Promise<AssistantProposalOutcome>(resolve => transport.decideProposal({
        kind: 'run', proposal: { id: 'p', title: 't', toolName: 'x', parameters: [], writes: true }
      }).subscribe(resolve));

      const subscription = outcome.followUp!.subscribe();
      expect(transport.status()).toBe('busy');
      subscription.unsubscribe();

      expect(api.cancelled).toEqual(['s-1']);
      expect(transport.status()).toBe('ready');
    });
  });

  describe('a message while a turn still runs on the server', () => {
    it('is never refused with TurnInProgress: it waits for the running turn, shows it, then is posted', () => {
      const api = new StubApi();
      let refused = false;
      api.postMessage = vi.fn((_sessionId: string, request: PostAgentMessageRequestDto) => {
        api.posted.push(request);
        if (!refused) {
          refused = true;
          return throwError(() => new AgentApiError('TurnInProgress', 'busy', 409));
        }
        return of({ runId: 'r-3' });
      });
      api.getSession = vi.fn((sessionId: string) => of({
        sessionId, agent: FAKE_BUILDER_AGENT, status: 'Running' as const, createdAt: '', lastSequence: 0, proposals: [],
        turns: [{ runId: 'r-1', prompt: 'x', status: 'Completed' as const, startedAt: '' }, { runId: 'r-2', prompt: '', status: 'Running' as const, startedAt: '', continuation: true }]
      }));
      const transport = setup(api);
      collect(transport.send({ text: 'x', context: [] }));
      api.stream.next({ sessionId: 's-1', runId: 'r-1', sequence: 1, at: '', event: { type: 'run-end', runId: 'r-1', status: 'Completed' } });

      const second = collect(transport.send({ text: 'ok, imported', context: [] }));
      api.stream.next({ sessionId: 's-1', runId: 'r-2', sequence: 2, at: '', event: { type: 'message-delta', messageId: 'm2', text: 'still fixing the pipeline' } });
      api.stream.next({ sessionId: 's-1', runId: 'r-2', sequence: 3, at: '', event: { type: 'run-end', runId: 'r-2', status: 'Completed' } });
      api.stream.next({ sessionId: 's-1', runId: 'r-3', sequence: 4, at: '', event: { type: 'message-delta', messageId: 'm3', text: 'got it' } });
      api.stream.next({ sessionId: 's-1', runId: 'r-3', sequence: 5, at: '', event: { type: 'run-end', runId: 'r-3', status: 'Completed' } });

      expect(api.posted.map(request => request.prompt)).toEqual(['ok, imported', 'ok, imported']);
      expect(new Set(api.posted.map(request => request.clientRequestId)).size).toBe(1);
      expect(second.events.some(event => event.type === 'error')).toBe(false);
      expect(second.events).toEqual([
        { type: 'message-delta', messageId: 'm2', text: 'still fixing the pipeline' },
        { type: 'message-delta', messageId: 'm3', text: 'got it' }
      ]);
      expect(second.done()).toBe(true);
    });

    it('a silent wait for a turn this page already follows never asks for a reload after a reconnect', () => {
      const api = new StubApi();
      let refused = false;
      api.postMessage = vi.fn((_sessionId: string, request: PostAgentMessageRequestDto) => {
        api.posted.push(request);
        if (!refused) {
          refused = true;
          return throwError(() => new AgentApiError('TurnInProgress', 'busy', 409));
        }
        return of({ runId: 'r-2' });
      });
      const session = (status: 'Running' | 'Completed'): AgentSessionViewDto => ({
        sessionId: 's-1', agent: FAKE_BUILDER_AGENT, status: status === 'Running' ? 'Running' : 'Idle', createdAt: '', lastSequence: 0,
        proposals: [], turns: [{ runId: 'r-1', prompt: 'x', status, startedAt: '' }]
      });
      api.getSession = vi.fn(() => of(session('Running')));
      const transport = setup(api);
      collect(transport.send({ text: 'x', context: [] }));
      const second = collect(transport.send({ text: 'y', context: [] }));
      expect(api.subscriptions.length).toBeGreaterThan(1);

      api.getSession = vi.fn(() => of(session('Completed')));
      api.reconnected!();

      expect(second.events.some(event => event.type === 'resync')).toBe(false);
    });

    it('with the fake API: a second send while the first still streams waits and is answered', async () => {
      vi.useFakeTimers();
      try {
        const transport = setup(new FakeAgentConversationApi({ eventDelayMs: 10 }));
        const first = collect(transport.send({ text: 'Track my machines', context: [] }));
        const second = collect(transport.send({ text: 'and energy', context: [] }));

        await vi.advanceTimersByTimeAsync(500);

        expect(first.done()).toBe(true);
        expect(second.done()).toBe(true);
        expect(second.events.some(event => event.type === 'error')).toBe(false);
        expect(second.events.filter(event => event.type === 'proposal').length).toBeGreaterThanOrEqual(1);
      } finally {
        vi.useRealTimers();
      }
    });
  });

  describe('saved conversations (reload and the conversation list)', () => {
    const storage = new Map<string, string>();
    beforeEach(() => {
      storage.clear();
      vi.spyOn(globalThis.localStorage, 'getItem').mockImplementation(key => storage.get(key) ?? null);
      vi.spyOn(globalThis.localStorage, 'setItem').mockImplementation((key, value) => void storage.set(key, value));
      vi.spyOn(globalThis.localStorage, 'removeItem').mockImplementation(key => void storage.delete(key));
    });

    it('remembers the active conversation under the host key and forgets it on a new chat', () => {
      const transport = setup(new FakeAgentConversationApi(), { storageKey: () => 'chat:t1' });
      collect(transport.send({ text: 'Track my machines', context: [] }));

      expect(transport.rememberedSessionId()).toBe(transport.activeSessionId());
      transport.newSession();
      expect(transport.rememberedSessionId()).toBeNull();
    });

    it('lists the own conversations with their state for the chat list', async () => {
      const api = new FakeAgentConversationApi({ continueAfterConfirm: 1 });
      const transport = setup(api);
      collect(transport.send({ text: 'Track my machines', context: [] }));

      await new Promise(resolve => transport.refreshSessions().subscribe({ complete: () => resolve(undefined) }));

      expect(transport.sessions()).toEqual([{ id: transport.activeSessionId(), title: 'Track my machines', createdAt: expect.any(String), state: 'awaiting-confirmation' }]);
    });

    it('rebuilds a conversation: messages, answers, decided cards with their outcome, open cards decidable', async () => {
      const api = new FakeAgentConversationApi({ continueAfterConfirm: 8 });
      const writer = setup(api, { auditLink: rtId => `/t1/audit/${rtId}` });
      const first = collect(writer.send({ text: 'Track my machines', context: [] }));
      const card1 = (first.events.find(event => event.type === 'proposal') as Extract<AssistantStreamEvent, { type: 'proposal' }>).proposal;
      const outcome = await new Promise<AssistantProposalOutcome>(resolve => writer.decideProposal({ kind: 'run', proposal: card1 }).subscribe(resolve));
      collect(outcome.followUp!);
      const sessionId = writer.activeSessionId()!;
      TestBed.resetTestingModule();

      const reader = setup(api, { auditLink: rtId => `/t1/audit/${rtId}` });
      const items = await new Promise<AssistantThreadItem[]>(resolve => reader.loadSession(sessionId).subscribe(resolve));

      expect(items.map(item => item.kind)).toEqual(['user', 'assistant', 'proposal', 'assistant', 'proposal']);
      expect(items[0]).toMatchObject({ kind: 'user', text: 'Track my machines' });
      expect(items[2]).toMatchObject({ kind: 'proposal', id: `proposal:${card1.id}`, decision: 'run', outcome: { status: 'executed', auditLink: `/t1/audit/fake-action-record-${card1.id}` } });
      expect(items[4]).toMatchObject({ kind: 'proposal', decision: null, proposal: { title: 'Deploy the pipeline (step 1)' } });
      expect(reader.activeSessionId()).toBe(sessionId);
      expect(reader.agentName()).toBe('System Builder');
      expect(reader.runningTurn()).toBeNull();

      const open = items[4] as Extract<AssistantThreadItem, { kind: 'proposal' }>;
      const decided = await new Promise<AssistantProposalOutcome>(resolve => reader.decideProposal({ kind: 'run', proposal: open.proposal }).subscribe(resolve));
      expect(decided.status).toBe('executed');
      expect(proposalTitle(collect(decided.followUp!).events)).toBe('Deploy the pipeline (step 2)');
    });

    it('a turn that failed with an error code shows the code\'s message, never the bare code; other answers stay as they are', async () => {
      const api = new StubApi();
      api.getSession.mockReturnValue(of({
        sessionId: 's-9', agent: FAKE_BUILDER_AGENT, status: 'Idle' as const, createdAt: '', lastSequence: 4, proposals: [],
        turns: [
          { runId: 'r-1', prompt: 'first', status: 'Completed' as const, startedAt: '', answer: 'Here is the model.' },
          { runId: 'r-2', prompt: 'second', status: 'Failed' as const, startedAt: '', answer: 'RunnerUnavailable' },
          { runId: 'r-3', prompt: 'third', status: 'Failed' as const, startedAt: '', answer: 'The import failed: RunnerUnavailable' }
        ]
      }));

      const items = await new Promise<AssistantThreadItem[]>(resolve => setup(api).loadSession('s-9').subscribe(resolve));

      expect(items.map(item => item.kind)).toEqual(['user', 'assistant', 'user', 'error', 'user', 'assistant']);
      expect(items[3]).toEqual({ kind: 'error', id: 'error:r-2', text: DEFAULT_AGENT_ASSISTANT_MESSAGES.errors.RunnerUnavailable });
      expect(items[3]).not.toHaveProperty('retry');
      expect(items[5]).toMatchObject({ kind: 'assistant', markdown: 'The import failed: RunnerUnavailable' });
    });

    it('the last typed turn cut by a restart offers Retry with its prompt; a continuation cut by it does not', async () => {
      const api = new StubApi();
      const turns = (last: { continuation?: boolean }) => [
        { runId: 'r-1', prompt: 'first', status: 'Completed' as const, startedAt: '', answer: 'ok' },
        { runId: 'r-2', prompt: last.continuation ? '⟦proposal-confirmed⟧ …' : 'Track my pumps', status: 'Failed' as const, startedAt: '',
          answer: 'RunnerUnavailable', ...last }
      ];
      api.getSession.mockReturnValue(of({ sessionId: 's-9', agent: FAKE_BUILDER_AGENT, status: 'Idle' as const, createdAt: '', lastSequence: 4, proposals: [], turns: turns({}) }));
      const typed = await new Promise<AssistantThreadItem[]>(resolve => setup(api).loadSession('s-9').subscribe(resolve));
      expect(typed.at(-1)).toEqual({
        kind: 'error', id: 'error:r-2', text: DEFAULT_AGENT_ASSISTANT_MESSAGES.errors.RunnerUnavailable, retry: 'Track my pumps'
      });

      TestBed.resetTestingModule();
      api.getSession.mockReturnValue(of({ sessionId: 's-9', agent: FAKE_BUILDER_AGENT, status: 'Idle' as const, createdAt: '', lastSequence: 4, proposals: [], turns: turns({ continuation: true }) }));
      const continued = await new Promise<AssistantThreadItem[]>(resolve => setup(api).loadSession('s-9').subscribe(resolve));
      expect(continued.at(-1)).toMatchObject({ kind: 'error', id: 'error:r-2' });
      expect(continued.at(-1)).not.toHaveProperty('retry');
    });

    it('a discarded card of a reopened conversation shows as discarded', async () => {
      const api = new FakeAgentConversationApi();
      const writer = setup(api);
      const first = collect(writer.send({ text: 'Track my machines', context: [] }));
      const card = (first.events.find(event => event.type === 'proposal') as Extract<AssistantStreamEvent, { type: 'proposal' }>).proposal;
      await new Promise(resolve => writer.decideProposal({ kind: 'discard', proposal: card }).subscribe(resolve));
      const sessionId = writer.activeSessionId()!;
      TestBed.resetTestingModule();

      const items = await new Promise<AssistantThreadItem[]>(resolve => setup(api).loadSession(sessionId).subscribe(resolve));

      expect(items.find(item => item.kind === 'proposal')).toMatchObject({ decision: 'discard', outcome: { status: 'refused', message: DEFAULT_AGENT_ASSISTANT_MESSAGES.discarded } });
    });

    it('follows a turn that still runs after the reload, from its first event', async () => {
      vi.useFakeTimers();
      try {
        const api = new FakeAgentConversationApi({ eventDelayMs: 10 });
        const writer = setup(api);
        collect(writer.send({ text: 'Track my machines', context: [] }));
        await vi.advanceTimersByTimeAsync(25);
        const sessionId = writer.activeSessionId()!;
        TestBed.resetTestingModule();

        const reader = setup(api);
        let items: AssistantThreadItem[] = [];
        reader.loadSession(sessionId).subscribe(loaded => (items = loaded));
        const running = reader.runningTurn();
        expect(items.map(item => item.kind)).toEqual(['user', 'assistant']);
        expect(running).not.toBeNull();
        const turn = collect(running!);
        expect(reader.status()).toBe('busy');

        await vi.advanceTimersByTimeAsync(200);

        expect(turn.done()).toBe(true);
        expect(turn.events.filter(event => event.type === 'proposal')).toHaveLength(1);
        expect(turn.events.filter(event => event.type === 'message-delta').map(event => (event as { text: string }).text).join(''))
          .toBe('Let me look at your tenant first. Here is a first proposal.');
        expect(reader.runningTurn()).toBeNull();
      } finally {
        vi.useRealTimers();
      }
    });

    it('a conversation that cannot be opened fails with SessionNotFound', async () => {
      const transport = setup(new FakeAgentConversationApi());
      const error = await new Promise(resolve => transport.loadSession('nope').subscribe({ error: resolve }));
      expect(error).toMatchObject({ code: 'SessionNotFound' });
    });
  });

  it('the continuation scenario continues after every confirm, slowly enough to watch', () => {
    expect(parseFakeAgentScenario('continuation')).toBe('continuation');
    expect(fakeAgentScenarioOptions('continuation')).toEqual({ continueAfterConfirm: 8, eventDelayMs: 300 });
  });
});

function proposalTitle(events: AssistantStreamEvent[]): string | undefined {
  return (events.find(event => event.type === 'proposal') as Extract<AssistantStreamEvent, { type: 'proposal' }> | undefined)?.proposal.title;
}
